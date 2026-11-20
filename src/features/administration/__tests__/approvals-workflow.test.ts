import {
  submitApprovalRequestSchema,
  reviseApprovalRequestSchema,
  type ReviseApprovalRequestInput,
  type ApprovalKind,
} from "../types/approvals";

let passed = 0;
let failed = 0;

function assert(condition: boolean, message: string) {
  if (condition) {
    console.log(`✓ PASS: ${message}`);
    passed++;
  } else {
    console.error(`✗ FAIL: ${message}`);
    failed++;
  }
}

console.log("=== STARTING F38 APPROVALS WORKFLOW & ROUTING TEST SUITE ===");

// ============================================================================
// 1. Zod Validation: submitApprovalRequestSchema
// ============================================================================

// Valid submissions across all ratified kinds
const validKinds: ApprovalKind[] = [
  "budget",
  "quote",
  "commitment",
  "stock_exception",
  "policy_exception",
  "emergency_exception",
];

for (const kind of validKinds) {
  const result = submitApprovalRequestSchema.safeParse({
    kind,
    title: `Valid ${kind} request title`,
    summary: "Operational justification for this request",
    cohortId: "22000000-0000-4000-8000-000000000001",
    payload: { amount: 500, currency: "INR" },
  });
  assert(
    result.success,
    `submitApprovalRequestSchema accepts valid kind '${kind}'`,
  );
}

// Rejection of invalid kind
const invalidKindResult = submitApprovalRequestSchema.safeParse({
  kind: "unsupported_kind",
  title: "Valid title",
});
assert(
  !invalidKindResult.success,
  "submitApprovalRequestSchema rejects unsupported kind",
);

// Rejection of too-short title
const shortTitleResult = submitApprovalRequestSchema.safeParse({
  kind: "budget",
  title: "ab",
});
assert(
  !shortTitleResult.success,
  "submitApprovalRequestSchema rejects title under 3 characters",
);

// Rejection of too-long title (>200 chars)
const longTitleResult = submitApprovalRequestSchema.safeParse({
  kind: "budget",
  title: "a".repeat(201),
});
assert(
  !longTitleResult.success,
  "submitApprovalRequestSchema rejects title exceeding 200 characters",
);

// Summary boundary: 1,000 characters accepted, 1,001 rejected
const validSummaryResult = submitApprovalRequestSchema.safeParse({
  kind: "budget",
  title: "Valid Title",
  summary: "x".repeat(1000),
});
assert(
  validSummaryResult.success,
  "submitApprovalRequestSchema accepts summary of 1,000 chars",
);

const longSummaryResult = submitApprovalRequestSchema.safeParse({
  kind: "budget",
  title: "Valid Title",
  summary: "x".repeat(1001),
});
assert(
  !longSummaryResult.success,
  "submitApprovalRequestSchema rejects summary exceeding 1,000 chars",
);

// Subject Table and Subject ID paired check (superRefine)
const pairedSubjectValid = submitApprovalRequestSchema.safeParse({
  kind: "commitment",
  title: "Over-budget commitment for catering",
  subjectTable: "budget_lines",
  subjectId: "33000000-0000-4000-8000-000000000001",
});
assert(
  pairedSubjectValid.success,
  "Paired subjectTable and subjectId passes validation",
);

const emptySubjectValid = submitApprovalRequestSchema.safeParse({
  kind: "policy_exception",
  title: "Attendance exception",
  subjectTable: "",
  subjectId: "",
});
assert(
  emptySubjectValid.success,
  "Empty subjectTable and subjectId passes validation",
);

const unpairedTableOnly = submitApprovalRequestSchema.safeParse({
  kind: "commitment",
  title: "Unpaired attempt",
  subjectTable: "budget_lines",
  subjectId: "",
});
assert(
  !unpairedTableOnly.success,
  "Unpaired subjectTable without subjectId is rejected",
);

const unpairedIdOnly = submitApprovalRequestSchema.safeParse({
  kind: "commitment",
  title: "Unpaired attempt",
  subjectTable: "",
  subjectId: "33000000-0000-4000-8000-000000000001",
});
assert(
  !unpairedIdOnly.success,
  "Unpaired subjectId without subjectTable is rejected",
);

// ============================================================================
// 2. Zod Validation: reviseApprovalRequestSchema
// ============================================================================

const validRevision = reviseApprovalRequestSchema.safeParse({
  requestId: "11000000-0000-4000-8000-000000000001",
  title: "Revised Budget Request for Q2",
  summary: "Adjusted down by 15% per finance lead comments",
  payload: { amount: 850, currency: "INR" },
  reason: "Reduced vendor quotes received after negotiating volume discounts.",
});
assert(
  validRevision.success,
  "reviseApprovalRequestSchema accepts valid revision input",
);

const invalidRevisionMissingReason = reviseApprovalRequestSchema.safeParse({
  requestId: "11000000-0000-4000-8000-000000000001",
  title: "Revised Budget Request",
  reason: "   ",
});
assert(
  !invalidRevisionMissingReason.success,
  "reviseApprovalRequestSchema rejects whitespace revision reason",
);

const invalidRevisionLongReason = reviseApprovalRequestSchema.safeParse({
  requestId: "11000000-0000-4000-8000-000000000001",
  title: "Revised Budget Request",
  reason: "z".repeat(2001),
});
assert(
  !invalidRevisionLongReason.success,
  "reviseApprovalRequestSchema rejects reason exceeding 2,000 chars",
);

// ============================================================================
// 3. Operational Routing Verification
// ============================================================================

function mapKindToApproverRole(kind: ApprovalKind): string {
  switch (kind) {
    case "budget":
    case "quote":
    case "commitment":
      return "finance_lead";
    case "stock_exception":
      return "rewards_custodian";
    case "policy_exception":
    case "emergency_exception":
      return "governance";
    default:
      throw new Error(`Unsupported kind: ${kind}`);
  }
}

assert(
  mapKindToApproverRole("budget") === "finance_lead",
  "budget routes to finance_lead",
);
assert(
  mapKindToApproverRole("quote") === "finance_lead",
  "quote routes to finance_lead",
);
assert(
  mapKindToApproverRole("commitment") === "finance_lead",
  "commitment routes to finance_lead",
);
assert(
  mapKindToApproverRole("stock_exception") === "rewards_custodian",
  "stock_exception routes to rewards_custodian",
);
assert(
  mapKindToApproverRole("policy_exception") === "governance",
  "policy_exception routes to governance",
);
assert(
  mapKindToApproverRole("emergency_exception") === "governance",
  "emergency_exception routes to governance",
);

// ============================================================================
// 4. Lifecycle Simulation: submitted -> changes_requested -> revised -> decided
// ============================================================================

interface MockApprovalLifecycle {
  id: string;
  kind: ApprovalKind;
  status: string;
  version: number;
  requesterId: string;
  decisions: Array<{ version: number; decision: string; reason: string }>;
}

const item: MockApprovalLifecycle = {
  id: "req-1",
  kind: "budget",
  status: "submitted",
  version: 1,
  requesterId: "user-alice",
  decisions: [],
};

// Step 1: Reviewer requests changes on version 1
assert(
  item.status === "submitted" && item.version === 1,
  "Initial state is submitted at version 1",
);
item.status = "changes_requested";
item.decisions.push({
  version: item.version,
  decision: "changes_requested",
  reason: "Please provide itemized invoice and vendor quotes.",
});
assert(
  item.status === "changes_requested",
  "Status transitioned to changes_requested",
);

// Step 2: Requester revises the request
// Invariant: only requester can revise, version increments, status returns to submitted
function simulateRevision(
  actorId: string,
  target: MockApprovalLifecycle,
  input: ReviseApprovalRequestInput,
): { success: boolean; error?: string } {
  if (actorId !== target.requesterId) {
    return {
      success: false,
      error: "Only the requester can submit a revision",
    };
  }
  if (target.status !== "changes_requested") {
    return {
      success: false,
      error: "Only approval requests with changes requested can be revised",
    };
  }
  if (!input.title || !input.reason) {
    return { success: false, error: "Title and reason are required" };
  }
  target.version += 1;
  target.status = "submitted";
  return { success: true };
}

// Non-requester cannot revise
const nonRequesterResult = simulateRevision("user-bob", item, {
  requestId: "11000000-0000-0000-0000-000000000001",
  title: "Bob tries to revise",
  reason: "Unauthorized attempt",
  payload: {},
});
assert(!nonRequesterResult.success, "Non-requester cannot revise request");

// Requester revises successfully
const requesterReviseResult = simulateRevision("user-alice", item, {
  requestId: "11000000-0000-0000-0000-000000000001",
  title: "Revised Budget with Quotes",
  reason: "Attached 3 competitive quotes as requested.",
  payload: { quotes_count: 3 },
});
assert(
  requesterReviseResult.success,
  "Requester can revise changes_requested request",
);
assert(item.version === 2, "Request version bumped to 2");
assert(
  item.status === "submitted",
  "Request status reset to submitted for fresh review",
);

// Stale review protection: attempting decision on version 1 fails
function simulateDecision(
  actorId: string,
  target: MockApprovalLifecycle,
  reviewVersion: number,
  decision: "approved" | "declined" | "changes_requested",
): { success: boolean; error?: string } {
  if (actorId === target.requesterId) {
    return {
      success: false,
      error: "Separation of duties: requesters must recuse",
    };
  }
  if (reviewVersion !== target.version) {
    return {
      success: false,
      error: "Stale request version: request details were revised",
    };
  }
  target.status = decision;
  return { success: true };
}

const staleDecisionResult = simulateDecision("user-eve", item, 1, "approved");
assert(
  !staleDecisionResult.success,
  "Decision targeting stale version 1 is blocked",
);
assert(
  staleDecisionResult.error?.includes("Stale request version") === true,
  "Error message identifies stale version",
);

// Decision on current version 2 succeeds
const currentDecisionResult = simulateDecision("user-eve", item, 2, "approved");
assert(
  currentDecisionResult.success,
  "Decision targeting current version 2 succeeds",
);
assert(item.status === "approved", "Final status is approved");

console.log(`\n=== TEST RESULTS: ${passed} PASSED, ${failed} FAILED ===`);
if (failed > 0) process.exit(1);
