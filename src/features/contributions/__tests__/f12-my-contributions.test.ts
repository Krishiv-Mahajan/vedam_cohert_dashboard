import fs from "node:fs";
import path from "node:path";
import {
  CLAIM_STATUS_LABELS,
  asSafeHttpsUrl,
  CLAIM_STATUS_TONES,
  buildTimeline,
  describeClaimStatus,
  describePullRequestState,
  formatClaimSubmissionLine,
  formatContributionDate,
  getClaimStatusTone,
  isAwardEligibleClaim,
  isClaimOpen,
  mapClaimRow,
  parseClaimIssueContext,
  resolvePullRequestDisplay,
  sortTimeline,
  summarizeClaimCounts,
  type ClaimRowInput,
  type ContributionClaimStatus,
} from "../types/claims";
import {
  LINKED_ISSUE_URL_ERROR,
  parseFileContributionClaimInput,
  parseLinkedGitHubIssueUrl,
} from "../utils/claim-submission";
import { isAlreadyRecordedResponse } from "../types/pull-requests";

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

const ALL_STATUSES: ContributionClaimStatus[] = [
  "tracking",
  "submitted",
  "evidence_checks",
  "in_review",
  "awaiting_signoff",
  "approved",
  "needs_evidence",
  "held",
  "declined",
  "withdrawn",
];

function testStatusLabels() {
  const labelled = ALL_STATUSES.every(
    (status) =>
      typeof CLAIM_STATUS_LABELS[status] === "string" &&
      CLAIM_STATUS_LABELS[status].length > 2 &&
      typeof CLAIM_STATUS_TONES[status] === "string",
  );

  assert(
    labelled && Object.keys(CLAIM_STATUS_LABELS).length === 10,
    "Test 1a: all ten claim statuses have a label and a tone",
  );

  assert(
    ALL_STATUSES.every(
      (status) => describeClaimStatus(status) === CLAIM_STATUS_LABELS[status],
    ),
    "Test 1b: describeClaimStatus reads the same label table",
  );

  assert(
    getClaimStatusTone("approved") === "positive" &&
      getClaimStatusTone("held") === "warning" &&
      getClaimStatusTone("declined") === "negative" &&
      getClaimStatusTone("in_review") === "progress",
    "Test 1c: the tone groups approved, held, declined and in review correctly",
  );
}

function testOpenAndClosed() {
  assert(
    isClaimOpen("tracking") &&
      isClaimOpen("submitted") &&
      isClaimOpen("in_review") &&
      isClaimOpen("needs_evidence"),
    "Test 2a: live statuses count as open",
  );

  assert(
    !isClaimOpen("approved") &&
      !isClaimOpen("declined") &&
      !isClaimOpen("withdrawn"),
    "Test 2b: approved, declined and withdrawn count as closed",
  );
}

function testTimeline() {
  const sorted = sortTimeline([
    {
      id: "c",
      toStatus: "in_review",
      createdAt: "2026-12-03T10:00:00.000Z",
    },
    {
      id: "a",
      toStatus: "tracking",
      createdAt: "2026-12-01T10:00:00.000Z",
    },
    {
      id: "b",
      toStatus: "submitted",
      createdAt: "2026-12-02T10:00:00.000Z",
    },
  ]);

  assert(
    sorted.map((entry) => entry.id).join(",") === "a,b,c",
    "Test 3a: the timeline sorts oldest first",
  );

  const tie = sortTimeline([
    { id: "z", toStatus: "tracking", createdAt: "2026-12-01T10:00:00.000Z" },
    { id: "y", toStatus: "submitted", createdAt: "2026-12-01T10:00:00.000Z" },
  ]);
  assert(
    tie.map((entry) => entry.id).join(",") === "y,z",
    "Test 3b: identical timestamps fall back to a stable id order",
  );

  const built = buildTimeline([
    {
      id: "1",
      toStatus: "submitted",
      createdAt: "2026-12-01T10:00:00.000Z",
      explanation: "  Awaiting evidence review.  ",
    },
    {
      id: "2",
      toStatus: "needs_evidence",
      createdAt: "2026-12-02T10:00:00.000Z",
      explanation: "   ",
    },
  ]);

  assert(
    built[0].label === "Submitted" && built[1].label === "Needs evidence",
    "Test 3c: timeline entries carry the readable status label",
  );

  assert(
    built[0].explanation === "Awaiting evidence review." &&
      built[1].explanation === null,
    "Test 3d: explanations are trimmed and blank ones become null",
  );

  const original = [
    {
      id: "b",
      toStatus: "in_review" as const,
      createdAt: "2026-12-02T10:00:00.000Z",
    },
    {
      id: "a",
      toStatus: "tracking" as const,
      createdAt: "2026-12-01T10:00:00.000Z",
    },
  ];
  sortTimeline(original);
  assert(
    original[0].id === "b",
    "Test 3e: sorting does not mutate the caller's array",
  );
}

function testPullRequestDisplay() {
  const visible = resolvePullRequestDisplay({
    pullRequest: {
      number: 49,
      title: "feat(05): ingest pull requests from GitHub (F12)",
      htmlUrl:
        "https://github.com/Krishiv-Mahajan/vedam_cohert_dashboard/pull/49",
      state: "open",
    },
    pullRequestId: "pr-uuid",
  });
  assert(
    visible.pullRequest?.number === 49 && visible.unavailable === false,
    "Test 4a: a readable pull request is shown",
  );

  const hidden = resolvePullRequestDisplay({
    pullRequest: null,
    pullRequestId: "pr-uuid",
  });
  assert(
    hidden.pullRequest === null && hidden.unavailable === true,
    "Test 4b: a claim whose pull request row is not readable is marked unavailable, not blank",
  );

  const absent = resolvePullRequestDisplay({
    pullRequest: null,
    pullRequestId: null,
  });
  assert(
    absent.unavailable === false,
    "Test 4c: a claim with no pull request at all is not reported as unavailable",
  );

  assert(
    describePullRequestState("merged") === "Merged" &&
      describePullRequestState("closed") === "Closed, not merged" &&
      describePullRequestState("open") === "Open",
    "Test 4d: closed and merged never read the same",
  );
}

function testRowMapping() {
  const row: ClaimRowInput = {
    id: "claim-1",
    status: "needs_evidence",
    submitted_at: "2026-12-02T09:00:00.000Z",
    created_at: "2026-12-01T09:00:00.000Z",
    safe_explanation: "  Add the test output.  ",
    pull_request_id: "pr-1",
    curated_issues: {
      title: "Fix the pagination cursor",
      html_url: "https://github.com/acme/repo/issues/12",
    },
    pull_requests: {
      number: 49,
      title: "feat(05): ingest pull requests from GitHub (F12)",
      html_url: "https://github.com/acme/repo/pull/49",
      state: "merged",
    },
    claim_status_events: [
      {
        id: "event-2",
        to_status: "needs_evidence",
        safe_explanation: "Evidence requested.",
        created_at: "2026-12-03T09:00:00.000Z",
      },
      {
        id: "event-1",
        to_status: "tracking",
        safe_explanation: null,
        created_at: "2026-12-01T09:00:00.000Z",
      },
    ],
  };

  const claim = mapClaimRow(row);

  assert(
    claim.statusLabel === "Needs evidence" &&
      claim.statusTone === "warning" &&
      claim.isOpen === true,
    "Test 5a: a raw row maps its status through the same label table",
  );

  assert(
    claim.timeline.length === 2 &&
      claim.timeline[0].toStatus === "tracking" &&
      claim.timeline[1].toStatus === "needs_evidence",
    "Test 5b: snake_case status events map into an ordered timeline, not undefined entries",
  );

  assert(
    claim.timeline[1].label === "Needs evidence" &&
      claim.timeline[1].createdAt === "2026-12-03T09:00:00.000Z" &&
      claim.timeline[1].explanation === "Evidence requested.",
    "Test 5c: snake_case created_at and safe_explanation reach the timeline entry",
  );

  assert(
    claim.pullRequest?.htmlUrl === "https://github.com/acme/repo/pull/49" &&
      claim.pullRequestUnavailable === false,
    "Test 5d: the pull request keeps its url and is marked visible",
  );

  assert(
    claim.issueTitle === "Fix the pagination cursor" &&
      claim.issueUrl === "https://github.com/acme/repo/issues/12",
    "Test 5e: the linked issue is carried through",
  );

  assert(
    claim.explanation === "Add the test output." &&
      claim.submittedAt === "2026-12-02T09:00:00.000Z",
    "Test 5f: the claim explanation is trimmed and the submitted date kept",
  );

  const hidden = mapClaimRow({
    ...row,
    pull_requests: null,
    claim_status_events: null,
  });
  assert(
    hidden.pullRequest === null &&
      hidden.pullRequestUnavailable === true &&
      hidden.timeline.length === 0,
    "Test 5g: a row with no readable pull request and no events still maps cleanly",
  );
}

function testLinkSafety() {
  assert(
    asSafeHttpsUrl("javascript:alert(1)") === null &&
      asSafeHttpsUrl("data:text/html,hi") === null &&
      asSafeHttpsUrl("not a url") === null &&
      asSafeHttpsUrl(null) === null,
    "Test 6a: a link that is not https is dropped, not rendered",
  );
  assert(
    asSafeHttpsUrl("https://github.com/a/b/issues/7") ===
      "https://github.com/a/b/issues/7",
    "Test 6b: an https link is kept",
  );
  assert(
    asSafeHttpsUrl("http://github.com/a/b/issues/7") === null,
    "Test 6d: plain http is refused",
  );
  assert(
    asSafeHttpsUrl("https://user:pass@github.com/a/b/issues/7") === null &&
      asSafeHttpsUrl("https://token@github.com/a/b/issues/7") === null,
    "Test 6e: a link with embedded credentials is refused",
  );

  const row: ClaimRowInput = {
    id: "claim-9",
    status: "submitted",
    submitted_at: "2026-12-01T10:00:00.000Z",
    created_at: "2026-12-01T09:00:00.000Z",
    safe_explanation: null,
    pull_request_id: "pr-9",
    curated_issues: {
      title: "Fix the flaky test",
      html_url: "javascript:alert(1)",
    },
    pull_requests: {
      number: 47,
      title: "fix: flaky test",
      html_url: "javascript:alert(1)",
      state: "merged",
    },
    claim_status_events: null,
  };
  const mapped = mapClaimRow(row);
  assert(
    mapped.pullRequest !== null &&
      mapped.pullRequest.htmlUrl === null &&
      mapped.issueUrl === null,
    "Test 6c: unsafe issue and pull request links map to no link at all",
  );
}

function testAwardEligibilityAndCounts() {
  const baseRow: ClaimRowInput = {
    id: "claim-elig",
    status: "tracking",
    submitted_at: null,
    created_at: "2026-12-26T22:19:24.999Z",
    safe_explanation: null,
    pull_request_id: "pr-292",
    curated_issues: null,
    pull_requests: {
      repository_id: "repo-krkn",
      number: 292,
      title: "test: improve coverage",
      html_url: "https://github.com/krkn-chaos/krkn-lib/pull/292",
      state: "open",
      merged_at: null,
    },
    claim_status_events: null,
  };

  const unclassifiedOpen = mapClaimRow(baseRow, []);
  assert(
    unclassifiedOpen.expectedAward === "zero",
    "Test 7a: open PR in unclassified repo maps to zero expected award",
  );

  const mergedBeforeVerified = mapClaimRow(
    {
      ...baseRow,
      status: "submitted",
      pull_requests: {
        repository_id: "repo-logmorph",
        number: 13,
        title: "old merged PR",
        html_url: "https://github.com/Krishiv-Mahajan/LogMorph/pull/13",
        state: "merged",
        merged_at: "2026-09-17T07:49:46Z",
      },
    },
    [
      {
        repositoryId: "repo-logmorph",
        category: "verified",
        effectivePeriod: '["2026-12-24 14:20:56+00",)',
      },
    ],
  );
  assert(
    mergedBeforeVerified.expectedAward === "zero",
    "Test 7b: PR merged before repository became verified maps to zero expected award",
  );

  const verifiedOpen = mapClaimRow(baseRow, [
    {
      repositoryId: "repo-krkn",
      category: "verified",
      effectivePeriod: '["2026-12-24 14:12:11+00",)',
    },
  ]);
  assert(
    verifiedOpen.expectedAward === "eligible",
    "Test 7c: open PR in verified repo maps to eligible expected award",
  );

  const verifiedMerged = mapClaimRow(
    {
      ...baseRow,
      status: "submitted",
      pull_requests: {
        repository_id: "repo-vedam",
        number: 303,
        title: "merged PR after verified",
        html_url:
          "https://github.com/Krishiv-Mahajan/vedam_cohert_dashboard/pull/303",
        state: "merged",
        merged_at: "2026-12-26T22:28:45Z",
      },
    },
    [
      {
        repositoryId: "repo-vedam",
        category: "verified",
        effectivePeriod: '["2026-12-24 14:12:11+00",)',
      },
    ],
  );
  assert(
    verifiedMerged.expectedAward === "eligible",
    "Test 7d: PR merged while verified maps to eligible expected award",
  );

  const unknownEligibility = mapClaimRow(baseRow);
  assert(
    unknownEligibility.expectedAward === null,
    "Test 7e: omitted classification windows leave expectedAward null",
  );

  assert(
    !isAwardEligibleClaim({ status: "tracking", expectedAward: "zero" }) &&
      !isAwardEligibleClaim({ status: "submitted", expectedAward: "zero" }) &&
      isAwardEligibleClaim({ status: "approved", expectedAward: "zero" }) &&
      isAwardEligibleClaim({ status: "tracking", expectedAward: "eligible" }) &&
      isAwardEligibleClaim({ status: "tracking", expectedAward: null }),
    "Test 7f: isAwardEligibleClaim excludes unapproved zero-award claims",
  );

  const counts = summarizeClaimCounts([
    { status: "tracking", expectedAward: "zero" },
    { status: "submitted", expectedAward: "zero" },
    { status: "tracking", expectedAward: "eligible" },
    { status: "in_review", expectedAward: null },
    { status: "approved", expectedAward: "eligible" },
    { status: "declined", expectedAward: "eligible" },
    { status: "withdrawn", expectedAward: "eligible" },
  ]);
  assert(
    counts.total === 5 && counts.approved === 1 && counts.active === 2,
    "Test 7g: summarizeClaimCounts excludes zero-award claims from total and active",
  );

  const empty = summarizeClaimCounts([]);
  assert(
    empty.total === 0 && empty.approved === 0 && empty.active === 0,
    "Test 7h: summarizeClaimCounts returns zeroes for empty input",
  );
}

function testSubmissionNotes() {
  const withSummary = parseClaimIssueContext(
    "Issue: https://github.com/Krishiv-Mahajan/vedam_cohert_dashboard/issues/300\n\nAdd track filter option",
  );
  assert(
    withSummary.linkedIssueUrl ===
      "https://github.com/Krishiv-Mahajan/vedam_cohert_dashboard/issues/300" &&
      withSummary.summary === "Add track filter option",
    "Test 8a: parseClaimIssueContext splits https issue URL and summary",
  );

  const urlOnly = parseClaimIssueContext(
    "Issue: https://example.com/issues/12",
  );
  assert(
    urlOnly.linkedIssueUrl === "https://example.com/issues/12" &&
      urlOnly.summary === null,
    "Test 8b: parseClaimIssueContext handles URL-only issue context",
  );

  const unsafe = parseClaimIssueContext(
    "Issue: javascript:alert(1)\n\nDetails stay readable",
  );
  assert(
    unsafe.linkedIssueUrl === null &&
      unsafe.summary === "Issue: javascript:alert(1)\n\nDetails stay readable",
    "Test 8c: unsafe issue link is kept as plain text, not returned as a URL",
  );

  const plainText = parseClaimIssueContext("  Fixed pagination bug  ");
  assert(
    plainText.linkedIssueUrl === null &&
      plainText.summary === "Fixed pagination bug",
    "Test 8d: plain text without Issue prefix stays in summary",
  );

  const empty = parseClaimIssueContext("   ");
  assert(
    empty.linkedIssueUrl === null && empty.summary === null,
    "Test 8e: blank issue context returns nulls",
  );

  const mappedWithNotes = mapClaimRow({
    id: "claim-notes",
    status: "submitted",
    submitted_at: "2026-12-26T23:12:26Z",
    created_at: "2026-12-26T23:12:26Z",
    safe_explanation: null,
    issue_context:
      "Issue: https://github.com/org/repo/issues/1\n\nBrief summary",
    test_notes: "  Verified locally  ",
    attribution_notes: "   ",
    pull_request_id: "pr-1",
    curated_issues: null,
    pull_requests: null,
    claim_status_events: null,
  });
  assert(
    mappedWithNotes.submittedIssueUrl ===
      "https://github.com/org/repo/issues/1" &&
      mappedWithNotes.issueContextSummary === "Brief summary" &&
      mappedWithNotes.testNotes === "Verified locally" &&
      mappedWithNotes.attributionNotes === null,
    "Test 8f: mapClaimRow maps and trims submitted notes",
  );

  const mappedWithoutNotes = mapClaimRow({
    id: "claim-no-notes",
    status: "tracking",
    submitted_at: null,
    created_at: "2026-12-26T22:16:11Z",
    safe_explanation: null,
    pull_request_id: "pr-2",
    curated_issues: null,
    pull_requests: null,
    claim_status_events: null,
  });
  assert(
    mappedWithoutNotes.submittedIssueUrl === null &&
      mappedWithoutNotes.issueContextSummary === null &&
      mappedWithoutNotes.testNotes === null &&
      mappedWithoutNotes.attributionNotes === null,
    "Test 8g: omitted submission notes default to null",
  );
}

function testLinkedIssueUrlValidation() {
  const validUuid = "10000000-0000-4000-8000-000000000001";

  const invalidUrls = [
    "",
    "not-a-url",
    "https://example.com/org/repo/issues/1",
    "https://gitlab.com/org/repo/issues/1",
    "https://github.com.evil.test/org/repo/issues/1",
    "http://github.com/org/repo/issues/1",
    "javascript:alert(1)",
    "https://user:pass@github.com/org/repo/issues/1",
    "https://github.com/org/repo",
    "https://github.com/org/repo/issues/0",
    "https://github.com/org/repo/pull/12/files",
  ];

  assert(
    invalidUrls.every(
      (candidate) => parseLinkedGitHubIssueUrl(candidate) === null,
    ),
    "Test 9a: non-GitHub URLs, non-URLs, http, javascript, credentials, and invalid paths are rejected",
  );

  const nonGithubAction = parseFileContributionClaimInput({
    pullRequestId: validUuid,
    issueUrl: "https://example.com/org/repo/issues/1",
    issueContext: "Summary text",
  });
  assert(
    !nonGithubAction.ok && nonGithubAction.message === LINKED_ISSUE_URL_ERROR,
    "Test 9b: parseFileContributionClaimInput refuses non-GitHub URLs",
  );

  const nonUrlAction = parseFileContributionClaimInput({
    pullRequestId: validUuid,
    issueUrl: "not-a-url",
    issueContext: "Summary text",
  });
  assert(
    !nonUrlAction.ok && nonUrlAction.message === LINKED_ISSUE_URL_ERROR,
    "Test 9c: parseFileContributionClaimInput refuses non-URLs",
  );

  const gluedInvalidAction = parseFileContributionClaimInput({
    pullRequestId: validUuid,
    issueContext: "Issue: https://example.com/org/repo/issues/1\n\nSummary",
  });
  assert(
    !gluedInvalidAction.ok &&
      gluedInvalidAction.message === LINKED_ISSUE_URL_ERROR,
    "Test 9d: glued legacy issueContext with non-GitHub URL is refused server-side",
  );

  const validIssue = parseFileContributionClaimInput({
    pullRequestId: validUuid,
    issueUrl: "https://github.com/org/repo/issues/12",
    issueContext: "Fixes the broken export",
  });
  const roundTripped = validIssue.ok
    ? parseClaimIssueContext(validIssue.data.issueContext)
    : null;
  assert(
    validIssue.ok &&
      validIssue.data.issueContext ===
        "Issue: https://github.com/org/repo/issues/12\n\nFixes the broken export" &&
      roundTripped?.linkedIssueUrl ===
        "https://github.com/org/repo/issues/12" &&
      roundTripped?.summary === "Fixes the broken export",
    "Test 9e: valid GitHub issue URL preserves storage format and round-trips through parseClaimIssueContext",
  );

  assert(
    parseLinkedGitHubIssueUrl(
      "https://www.github.com/org/repo/pull/42#discussion_r1",
    ) === "https://www.github.com/org/repo/pull/42#discussion_r1",
    "Test 9f: valid GitHub pull request URL with fragment is accepted",
  );
}

function testSubmissionLineAndDates() {
  assert(
    formatClaimSubmissionLine(null) === "Not submitted yet",
    "Test 10a: an unsubmitted claim omits the Submitted prefix",
  );
  assert(
    formatClaimSubmissionLine("2026-12-20T20:00:00Z") ===
      "Submitted 21 Dec 2026",
    "Test 10b: submitted date formats in Asia/Kolkata across UTC midnight",
  );
  assert(
    formatContributionDate("2026-12-20T18:29:59Z") === "20 Dec 2026" &&
      formatContributionDate("2026-12-20T18:30:00Z") === "21 Dec 2026",
    "Test 10c: formatContributionDate flips at 18:30 UTC (00:00 IST)",
  );
  assert(
    isAlreadyRecordedResponse({ kind: "cached" }) &&
      isAlreadyRecordedResponse({ alreadyRecorded: true }) &&
      !isAlreadyRecordedResponse({ kind: "recorded" }) &&
      !isAlreadyRecordedResponse({}),
    "Test 10d: isAlreadyRecordedResponse detects cached and alreadyRecorded responses",
  );
  assert(
    formatContributionDate("2026-12-20T19:00:00Z") === "21 Dec 2026",
    "Test 10e: appeal decision and filing deadline dates format in Asia/Kolkata across UTC midnight",
  );
  const appealCardSource = fs.readFileSync(
    path.join(__dirname, "../components/appeal-decision-card.tsx"),
    "utf8",
  );
  assert(
    appealCardSource.includes("formatContributionDate") &&
      !appealCardSource.includes(".toLocaleDateString("),
    "Test 10f: AppealDecisionCard routes all dates through formatContributionDate instead of toLocaleDateString",
  );
}

function main() {
  testStatusLabels();
  testOpenAndClosed();
  testTimeline();
  testPullRequestDisplay();
  testRowMapping();
  testLinkSafety();
  testAwardEligibilityAndCounts();
  testSubmissionNotes();
  testLinkedIssueUrlValidation();
  testSubmissionLineAndDates();

  console.log(
    `\n=== F12 MY CONTRIBUTIONS UNIT TEST SUMMARY: ${passed} passed, ${failed} failed ===`,
  );
  if (failed > 0) {
    process.exit(1);
  }
}

main();
