import fs from "node:fs";
import path from "node:path";

// The member's recorded pull requests (F12 / S09).
//
// Recording a pull request writes `pull_requests`; a claim is a separate row a
// member files afterwards. The page used to read only `contribution_claims`, so
// a member who recorded a pull request and had not claimed it saw nothing
// anywhere. These checks cover the mapper that flattens the embed, and the page
// and query that put the listing on screen.

import {
  mapRecordedPullRequest,
  pickClaimStatus,
  type RecordedPullRequestRowInput,
} from "../types/recorded-pull-requests";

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

const baseRow: RecordedPullRequestRowInput = {
  id: "0f000000-0000-0000-0000-000000000001",
  repository_id: "0f000000-0000-0000-0000-000000000099",
  number: 412,
  title: "Add the stock reconciliation view",
  html_url: "https://github.com/example/repo/pull/412",
  state: "merged",
  merged_at: "2026-12-01T10:00:00+00:00",
  repositories: { full_name: "example/repo" },
  contribution_claims: null,
};

function testRecordedPullRequestWithoutClaim() {
  const row = mapRecordedPullRequest(baseRow);

  assert(
    row.claimStatus === null,
    "a recorded pull request with no claim maps to a null claim status",
  );
  assert(
    row.repositoryName === "example/repo",
    "the repository full name is carried onto the row",
  );
  assert(
    row.eligibilityPreview.expectedAward === "zero",
    "unclassified repository defaults to expectedAward zero",
  );

  const verifiedBeforeMerge = mapRecordedPullRequest(baseRow, [
    {
      repositoryId: baseRow.repository_id,
      category: "verified",
      effectivePeriod: "[2026-11-01T00:00:00+00:00,)",
    },
  ]);
  assert(
    verifiedBeforeMerge.eligibilityPreview.expectedAward === "eligible",
    "PR merged after repository became verified is marked eligible",
  );

  const verifiedAfterMerge = mapRecordedPullRequest(baseRow, [
    {
      repositoryId: baseRow.repository_id,
      category: "verified",
      effectivePeriod: "[2026-12-15T00:00:00+00:00,)",
    },
  ]);
  assert(
    verifiedAfterMerge.eligibilityPreview.expectedAward === "zero",
    "PR merged before repository became verified shows expectedAward zero",
  );
  const verifiedAfterMergeUtcEvening = mapRecordedPullRequest(baseRow, [
    {
      repositoryId: baseRow.repository_id,
      category: "verified",
      effectivePeriod: "[2026-12-20T20:00:00+00:00,)",
    },
  ]);
  assert(
    verifiedAfterMergeUtcEvening.eligibilityPreview.reason.includes(
      "21 Dec 2026",
    ),
    "future verified eligibility date formats in Asia/Kolkata",
  );
  assert(
    row.mergedAt === "2026-12-01T10:00:00+00:00",
    "the merge time is carried onto the row",
  );
  assert(
    row.state === "merged",
    "the pull request state is carried onto the row",
  );
}

function testRecordedPullRequestWithClaim() {
  const row = mapRecordedPullRequest({
    ...baseRow,
    contribution_claims: { status: "in_review" },
  });

  assert(
    row.claimStatus === "in_review",
    "a filed claim shows its status beside the recorded pull request",
  );
}

function testClaimEmbedFlattening() {
  assert(pickClaimStatus(null) === null, "no claim embed is read as no claim");
  assert(
    pickClaimStatus({ status: "approved" }) === "approved",
    "a to-one claim embed is read as its status",
  );
  assert(
    pickClaimStatus([{ status: "held" }]) === "held",
    "a to-many claim embed is read as its first status",
  );
  assert(
    pickClaimStatus([]) === null,
    "an empty claim embed is read as no claim",
  );
}

function testMissingRepositoryIsNamed() {
  const row = mapRecordedPullRequest({ ...baseRow, repositories: null });

  assert(
    row.repositoryName === "Unknown repository",
    "a pull request whose repository is not visible still renders",
  );
}

/**
 * The listing has to read `pull_requests`, not `contribution_claims`: reading
 * only claims is the defect. The row policies on both tables scope the rows to
 * the caller, so the query must not reach for the service role to do it.
 */
function testQueryReadsRecordedPullRequests() {
  const source = fs.readFileSync(
    path.join(__dirname, "../queries/get-my-recorded-pull-requests.ts"),
    "utf8",
  );

  assert(
    source.includes('.from("pull_requests")'),
    "the listing query reads pull_requests",
  );
  assert(
    !source.includes('.from("contribution_claims")'),
    "the listing query does not read contribution_claims as its source",
  );
  assert(
    !source.includes("service_role") && !source.includes("createAdminClient"),
    "the listing query runs as the caller, not the service role",
  );
  assert(
    source.includes("contribution_claims ( status )"),
    "the listing query reads the claim status as an embed",
  );
}

function testPageRendersTheListing() {
  const source = fs.readFileSync(
    path.join(__dirname, "../../../app/(dashboard)/app/contributions/page.tsx"),
    "utf8",
  );

  assert(
    source.includes("getMyRecordedPullRequests"),
    "the contributions page loads the recorded pull requests",
  );
  assert(
    source.includes("<RecordedPullRequestList"),
    "the contributions page renders the recorded pull request list",
  );
  assert(
    source.includes("Recorded pull requests"),
    "the listing is headed on the page",
  );
}

function main() {
  testRecordedPullRequestWithoutClaim();
  testRecordedPullRequestWithClaim();
  testClaimEmbedFlattening();
  testMissingRepositoryIsNamed();
  testQueryReadsRecordedPullRequests();
  testPageRendersTheListing();

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed > 0) {
    process.exitCode = 1;
  }
}

main();
