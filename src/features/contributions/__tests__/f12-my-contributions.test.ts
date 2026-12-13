import {
  CLAIM_STATUS_LABELS,
  CLAIM_STATUS_TONES,
  buildTimeline,
  describeClaimStatus,
  describePullRequestState,
  getClaimStatusTone,
  isClaimOpen,
  resolvePullRequestDisplay,
  sortTimeline,
  type ContributionClaimStatus,
} from "../types/claims";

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

function main() {
  testStatusLabels();
  testOpenAndClosed();
  testTimeline();
  testPullRequestDisplay();

  console.log(
    `\n=== F12 MY CONTRIBUTIONS UNIT TEST SUMMARY: ${passed} passed, ${failed} failed ===`,
  );
  if (failed > 0) {
    process.exit(1);
  }
}

main();
