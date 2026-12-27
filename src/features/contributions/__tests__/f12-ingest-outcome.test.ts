// Which answer the member sees when a pull request paste comes back.
//
// One route answer can carry the record and the hourly quota at the same time
// only in the sense that the quota was already spent: a repeat answered from our
// own rows performs no GitHub read, so #316 returns it before reserving a slot.
// These checks pin the order, so the form cannot start telling a member to wait
// for a record that already exists.

import {
  describePullRequestIngestOutcome,
  hasQuotaDetails,
  isAlreadyRecordedResponse,
  type PullRequestIngestResponse,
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

const QUOTA = {
  remaining: 0,
  limit: 10,
  resetAt: "2026-12-27T09:30:00.000Z",
  retryAfterSeconds: 1380,
};

const ACCEPTED: PullRequestIngestResponse = {
  ok: true,
  kind: "recorded",
  pullRequestId: "0f000000-0000-0000-0000-000000000001",
  number: 316,
  title:
    "fix: return retry time and remaining count on PR ingestion rate limit",
  state: "merged",
  htmlUrl: "https://github.com/Krishiv-Mahajan/vedam_cohert_dashboard/pull/316",
};

const ALREADY_RECORDED: PullRequestIngestResponse = {
  ...ACCEPTED,
  kind: "cached",
  alreadyRecorded: true,
};

const RATE_LIMITED: PullRequestIngestResponse = {
  ok: false,
  code: "rate_limited",
  message:
    "Hourly pull request limit reached (0 of 10 remaining). Try again at 3:00 PM IST (in 23 minutes).",
  ...QUOTA,
};

function testAcceptedAsNewRecord() {
  assert(
    describePullRequestIngestOutcome(ACCEPTED) === "recorded",
    "a new record is presented as recorded",
  );
  assert(
    !isAlreadyRecordedResponse(ACCEPTED),
    "a new record is not an already-recorded answer",
  );
}

function testAlreadyRecorded() {
  assert(
    describePullRequestIngestOutcome(ALREADY_RECORDED) === "already_recorded",
    "a cached repeat is presented as already recorded",
  );
  assert(
    isAlreadyRecordedResponse({ kind: "cached" }),
    "kind alone marks a cached answer, so an older payload still reads correctly",
  );
}

function testRefusedByTheHourlyLimit() {
  assert(
    describePullRequestIngestOutcome(RATE_LIMITED) === "rate_limited",
    "a refusal with quota detail is presented as the hourly limit",
  );
  assert(
    describePullRequestIngestOutcome({
      ok: false,
      code: "rate_limited",
      message: "Hourly pull request limit reached. Try again later.",
    }) === "failed",
    "a refusal without quota detail keeps the server's sentence instead of an empty limit panel",
  );
  assert(
    !hasQuotaDetails({ ok: false, code: "rate_limited" }),
    "no remaining count, reset time or wait means no quota detail",
  );
}

function testAlreadyRecordedWhileOverTheLimit() {
  // #316 stops a cached repeat from spending a slot, so this member can be at
  // zero remaining and still get their record back.
  const combined: PullRequestIngestResponse = {
    ...ALREADY_RECORDED,
    ...QUOTA,
  };

  assert(
    describePullRequestIngestOutcome(combined) === "already_recorded",
    "already recorded wins over the hourly limit when both apply",
  );
  assert(
    describePullRequestIngestOutcome(combined) !== "rate_limited",
    "the combined answer never reads as a limit, so the member is not told to retry a finished paste",
  );
  assert(
    hasQuotaDetails(combined),
    "the quota detail is present in the combined answer, so precedence is what decides it",
  );

  const withRetryHeaderOnly: PullRequestIngestResponse = {
    ...ALREADY_RECORDED,
    retryAfterSeconds: QUOTA.retryAfterSeconds,
  };
  assert(
    describePullRequestIngestOutcome(withRetryHeaderOnly) ===
      "already_recorded",
    "a Retry-After header read onto a cached answer cannot turn it into a refusal",
  );
}

function testOtherFailures() {
  assert(
    describePullRequestIngestOutcome({
      ok: false,
      code: "not_author",
      message: "That pull request was authored by someone else.",
    }) === "failed",
    "an attribution refusal stays a plain sentence",
  );
  assert(
    describePullRequestIngestOutcome({
      ok: false,
      message: "Could not record that pull request. Try again in a moment.",
    }) === "failed",
    "a network failure stays a plain sentence",
  );
}

function main() {
  testAcceptedAsNewRecord();
  testAlreadyRecorded();
  testRefusedByTheHourlyLimit();
  testAlreadyRecordedWhileOverTheLimit();
  testOtherFailures();

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed > 0) {
    process.exitCode = 1;
  }
}

main();
