import {
  buildPullRequestUpsert,
  buildRepositoryUpsert,
} from "../integrations/github/build-upsert-payload";
import {
  mapPullRequestState,
  toResolvedPullRequest,
  type GitHubPullRequestPayload,
} from "../integrations/github/map-pull-request";
import crypto from "node:crypto";
import {
  APP_JWT_LIFETIME_SECONDS,
  buildAppJwt,
  buildAppJwtClaims,
} from "../integrations/github/app-jwt";
import { parseLinkedIssueNumber } from "../integrations/github/linked-issue-parse";
import { readRateLimit } from "../integrations/github/rate-limit";
import {
  RECENT_RESULT_TTL_MINUTES,
  buildRateLimitedQuota,
  computeFixedQuotaWindow,
  formatQuotaResetTimeIst,
  formatRateLimitMessage,
  formatRetryDuration,
  isRecentResult,
  submissionLimitReached,
  submissionWindowStart,
  toResolvedFromStored,
} from "../integrations/github/shared-quota";
import { parsePullRequestUrl } from "../integrations/github/parse-pr-url";
import { SUBMISSIONS_PER_HOUR } from "../integrations/github/shared-quota";
import {
  GitHubIngestionError,
  GITHUB_FAILURE_MESSAGES,
  GITHUB_FAILURE_STATUS,
  ingestPullRequestInputSchema,
  type ResolvedPullRequest,
} from "../types/pull-requests";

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

const SYNCED_AT = "2026-12-14T00:00:00.000Z";

function basePayload(): GitHubPullRequestPayload {
  return {
    id: 1748293011,
    number: 47,
    title: "chore(05): sync module/05 with development",
    html_url:
      "https://github.com/Krishiv-Mahajan/vedam_cohert_dashboard/pull/47",
    state: "closed",
    merged: true,
    merged_at: "2026-12-13T19:30:00Z",
    closed_at: "2026-12-13T19:30:00Z",
    merge_commit_sha: "f2b949d0a1b2c3d4e5f60718293a4b5c6d7e8f90",
    user: { id: 1234567, login: "cynox-66" },
    base: {
      repo: {
        id: 998877,
        full_name: "Krishiv-Mahajan/vedam_cohert_dashboard",
        html_url: "https://github.com/Krishiv-Mahajan/vedam_cohert_dashboard",
        archived: false,
      },
    },
  };
}

function testUrlParsing() {
  const plain = parsePullRequestUrl(
    "https://github.com/Krishiv-Mahajan/vedam_cohert_dashboard/pull/47",
  );
  assert(
    plain?.owner === "Krishiv-Mahajan" &&
      plain.repo === "vedam_cohert_dashboard" &&
      plain.number === 47,
    "Test 1a: a plain pull request URL parses into owner, repo and number",
  );

  assert(
    parsePullRequestUrl(
      "https://github.com/Krishiv-Mahajan/vedam_cohert_dashboard/pull/47/",
    )?.number === 47,
    "Test 1b: a trailing slash is accepted",
  );

  assert(
    parsePullRequestUrl(
      "https://github.com/Krishiv-Mahajan/vedam_cohert_dashboard/pull/47#discussion_r1",
    )?.number === 47,
    "Test 1c: a copied link with a fragment resolves to the pull request",
  );

  assert(
    parsePullRequestUrl(
      "https://github.com/Krishiv-Mahajan/vedam_cohert_dashboard/pull/47?diff=split",
    )?.number === 47 &&
      parsePullRequestUrl(
        "https://github.com/Krishiv-Mahajan/vedam_cohert_dashboard/pull/47?w=1",
      )?.number === 47,
    "Test 1d: a copied link with a query string resolves to the pull request",
  );

  assert(
    parsePullRequestUrl(
      "  https://www.github.com/Krishiv-Mahajan/vedam_cohert_dashboard/pull/47  ",
    )?.number === 47,
    "Test 1e: surrounding spaces and the www host are accepted",
  );

  assert(
    parsePullRequestUrl(
      "http://github.com/Krishiv-Mahajan/vedam_cohert_dashboard/pull/1",
    ) === null,
    "Test 1f: http is refused, only https is accepted",
  );

  assert(
    parsePullRequestUrl(
      "https://github.com/Krishiv-Mahajan/vedam_cohert_dashboard/issues/47",
    ) === null,
    "Test 1g: an issue URL is rejected",
  );

  assert(
    parsePullRequestUrl(
      "https://github.com/Krishiv-Mahajan/vedam_cohert_dashboard/pull/47/files",
    ) === null,
    "Test 1h: a link to the pull request files tab is refused",
  );

  assert(
    parsePullRequestUrl(
      "https://github.com/Krishiv-Mahajan/vedam_cohert_dashboard/pull/47abc",
    ) === null,
    "Test 1h2: a number followed by junk is rejected",
  );

  assert(
    parsePullRequestUrl("https://gitlab.com/a/b/pull/47") === null,
    "Test 1i: a non-GitHub host is rejected",
  );

  assert(
    parsePullRequestUrl(
      "https://github.com/Krishiv-Mahajan/vedam_cohert_dashboard/pull/",
    ) === null,
    "Test 1j: a URL with no number is rejected",
  );

  assert(
    parsePullRequestUrl(
      "https://github.com/Krishiv-Mahajan/vedam_cohert_dashboard/pull/0",
    ) === null,
    "Test 1k: pull request zero is rejected",
  );

  assert(
    parsePullRequestUrl("") === null,
    "Test 1l: an empty string is rejected",
  );
  assert(
    parsePullRequestUrl(undefined) === null && parsePullRequestUrl(42) === null,
    "Test 1m: non-string input is rejected",
  );
}

function testStateMapping() {
  assert(
    mapPullRequestState({ state: "open" }) === "open",
    "Test 2a: an open pull request maps to open",
  );
  assert(
    mapPullRequestState({ state: "closed" }) === "closed",
    "Test 2b: a closed pull request with no merge evidence maps to closed",
  );
  assert(
    mapPullRequestState({ state: "closed", merged: true }) === "closed",
    "Test 2c: a merged flag without merged_at is not a merge",
  );
  assert(
    mapPullRequestState({
      state: "closed",
      merged: false,
      merged_at: "2026-12-13T19:30:00Z",
    }) === "merged",
    "Test 2d: merged_at alone is enough to map to merged",
  );
  assert(
    mapPullRequestState({ state: "open", merged: false, merged_at: null }) ===
      "open",
    "Test 2e: an open pull request with null merge evidence stays open",
  );
}

function testResolvedMapping() {
  const resolved = toResolvedPullRequest(basePayload());

  assert(
    resolved.githubPrId === 1748293011 &&
      resolved.number === 47 &&
      resolved.authorGithubUserId === 1234567 &&
      resolved.authorLogin === "cynox-66",
    "Test 3a: identity fields survive normalization",
  );

  assert(
    resolved.state === "merged" &&
      resolved.mergedAt === "2026-12-13T19:30:00.000Z" &&
      resolved.mergeCommitSha === "f2b949d0a1b2c3d4e5f60718293a4b5c6d7e8f90",
    "Test 3b: merge evidence is preserved and timestamps are normalized to ISO",
  );

  assert(
    resolved.repository.githubRepoId === 998877 &&
      resolved.repository.fullName ===
        "Krishiv-Mahajan/vedam_cohert_dashboard" &&
      resolved.repository.isArchived === false,
    "Test 3c: the repository identity is carried through",
  );

  const openPayload = basePayload();
  openPayload.state = "open";
  openPayload.merged = false;
  openPayload.merged_at = null;
  openPayload.closed_at = null;
  const openResolved = toResolvedPullRequest(openPayload);
  assert(
    openResolved.state === "open" &&
      openResolved.mergedAt === null &&
      openResolved.closedAt === null,
    "Test 3d: an unmerged pull request carries no merge evidence",
  );

  const archivedPayload = basePayload();
  archivedPayload.base = {
    repo: {
      id: 998877,
      full_name: "Krishiv-Mahajan/vedam_cohert_dashboard",
      html_url: "https://github.com/Krishiv-Mahajan/vedam_cohert_dashboard",
      archived: true,
    },
  };
  assert(
    toResolvedPullRequest(archivedPayload).repository.isArchived === true,
    "Test 3e: an archived repository is recorded as archived",
  );

  let threw = false;
  try {
    toResolvedPullRequest({ ...basePayload(), user: null });
  } catch (error) {
    threw =
      error instanceof GitHubIngestionError && error.failure === "unavailable";
  }
  assert(threw, "Test 3f: a payload with no author is refused, not guessed");

  let repoThrew = false;
  try {
    toResolvedPullRequest({ ...basePayload(), base: { repo: null } });
  } catch (error) {
    repoThrew =
      error instanceof GitHubIngestionError && error.failure === "unavailable";
  }
  assert(repoThrew, "Test 3g: a payload with no repository is refused");
}

function testUpsertPayloads() {
  const resolved: ResolvedPullRequest = toResolvedPullRequest(basePayload());
  const repository = buildRepositoryUpsert(resolved, SYNCED_AT);
  const pullRequest = buildPullRequestUpsert(resolved, "repo-uuid", SYNCED_AT);

  assert(
    repository.github_repo_id === 998877 &&
      repository.full_name === "Krishiv-Mahajan/vedam_cohert_dashboard" &&
      repository.sync_status === "ok" &&
      repository.last_synced_at === SYNCED_AT,
    "Test 4a: the repository payload is keyed on github_repo_id",
  );

  assert(
    pullRequest.repository_id === "repo-uuid" &&
      pullRequest.github_pr_id === 1748293011 &&
      pullRequest.number === 47 &&
      pullRequest.state === "merged" &&
      pullRequest.author_github_user_id === 1234567,
    "Test 4b: the pull request payload carries the foreign key and identity",
  );

  assert(
    pullRequest.merged_at === "2026-12-13T19:30:00.000Z" &&
      pullRequest.last_sync_error === null &&
      pullRequest.sync_status === "ok",
    "Test 4c: merge evidence and sync status are written explicitly",
  );

  const openPayload = basePayload();
  openPayload.state = "closed";
  openPayload.merged = false;
  openPayload.merged_at = null;
  const openRow = buildPullRequestUpsert(
    toResolvedPullRequest(openPayload),
    "repo-uuid",
    SYNCED_AT,
  );
  assert(
    openRow.state === "closed" && openRow.merged_at === null,
    "Test 4d: a closed and unmerged pull request writes no merged_at, which the table check requires",
  );
}

function testFailureMapping() {
  assert(
    GITHUB_FAILURE_STATUS.invalid_url === 400 &&
      GITHUB_FAILURE_STATUS.not_found === 404 &&
      GITHUB_FAILURE_STATUS.gone === 410 &&
      GITHUB_FAILURE_STATUS.rate_limited === 429 &&
      GITHUB_FAILURE_STATUS.unavailable === 502,
    "Test 5a: every failure maps to one HTTP status",
  );

  assert(
    Object.values(GITHUB_FAILURE_MESSAGES).every(
      (message) => message.length > 10 && !message.includes("SQL"),
    ),
    "Test 5b: every failure has a plain sentence a learner can act on",
  );

  const error = new GitHubIngestionError("rate_limited");
  assert(
    error.failure === "rate_limited" &&
      error.message === GITHUB_FAILURE_MESSAGES.rate_limited &&
      error.name === "GitHubIngestionError",
    "Test 5c: the error carries its failure and its sentence",
  );

  assert(
    ingestPullRequestInputSchema.safeParse({ url: "   " }).success === false &&
      ingestPullRequestInputSchema.safeParse({ url: "x".repeat(501) })
        .success === false &&
      ingestPullRequestInputSchema.safeParse({
        url: "https://github.com/a/b/pull/1",
      }).success === true,
    "Test 5d: the input schema rejects blank and oversized URLs and accepts a real one",
  );
}

function testHardening() {
  assert(
    parsePullRequestUrl("http://github.com/a/b/pull/1") === null,
    "Test 6a: http is refused, only https is accepted",
  );
  assert(
    parsePullRequestUrl("https://gitlab.com/a/b/pull/1") === null &&
      parsePullRequestUrl("https://github.com.evil.test/a/b/pull/1") === null,
    "Test 6h: another host is refused, including a lookalike host",
  );
  assert(
    parsePullRequestUrl("https://github.com/a/b/pull/1/files") === null &&
      parsePullRequestUrl("https://github.com/a/b/pull/1/commits") === null,
    "Test 6b: a trailing path to part of a pull request is refused",
  );
  assert(
    parsePullRequestUrl("https://github.com/a/b/pull/1")?.number === 1 &&
      parsePullRequestUrl("https://github.com/a/b/pull/1/")?.number === 1,
    "Test 6c: the bare URL and its trailing slash are accepted",
  );

  const notGitHub = basePayload();
  notGitHub.html_url = "https://evil.example.com/a/b/pull/47";
  let refusedHtmlUrl = false;
  try {
    toResolvedPullRequest(notGitHub);
  } catch (error) {
    refusedHtmlUrl = error instanceof GitHubIngestionError;
  }
  assert(
    refusedHtmlUrl,
    "Test 6d: a pull request html_url off github.com is refused",
  );

  const httpHtmlUrl = basePayload();
  httpHtmlUrl.html_url = "http://github.com/a/b/pull/47";
  let refusedHttp = false;
  try {
    toResolvedPullRequest(httpHtmlUrl);
  } catch (error) {
    refusedHttp = error instanceof GitHubIngestionError;
  }
  assert(refusedHttp, "Test 6e: an http html_url is refused");

  const resolved = toResolvedPullRequest(basePayload());
  const inserted = buildRepositoryUpsert(resolved, SYNCED_AT, "insert");
  const synced = buildRepositoryUpsert(resolved, SYNCED_AT, "sync");
  assert(
    inserted.sync_status === "ok" &&
      inserted.last_sync_error === null &&
      synced.sync_status === undefined &&
      synced.last_sync_error === undefined,
    "Test 6f: sync state is written on insert only, never on refresh",
  );

  const prInserted = buildPullRequestUpsert(
    resolved,
    "repo-1",
    SYNCED_AT,
    "insert",
  );
  const prSynced = buildPullRequestUpsert(
    resolved,
    "repo-1",
    SYNCED_AT,
    "sync",
  );
  assert(
    prInserted.sync_status === "ok" &&
      prSynced.sync_status === undefined &&
      prSynced.last_sync_error === undefined &&
      prSynced.title === resolved.title,
    "Test 6g: a refreshed pull request keeps its GitHub facts and its sync state",
  );
}

function testSharedQuotaProtection() {
  const now = new Date("2026-12-15T12:00:00.000Z");

  assert(
    isRecentResult("2026-12-15T11:55:00.000Z", now),
    "Test 7a: a result recorded five minutes ago is reused instead of asking GitHub again",
  );

  assert(
    !isRecentResult("2026-12-15T11:45:00.000Z", now),
    "Test 7b: a result older than the reuse window is fetched again",
  );

  assert(
    !isRecentResult(null, now) && !isRecentResult("not a date", now),
    "Test 7c: a missing or unreadable timestamp is never treated as fresh",
  );

  assert(
    !isRecentResult("2026-12-15T12:05:00.000Z", now),
    "Test 7d: a timestamp in the future is not treated as fresh",
  );

  assert(
    isRecentResult(
      new Date(
        now.getTime() - RECENT_RESULT_TTL_MINUTES * 60 * 1000,
      ).toISOString(),
      now,
    ),
    "Test 7e: the window boundary is inclusive",
  );

  assert(
    submissionLimitReached(SUBMISSIONS_PER_HOUR) &&
      !submissionLimitReached(SUBMISSIONS_PER_HOUR - 1),
    "Test 7f: the per-member submission limit triggers at the limit and not before",
  );

  assert(
    submissionWindowStart(now) === "2026-12-15T11:00:00.000Z",
    "Test 7g: the counting window is the last hour",
  );

  const stored = toResolvedFromStored(
    {
      githubPrId: 1748293011,
      number: 47,
      title: "chore(05): sync module/05 with development",
      htmlUrl:
        "https://github.com/Krishiv-Mahajan/vedam_cohert_dashboard/pull/47",
      authorGithubUserId: 1234567,
      state: "merged",
      mergedAt: "2026-12-13T19:30:00.000Z",
      closedAt: null,
      mergeCommitSha: "abc123",
      lastSyncedAt: "2026-12-15T11:55:00.000Z",
    },
    {
      githubRepoId: 998877,
      fullName: "Krishiv-Mahajan/vedam_cohert_dashboard",
      htmlUrl: "https://github.com/Krishiv-Mahajan/vedam_cohert_dashboard",
      isArchived: false,
    },
  );

  assert(
    stored.githubPrId === 1748293011 &&
      stored.state === "merged" &&
      stored.mergedAt === "2026-12-13T19:30:00.000Z" &&
      stored.repository.githubRepoId === 998877,
    "Test 7h: a reused row carries the same evidence a fresh fetch would",
  );

  assert(
    stored.authorLogin === "",
    "Test 7i: the stored row has no author login and none is invented for it",
  );
}

function testAppJwt() {
  const now = Date.parse("2026-12-16T00:00:00.000Z");
  const claims = buildAppJwtClaims("123456", now);

  assert(
    claims.iss === "123456" &&
      claims.exp - claims.iat === APP_JWT_LIFETIME_SECONDS,
    "Test 8a: the App JWT carries the App id and a lifetime inside GitHub's ten minutes",
  );

  assert(
    claims.iat === Math.floor(now / 1000) - 60,
    "Test 8b: the token is backdated a minute so a fast clock cannot reject it",
  );

  const { privateKey, publicKey } = crypto.generateKeyPairSync("rsa", {
    modulusLength: 2048,
  });
  const pem = privateKey.export({ type: "pkcs1", format: "pem" }).toString();
  const jwt = buildAppJwt("123456", pem, now);
  const [header, payload, signature] = jwt.split(".");

  assert(
    header !== undefined && payload !== undefined && signature !== undefined,
    "Test 8c: the JWT has three segments",
  );

  const decodedHeader = JSON.parse(
    Buffer.from(header, "base64url").toString("utf8"),
  ) as { alg: string; typ: string };
  assert(
    decodedHeader.alg === "RS256" && decodedHeader.typ === "JWT",
    "Test 8d: the JWT is an RS256 token, which is what GitHub requires",
  );

  const verified = crypto
    .createVerify("RSA-SHA256")
    .update(`${header}.${payload}`)
    .verify(
      publicKey.export({ type: "spki", format: "pem" }).toString(),
      Buffer.from(signature, "base64url"),
    );

  assert(
    verified,
    "Test 8e: the signature verifies against the App's public key",
  );
}

function testLinkedIssueAndRateLimit() {
  assert(
    parseLinkedIssueNumber("This closes #12 after review") === 12,
    "Test 9a: a closing keyword finds the issue number",
  );
  assert(
    parseLinkedIssueNumber("Fixes: #7") === 7 &&
      parseLinkedIssueNumber("resolved #3") === 3,
    "Test 9b: the other closing keywords and a colon are accepted",
  );
  assert(
    parseLinkedIssueNumber("Closes other/repo#42") === null,
    "Test 9c: a cross-repository reference is not resolved against this repository",
  );
  assert(
    parseLinkedIssueNumber("no keyword here #12") === null &&
      parseLinkedIssueNumber(null) === null,
    "Test 9d: a number without a closing keyword, and an empty body, give nothing",
  );
  assert(
    parseLinkedIssueNumber("Closes #0") === null,
    "Test 9e: a zero is not an issue number",
  );

  const headers = new Headers({
    "x-ratelimit-limit": "5000",
    "x-ratelimit-remaining": "4998",
    "x-ratelimit-reset": "1767225600",
    "x-ratelimit-resource": "core",
  });
  const snapshot = readRateLimit(headers);

  assert(
    snapshot.limit === 5000 &&
      snapshot.remaining === 4998 &&
      snapshot.resource === "core" &&
      snapshot.resetAt === new Date(1767225600 * 1000).toISOString(),
    "Test 9f: the rate-limit headers are read into a reportable snapshot",
  );

  const empty = readRateLimit(new Headers());
  assert(
    empty.limit === null && empty.remaining === null && empty.resetAt === null,
    "Test 9g: a response without rate-limit headers reports nothing rather than zero",
  );
}

function testPublicRepositoryRule() {
  const publicPayload = basePayload();
  publicPayload.base = {
    repo: {
      id: 998877,
      full_name: "Krishiv-Mahajan/vedam_cohert_dashboard",
      html_url: "https://github.com/Krishiv-Mahajan/vedam_cohert_dashboard",
      archived: false,
      private: false,
      visibility: "public",
    },
  };

  assert(
    toResolvedPullRequest(publicPayload).repository.isPublic,
    "Test 10a: a public repository is accepted as evidence",
  );

  const privatePayload = basePayload();
  privatePayload.base = {
    repo: {
      id: 998877,
      full_name: "Krishiv-Mahajan/vedam_cohert_dashboard",
      html_url: "https://github.com/Krishiv-Mahajan/vedam_cohert_dashboard",
      archived: false,
      private: true,
      visibility: "private",
    },
  };

  assert(
    !toResolvedPullRequest(privatePayload).repository.isPublic,
    "Test 10b: a private repository is not accepted as evidence",
  );

  const silentPayload = basePayload();
  silentPayload.base = {
    repo: {
      id: 998877,
      full_name: "Krishiv-Mahajan/vedam_cohert_dashboard",
      html_url: "https://github.com/Krishiv-Mahajan/vedam_cohert_dashboard",
      archived: false,
    },
  };

  assert(
    !toResolvedPullRequest(silentPayload).repository.isPublic,
    "Test 10c: a payload that does not say the repository is public is treated as not public",
  );

  assert(
    GITHUB_FAILURE_STATUS.not_public === 422 &&
      GITHUB_FAILURE_MESSAGES.not_public.includes("public repositories"),
    "Test 10d: a private repository is refused with its own message and status",
  );
}

function testRateLimitQuotaDetails() {
  const now = new Date("2026-12-20T18:15:00.000Z");
  const window = computeFixedQuotaWindow(now, 60);

  assert(
    window.windowStart === "2026-12-20T18:00:00.000Z" &&
      window.resetAt === "2026-12-20T19:00:00.000Z" &&
      window.retryAfterSeconds === 2700,
    "Test 11a: computeFixedQuotaWindow aligns to the UTC hour and computes retry seconds",
  );

  const fromDbRow = buildRateLimitedQuota({
    now,
    windowStartIso: "2026-12-20T18:00:00.000Z",
    used: 10,
    limit: 10,
  });
  assert(
    fromDbRow.remaining === 0 &&
      fromDbRow.limit === 10 &&
      fromDbRow.resetAt === "2026-12-20T19:00:00.000Z" &&
      fromDbRow.retryAfterSeconds === 2700,
    "Test 11b: buildRateLimitedQuota returns DB-backed remaining count and reset time",
  );

  const fallback = buildRateLimitedQuota({
    now,
    windowStartIso: "2026-12-20T16:00:00.000Z",
    used: 3,
    limit: 10,
  });
  assert(
    fallback.remaining === 0 && fallback.resetAt === "2026-12-20T19:00:00.000Z",
    "Test 11c: stale DB window falls back to the current aligned window with 0 remaining",
  );

  assert(
    formatRetryDuration(30) === "under a minute" &&
      formatRetryDuration(60) === "1 minute" &&
      formatRetryDuration(125) === "3 minutes",
    "Test 11d: formatRetryDuration formats human-readable wait durations",
  );

  const ist = formatQuotaResetTimeIst("2026-12-20T19:00:00.000Z");
  assert(
    ist.includes("IST") && ist.includes("12:30"),
    `Test 11e: formatQuotaResetTimeIst converts UTC to IST (${ist})`,
  );

  const message = formatRateLimitMessage(fromDbRow);
  assert(
    message.includes("0 of 10 remaining") &&
      message.includes("IST") &&
      message.includes("45 minutes"),
    "Test 11f: formatRateLimitMessage states both remaining count and retry time",
  );
}

function main() {
  testUrlParsing();
  testStateMapping();
  testResolvedMapping();
  testUpsertPayloads();
  testFailureMapping();
  testHardening();
  testSharedQuotaProtection();
  testAppJwt();
  testLinkedIssueAndRateLimit();
  testPublicRepositoryRule();
  testRateLimitQuotaDetails();

  console.log(
    `\n=== F12 PR INGESTION UNIT TEST SUMMARY: ${passed} passed, ${failed} failed ===`,
  );
  if (failed > 0) {
    process.exit(1);
  }
}

main();
