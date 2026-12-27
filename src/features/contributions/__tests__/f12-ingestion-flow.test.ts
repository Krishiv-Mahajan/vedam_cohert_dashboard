// The ingestion flow behind the pull-request route, exercised for an authorized
// learner with fake clients: a quota slot is spent through the service-role
// client, a repeated paste inside the reuse window is answered from our rows
// without writing them back, and a row past the window is not reused.
//
// Run with `npx tsx --conditions=react-server <file>`: the modules under test
// are server-only.

import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/types/database";
import { findRecentPullRequestRecord } from "../integrations/github/evidence-cache";
import {
  coauthorIdsFromMessages,
  parseCoauthorTrailers,
  readCoauthorAddress,
  resolveCoauthorIds,
} from "../integrations/github/coauthors";
import { recordPullRequest } from "../integrations/github/record-pull-request";
import { RECENT_RESULT_TTL_MINUTES } from "../integrations/github/shared-quota";
import type { GitHubPullRequestRef } from "../types/pull-requests";

let passed = 0;
let failed = 0;

function assert(condition: boolean, message: string) {
  if (condition) {
    passed++;
    console.log(`PASS: ${message}`);
  } else {
    failed++;
    console.error(`FAIL: ${message}`);
  }
}

const REF: GitHubPullRequestRef = {
  owner: "Krishiv-Mahajan",
  repo: "vedam_cohert_dashboard",
  number: 47,
};

// Anchored to the run, because the freshness window is measured from now.
const NOW = new Date();

function row(minutesAgo: number, coauthorIds: number[] = []) {
  return {
    id: "11111111-1111-1111-1111-111111111111",
    repository_id: "22222222-2222-2222-2222-222222222222",
    github_pr_id: 1748293011,
    number: 47,
    title: "chore(05): sync module/05 with development",
    html_url:
      "https://github.com/Krishiv-Mahajan/vedam_cohert_dashboard/pull/47",
    author_github_user_id: 4242,
    state: "closed" as const,
    merged_at: "2026-12-13T19:30:00Z",
    closed_at: "2026-12-13T19:30:00Z",
    merge_commit_sha: "abc123",
    linked_issue: LINKED_ISSUE,
    linked_issue_number: LINKED_ISSUE.number,
    linked_issue_state: "present",
    pull_request_coauthors: coauthorIds.map((github_user_id) => ({
      github_user_id,
    })),
    last_synced_at: new Date(
      NOW.getTime() - minutesAgo * 60 * 1000,
    ).toISOString(),
  };
}

const LINKED_ISSUE = { number: 12, title: "Fix the export", state: "open" };

const REPOSITORY = {
  id: "22222222-2222-2222-2222-222222222222",
  github_repo_id: 987654321,
  full_name: "Krishiv-Mahajan/vedam_cohert_dashboard",
  html_url: "https://github.com/Krishiv-Mahajan/vedam_cohert_dashboard",
  is_archived: false,
};

/** A learner client that answers the cache lookup and records every write. */
function fakeLearner(pullRequest: ReturnType<typeof row> | null) {
  const writes: string[] = [];
  const reads: string[] = [];

  const client = {
    from(table: string) {
      reads.push(table);
      const builder = {
        select() {
          return builder;
        },
        eq() {
          return builder;
        },
        update() {
          writes.push(`update:${table}`);
          return builder;
        },
        insert() {
          writes.push(`insert:${table}`);
          return builder;
        },
        upsert() {
          writes.push(`upsert:${table}`);
          return builder;
        },
        maybeSingle: async () => ({
          data: table === "repositories" ? REPOSITORY : pullRequest,
          error: null,
        }),
      };
      return builder;
    },
    rpc(name: string) {
      writes.push(`rpc:${name}`);
      return Promise.resolve({ data: null, error: null });
    },
  };

  return { client: client as unknown as SupabaseClient<Database>, writes };
}

function fakeAdmin(reserved: boolean | null, fail = false) {
  const calls: string[] = [];
  const client = {
    rpc(name: string) {
      calls.push(name);
      return Promise.resolve(
        fail
          ? { data: null, error: { message: "boom" } }
          : { data: reserved, error: null },
      );
    },
  };
  return { client: client as unknown as SupabaseClient<Database>, calls };
}

async function testCacheExpiry() {
  const fresh = fakeLearner(row(RECENT_RESULT_TTL_MINUTES - 1));
  const freshHit = await findRecentPullRequestRecord(fresh.client, REF, NOW);
  assert(freshHit !== null, "a row inside the reuse window answers the paste");
  assert(
    freshHit?.pullRequestId === row(1).id &&
      freshHit?.repositoryId === REPOSITORY.id,
    "the cached answer carries the stored row ids",
  );
  assert(
    freshHit?.linkedIssue?.number === LINKED_ISSUE.number &&
      freshHit?.linkedIssue?.title === LINKED_ISSUE.title &&
      freshHit?.linkedIssue?.state === LINKED_ISSUE.state,
    "the cached answer carries the issue the pull request closes",
  );

  const expired = fakeLearner(row(RECENT_RESULT_TTL_MINUTES + 1));
  const expiredHit = await findRecentPullRequestRecord(
    expired.client,
    REF,
    NOW,
  );
  assert(
    expiredHit === null,
    "a row past the reuse window does not answer the paste, so GitHub is read again",
  );
}

async function testAuthorizedLearner() {
  const learner = fakeLearner(row(2));
  const admin = fakeAdmin(true);

  const outcome = await recordPullRequest({
    supabase: learner.client,
    admin: admin.client,
    actorId: "33333333-3333-3333-3333-333333333333",
    actorGithubUserId: 4242,
    reference: REF,
  });

  assert(
    admin.calls.length === 0,
    "a cached repeat does not reserve a quota slot",
  );
  assert(
    outcome.kind === "cached" &&
      outcome.pullRequestId === row(1).id &&
      outcome.repositoryId === REPOSITORY.id,
    "a repeated paste inside the window returns the recorded pull request",
  );
  assert(
    outcome.kind === "cached" &&
      outcome.linkedIssue?.number === LINKED_ISSUE.number,
    "a repeated paste reports the same linked issue the fresh read stored",
  );
  assert(
    learner.writes.length === 0,
    "a cached answer writes nothing, so last_synced_at keeps the time of the GitHub read",
  );

  let limitedResolved = false;
  const limitedLearner = fakeLearner(null);
  const limitedAdmin = fakeAdmin(false);
  const limited = await recordPullRequest({
    supabase: limitedLearner.client,
    admin: limitedAdmin.client,
    actorId: "33333333-3333-3333-3333-333333333333",
    actorGithubUserId: 4242,
    reference: REF,
    resolve: async () => {
      limitedResolved = true;
      return {
        pullRequest: freshRow(),
        linkedIssue: { status: "absent" },
        coauthors: null,
      };
    },
  });
  assert(
    limited.kind === "rate_limited" &&
      limited.quota.remaining === 0 &&
      limited.quota.limit === 10 &&
      !Number.isNaN(Date.parse(limited.quota.resetAt)) &&
      limited.quota.retryAfterSeconds >= 1 &&
      limitedAdmin.calls[0] === "reserve_github_ingestion_slot" &&
      !limitedResolved &&
      limitedLearner.writes.length === 0,
    "a learner over the hourly limit is turned away before any GitHub read or write, with retry time and remaining count",
  );

  let brokenResolved = false;
  const brokenLearner = fakeLearner(null);
  const brokenAdmin = fakeAdmin(null, true);
  const broken = await recordPullRequest({
    supabase: brokenLearner.client,
    admin: brokenAdmin.client,
    actorId: "33333333-3333-3333-3333-333333333333",
    actorGithubUserId: 4242,
    reference: REF,
    resolve: async () => {
      brokenResolved = true;
      return {
        pullRequest: freshRow(),
        linkedIssue: { status: "absent" },
        coauthors: null,
      };
    },
  });
  assert(
    broken.kind === "unavailable" && !brokenResolved,
    "a quota check that cannot be recorded fails closed before calling GitHub",
  );
}

async function testFreshLookupStoresLinkedIssue() {
  const learner = fakeLearner(null);
  const admin = fakeAdmin(true);
  const written: Array<{ linkedIssue: { status: string; issue?: unknown } }> =
    [];

  const resolvedRow = {
    repository: {
      githubRepoId: REPOSITORY.github_repo_id,
      fullName: REPOSITORY.full_name,
      htmlUrl: REPOSITORY.html_url,
      isArchived: false,
      isPublic: true,
    },
    githubPrId: 1748293011,
    number: 47,
    title: "chore(05): sync module/05 with development",
    htmlUrl:
      "https://github.com/Krishiv-Mahajan/vedam_cohert_dashboard/pull/47",
    authorGithubUserId: 4242,
    authorLogin: "student-one",
    state: "open" as const,
    mergedAt: null,
    closedAt: null,
    mergeCommitSha: null,
  };

  const outcome = await recordPullRequest({
    supabase: learner.client,
    admin: admin.client,
    actorId: "33333333-3333-3333-3333-333333333333",
    actorGithubUserId: 4242,
    reference: REF,
    resolve: async () => ({
      pullRequest: resolvedRow,
      linkedIssue: { status: "present", issue: LINKED_ISSUE },
      coauthors: null,
    }),
    record: async (_row, _actorId, linkedIssue) => {
      written.push({ linkedIssue: linkedIssue ?? { status: "missing" } });
      return {
        pullRequestId: "44444444-4444-4444-4444-444444444444",
        repositoryId: REPOSITORY.id,
      };
    },
  });

  assert(
    admin.calls.length === 1 &&
      admin.calls[0] === "reserve_github_ingestion_slot",
    "a fresh lookup reserves the quota slot before calling GitHub",
  );
  assert(
    written.length === 1 &&
      written[0]?.linkedIssue.status === "present" &&
      written[0]?.linkedIssue.issue === LINKED_ISSUE,
    "a fresh lookup hands the linked issue to the writer as present, so it is stored with the pull request",
  );
  assert(
    outcome.kind === "recorded" &&
      outcome.linkedIssue?.number === LINKED_ISSUE.number,
    "a fresh lookup returns the issue it read",
  );
}

// A confirmed absence and a failed read are different answers: only the first
// may clear what is stored, so each has to reach the writer as its own state.
async function testAbsenceAndFailedReadReachTheWriter() {
  const resolvedRow = {
    repository: {
      githubRepoId: REPOSITORY.github_repo_id,
      fullName: REPOSITORY.full_name,
      htmlUrl: REPOSITORY.html_url,
      isArchived: false,
      isPublic: true,
    },
    githubPrId: 1748293011,
    number: 47,
    title: "chore(05): sync module/05 with development",
    htmlUrl:
      "https://github.com/Krishiv-Mahajan/vedam_cohert_dashboard/pull/47",
    authorGithubUserId: 4242,
    authorLogin: "student-one",
    state: "open" as const,
    mergedAt: null,
    closedAt: null,
    mergeCommitSha: null,
  };

  for (const state of ["absent", "unknown"] as const) {
    const learner = fakeLearner(null);
    const admin = fakeAdmin(true);
    const written: Array<{ status: string }> = [];

    const outcome = await recordPullRequest({
      supabase: learner.client,
      admin: admin.client,
      actorId: "33333333-3333-3333-3333-333333333333",
      actorGithubUserId: 4242,
      reference: REF,
      resolve: async () => ({
        pullRequest: resolvedRow,
        linkedIssue: { status: state, number: state === "unknown" ? 14 : null },
        coauthors: null,
      }),
      record: async (_row, _actorId, linkedIssue) => {
        written.push({ status: linkedIssue?.status ?? "missing" });
        return {
          pullRequestId: "44444444-4444-4444-4444-444444444444",
          repositoryId: REPOSITORY.id,
        };
      },
    });

    assert(
      written.length === 1 && written[0].status === state,
      `a ${state} linked issue read reaches the writer as ${state}`,
    );
    assert(
      outcome.kind === "recorded" && outcome.linkedIssue === null,
      `a ${state} linked issue read reports no issue to the caller`,
    );
  }
}

// A failed lookup for the issue the pull request now names must not leave the
// previous issue looking current: the fresh answer is empty, and so is the next
// cache hit, even though the older summary is still on the row.
async function testChangedReferenceWithFailedLookup() {
  const previous = row(2);
  const learner = fakeLearner({
    ...previous,
    linked_issue: { number: 12, title: "Fix the export", state: "open" },
    linked_issue_number: 14,
    linked_issue_state: "unknown",
  });
  const admin = fakeAdmin(true);

  const outcome = await recordPullRequest({
    supabase: learner.client,
    admin: admin.client,
    actorId: "33333333-3333-3333-3333-333333333333",
    actorGithubUserId: 4242,
    reference: REF,
  });

  assert(
    outcome.kind === "cached" && outcome.linkedIssue === null,
    "a cache hit after a failed lookup for a new issue reference reports no issue",
  );
  assert(
    learner.writes.length === 0,
    "that cache hit still writes nothing, so the stored summary is left as history",
  );

  const stored = await findRecentPullRequestRecord(
    learner.client,
    REF,
    new Date(),
  );
  assert(
    stored !== null && stored.linkedIssue === null,
    "the stored summary is not returned while the row is in the unknown state",
  );
}

// Co-authors are stated on the commits, as trailers. Only a trailer that names
// a GitHub account can become a co-author row: the database stores the immutable
// id, and a name and a personal address do not identify one.
function testCoauthorTrailers() {
  const message = [
    "feat(05): record co-authors",
    "",
    "Co-authored-by: Asha Member <1234567+asha-member@users.noreply.github.com>",
    "co-authored-by: Ravi K <ravi-k@users.noreply.github.com>",
    "Co-authored-by: Someone Else <someone@example.com>",
    "Co-authored-by: Asha Again <1234567+asha-member@users.noreply.github.com>",
  ].join("\n");

  const trailers = parseCoauthorTrailers(message);

  assert(
    trailers.length === 4,
    "every Co-authored-by line is read, whatever its case",
  );
  assert(
    readCoauthorAddress(trailers[0].email).githubUserId === 1234567,
    "an address that carries the id yields it without another request",
  );
  assert(
    readCoauthorAddress(trailers[1].email).login === "ravi-k" &&
      readCoauthorAddress(trailers[1].email).githubUserId === null,
    "an address with only a login yields the login to resolve",
  );
  assert(
    readCoauthorAddress(trailers[2].email).login === null &&
      readCoauthorAddress(trailers[2].email).githubUserId === null,
    "an address that is not a GitHub noreply address yields nothing, so it is never guessed at",
  );

  const ids = coauthorIdsFromMessages([message], 4242);
  assert(
    ids.length === 1 && ids[0] === 1234567,
    "the ids are deduplicated and only the ones the address states are taken",
  );

  assert(
    coauthorIdsFromMessages([message], 1234567).length === 0,
    "the pull request author is never also recorded as their own co-author",
  );
}

// A co-author is an author for every read policy in the database, so the same
// rule decides who may record the pull request.
async function testCoauthorMayRecord() {
  const learner = fakeLearner(null);
  const admin = fakeAdmin(true);
  const written: Array<number[] | null | undefined> = [];

  const outcome = await recordPullRequest({
    supabase: learner.client,
    admin: admin.client,
    actorId: "33333333-3333-3333-3333-333333333333",
    actorGithubUserId: 7777,
    reference: REF,
    resolve: async () => ({
      pullRequest: freshRow(),
      linkedIssue: { status: "absent" },
      coauthors: [7777],
    }),
    record: async (_row, _actorId, _linkedIssue, _observedAt, coauthors) => {
      written.push(coauthors);
      return {
        pullRequestId: "44444444-4444-4444-4444-444444444444",
        repositoryId: REPOSITORY.id,
      };
    },
  });

  assert(
    outcome.kind === "recorded",
    "a co-author can record a pull request they co-wrote",
  );
  assert(
    written.length === 1 &&
      Array.isArray(written[0]) &&
      written[0]?.includes(7777),
    "the co-authors the read found are handed to the writer with the pull request",
  );
}

async function testUnrelatedMemberStillRefused() {
  const learner = fakeLearner(null);
  const admin = fakeAdmin(true);
  let wrote = false;

  const outcome = await recordPullRequest({
    supabase: learner.client,
    admin: admin.client,
    actorId: "33333333-3333-3333-3333-333333333333",
    actorGithubUserId: 9999,
    reference: REF,
    resolve: async () => ({
      pullRequest: freshRow(),
      linkedIssue: { status: "absent" },
      coauthors: [7777],
    }),
    record: async () => {
      wrote = true;
      return {
        pullRequestId: "44444444-4444-4444-4444-444444444444",
        repositoryId: REPOSITORY.id,
      };
    },
  });

  assert(
    outcome.kind === "not_author" && !wrote,
    "a member who is neither the author nor a co-author is still refused, and nothing is written",
  );
}

async function testCoauthorMayReuseTheRecordedRow() {
  const learner = fakeLearner(row(2, [7777]));
  const admin = fakeAdmin(true);

  const outcome = await recordPullRequest({
    supabase: learner.client,
    admin: admin.client,
    actorId: "33333333-3333-3333-3333-333333333333",
    actorGithubUserId: 7777,
    reference: REF,
  });

  assert(
    outcome.kind === "cached",
    "a co-author pasting a pull request already recorded is answered from our row",
  );

  const outsider = fakeLearner(row(2, [7777]));
  const refused = await recordPullRequest({
    supabase: outsider.client,
    admin: admin.client,
    actorId: "33333333-3333-3333-3333-333333333333",
    actorGithubUserId: 9999,
    reference: REF,
  });

  assert(
    refused.kind === "not_author",
    "a recorded row is not handed to a member who is neither its author nor a co-author",
  );
}

async function testFailedCommitReadKeepsWhatIsStored() {
  const learner = fakeLearner(null);
  const admin = fakeAdmin(true);
  const written: Array<number[] | null | undefined> = [];

  await recordPullRequest({
    supabase: learner.client,
    admin: admin.client,
    actorId: "33333333-3333-3333-3333-333333333333",
    actorGithubUserId: 4242,
    reference: REF,
    resolve: async () => ({
      pullRequest: freshRow(),
      linkedIssue: { status: "absent" },
      coauthors: null,
    }),
    record: async (_row, _actorId, _linkedIssue, _observedAt, coauthors) => {
      written.push(coauthors);
      return {
        pullRequestId: "44444444-4444-4444-4444-444444444444",
        repositoryId: REPOSITORY.id,
      };
    },
  });

  assert(
    written.length === 1 && written[0] === null,
    "a failed commit read reaches the writer as null, so stored co-authors are left alone rather than cleared",
  );
}

// A read that is only partly successful is not an answer: if one co-author's
// account cannot be read, the whole list is unknown, so nothing stored is
// dropped on the strength of a short list.
async function testPartialCoauthorReadIsUnknown() {
  const commits = [
    {
      commit: {
        message: [
          "feat(05): two co-authors",
          "",
          "Co-authored-by: Asha <1234567+asha@users.noreply.github.com>",
          "Co-authored-by: Ravi <ravi-k@users.noreply.github.com>",
        ].join("\n"),
      },
    },
  ];

  let lookupFailed = false;
  const failingLookup = async (path: string): Promise<unknown> => {
    if (path.startsWith("/repos/")) {
      return commits;
    }
    lookupFailed = true;
    throw new Error("user lookup refused");
  };

  let threw = false;

  try {
    await resolveCoauthorIds(
      REF,
      4242,
      failingLookup as unknown as Parameters<typeof resolveCoauthorIds>[2],
    );
  } catch {
    threw = true;
  }

  assert(
    lookupFailed && threw,
    "a co-author whose account cannot be read makes the whole read unknown rather than returning a short list",
  );

  const complete = await resolveCoauthorIds(REF, 4242, (async (path: string) =>
    path.startsWith("/repos/")
      ? commits
      : { id: 7654321 }) as unknown as Parameters<
    typeof resolveCoauthorIds
  >[2]);

  assert(
    complete.length === 2 &&
      complete.includes(1234567) &&
      complete.includes(7654321),
    "a read where every part answers returns every co-author id",
  );
}

function freshRow() {
  return {
    repository: {
      githubRepoId: REPOSITORY.github_repo_id,
      fullName: REPOSITORY.full_name,
      htmlUrl: REPOSITORY.html_url,
      isArchived: false,
      isPublic: true,
    },
    githubPrId: 1748293011,
    number: 47,
    title: "chore(05): sync module/05 with development",
    htmlUrl:
      "https://github.com/Krishiv-Mahajan/vedam_cohert_dashboard/pull/47",
    authorGithubUserId: 4242,
    authorLogin: "student-one",
    state: "open" as const,
    mergedAt: null,
    closedAt: null,
    mergeCommitSha: null,
  };
}

async function main() {
  await testCacheExpiry();
  await testAuthorizedLearner();
  await testAttributionGates();
  await testFreshLookupStoresLinkedIssue();
  await testAbsenceAndFailedReadReachTheWriter();
  await testChangedReferenceWithFailedLookup();
  testCoauthorTrailers();
  await testCoauthorMayRecord();
  await testUnrelatedMemberStillRefused();
  await testCoauthorMayReuseTheRecordedRow();
  await testFailedCommitReadKeepsWhatIsStored();
  await testPartialCoauthorReadIsUnknown();

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed > 0) {
    process.exit(1);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

async function testAttributionGates() {
  // No linked account: refused before any GitHub read or quota spend.
  const unlinkedAdmin = fakeAdmin(true);
  const unlinked = await recordPullRequest({
    supabase: fakeLearner(row(2)).client,
    admin: unlinkedAdmin.client,
    actorId: "33333333-3333-3333-3333-333333333333",
    actorGithubUserId: null,
    reference: REF,
  });

  assert(
    unlinked.kind === "no_linked_account",
    "a member with no linked GitHub account cannot record a pull request",
  );
  assert(
    unlinkedAdmin.calls.length === 0,
    "the refusal happens before the quota is spent",
  );

  // Someone else's cached pull request: refused before any quota slot is spent.
  const foreignAdmin = fakeAdmin(true);
  const foreign = await recordPullRequest({
    supabase: fakeLearner(row(2)).client,
    admin: foreignAdmin.client,
    actorId: "33333333-3333-3333-3333-333333333333",
    actorGithubUserId: 999,
    reference: REF,
  });

  assert(
    foreign.kind === "not_author" && foreignAdmin.calls.length === 0,
    "a cached pull request authored by another account is refused without spending a quota slot",
  );

  // The author's own pull request still records.
  const own = await recordPullRequest({
    supabase: fakeLearner(row(2)).client,
    admin: fakeAdmin(true).client,
    actorId: "33333333-3333-3333-3333-333333333333",
    actorGithubUserId: 4242,
    reference: REF,
  });

  assert(
    own.kind === "recorded" || own.kind === "cached",
    "the author's own pull request is still recorded",
  );
}
