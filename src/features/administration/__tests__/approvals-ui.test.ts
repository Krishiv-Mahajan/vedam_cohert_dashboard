import { stockExceptionSummary } from "../utils/stock-exception-summary";
import type { ApprovalStatus } from "../types/approvals";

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

console.log("=== STARTING F38 APPROVALS UI & DECISION DESK TEST SUITE ===");

// ============================================================================
// 1. Label and Status Badge Formatting Helpers
// ============================================================================

function getKindLabel(kind: string): string {
  return kind.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

assert(getKindLabel("budget") === "Budget", "budget formatted as 'Budget'");
assert(
  getKindLabel("stock_exception") === "Stock Exception",
  "stock_exception formatted as 'Stock Exception'",
);
assert(
  getKindLabel("policy_exception") === "Policy Exception",
  "policy_exception formatted as 'Policy Exception'",
);
assert(
  getKindLabel("emergency_exception") === "Emergency Exception",
  "emergency_exception formatted as 'Emergency Exception'",
);
assert(
  getKindLabel("commitment") === "Commitment",
  "commitment formatted as 'Commitment'",
);

// ============================================================================
// 2. Decision Desk Mode Invariant Tests
// ============================================================================

type DecisionDeskMode =
  | "recusal_banner"
  | "revision_allowed"
  | "awaiting_revision"
  | "decision_form"
  | "resolved_notice"
  | "read_only_unauthorized";

function resolveDecisionDeskMode(request: {
  status: ApprovalStatus;
  isRequester: boolean;
  canDecide: boolean;
}): DecisionDeskMode {
  if (request.isRequester && request.status === "submitted") {
    return "recusal_banner";
  }
  if (request.isRequester && request.status === "changes_requested") {
    return "revision_allowed";
  }
  if (!request.isRequester && request.status === "changes_requested") {
    return "awaiting_revision";
  }
  if (request.canDecide && request.status === "submitted") {
    return "decision_form";
  }
  if (!["submitted", "changes_requested"].includes(request.status)) {
    return "resolved_notice";
  }
  return "read_only_unauthorized";
}

// Case 1: Requester looking at their own submitted request
assert(
  resolveDecisionDeskMode({
    status: "submitted",
    isRequester: true,
    canDecide: false,
  }) === "recusal_banner",
  "Requester viewing submitted request activates recusal banner (Separation of Duties)",
);

// Case 2: Requester viewing request where changes were requested
assert(
  resolveDecisionDeskMode({
    status: "changes_requested",
    isRequester: true,
    canDecide: false,
  }) === "revision_allowed",
  "Requester viewing changes_requested activates revision dialog triggers",
);

// Case 3: Reviewer/non-requester viewing request where changes were requested
assert(
  resolveDecisionDeskMode({
    status: "changes_requested",
    isRequester: false,
    canDecide: false,
  }) === "awaiting_revision",
  "Non-requester viewing changes_requested activates awaiting revision notice",
);

// Case 4: Authorized approver viewing submitted request
assert(
  resolveDecisionDeskMode({
    status: "submitted",
    isRequester: false,
    canDecide: true,
  }) === "decision_form",
  "Authorized approver viewing submitted request activates decision controls",
);

// Case 5: Resolved requests (approved, declined, withdrawn)
assert(
  resolveDecisionDeskMode({
    status: "approved",
    isRequester: false,
    canDecide: false,
  }) === "resolved_notice",
  "Approved request activates immutable resolved notice",
);

assert(
  resolveDecisionDeskMode({
    status: "declined",
    isRequester: true,
    canDecide: false,
  }) === "resolved_notice",
  "Declined request activates immutable resolved notice even for requester",
);

assert(
  resolveDecisionDeskMode({
    status: "withdrawn",
    isRequester: false,
    canDecide: false,
  }) === "resolved_notice",
  "Withdrawn request activates immutable resolved notice",
);

// Case 6: Unauthorized staff member viewing submitted request
assert(
  resolveDecisionDeskMode({
    status: "submitted",
    isRequester: false,
    canDecide: false,
  }) === "read_only_unauthorized",
  "Unauthorized viewer sees read-only role notice",
);

// ============================================================================
// 3. Financial Card Parameter Extraction & Formatting
// ============================================================================

function formatFinancialOverview(payload: Record<string, unknown>): {
  displayAmount: string;
  category: string;
  vendor: string;
} {
  const currency = String(payload.currency || "INR");
  let displayAmount = "Not specified";
  if (payload.amount != null) {
    displayAmount = `${currency} ${Number(payload.amount).toLocaleString(undefined, { minimumFractionDigits: 2 })}`;
  } else if (payload.extra_amount != null) {
    displayAmount = `${currency} ${Number(payload.extra_amount).toLocaleString(undefined, { minimumFractionDigits: 2 })} (Overrun)`;
  }

  return {
    displayAmount,
    category: String(payload.category || "General"),
    vendor: String(payload.vendor || payload.supplier || "Not assigned"),
  };
}

const budgetSummary = formatFinancialOverview({
  amount: 450.5,
  currency: "INR",
  category: "refreshments",
  vendor: "Campus Bakery",
});
assert(
  budgetSummary.displayAmount === "INR 450.50",
  "Formats standard proposed amount correctly",
);
assert(budgetSummary.category === "refreshments", "Extracts category");
assert(budgetSummary.vendor === "Campus Bakery", "Extracts vendor");

const commitmentSummary = formatFinancialOverview({
  extra_amount: 50.0,
  currency: "INR",
});
assert(
  commitmentSummary.displayAmount === "INR 50.00 (Overrun)",
  "Formats overrun amount correctly",
);
assert(
  commitmentSummary.vendor === "Not assigned",
  "Default vendor fallback applied",
);

// ============================================================================
// 4. Stock Exception Parameter Extraction
// ============================================================================

const stockSummary = stockExceptionSummary({
  variant_sku: "VEDAM-HOODIE-L",
  quantity: 4,
  type: "damaged_write_off",
});
assert(
  stockSummary.variant === "VEDAM-HOODIE-L",
  "Supports the legacy variant SKU",
);
assert(stockSummary.quantity === "4 units", "Formats quantity in units");
assert(
  stockSummary.adjustmentType === "damaged write off",
  "Formats legacy adjustment type",
);

const correction = {
  variant_id: "held-variant",
  adjustment_type: "count_correction",
  quantity: -1,
};
const corrected = stockExceptionSummary(correction, "F19-RETRY");
assert(
  corrected.variant === "F19-RETRY",
  "Shows the verified linked variant SKU",
);
assert(
  corrected.adjustmentType === "count correction" &&
    corrected.quantity === "-1 units",
  "Shows the reviewed count correction and signed quantity",
);
const release = stockExceptionSummary({
  ...correction,
  adjustment_type: "release_quarantine",
  type: "write_off",
  sku: "UNTRUSTED",
});
assert(
  release.variantLabel === "Item Variant ID" &&
    release.variant === "held-variant",
  "Shows the reviewed variant ID when SKU is unavailable",
);
assert(
  release.adjustmentType === "release quarantine",
  "Canonical quarantine release takes precedence over legacy alias",
);
assert(
  stockExceptionSummary({}).adjustmentType === "Not recorded",
  "Missing type never defaults to a write-off",
);

// ============================================================================
// 5. Withdrawal Eligibility Invariants
// ============================================================================

function canShowWithdrawalButton(request: {
  status: ApprovalStatus;
  canWithdraw: boolean;
}): boolean {
  return (
    request.canWithdraw &&
    ["submitted", "changes_requested"].includes(request.status)
  );
}

assert(
  canShowWithdrawalButton({ status: "submitted", canWithdraw: true }),
  "Withdraw button shown when canWithdraw=true and status=submitted",
);
assert(
  canShowWithdrawalButton({ status: "changes_requested", canWithdraw: true }),
  "Withdraw button shown when canWithdraw=true and status=changes_requested",
);
assert(
  !canShowWithdrawalButton({ status: "approved", canWithdraw: true }),
  "Withdraw button hidden when status=approved even if flag was true",
);
assert(
  !canShowWithdrawalButton({ status: "declined", canWithdraw: true }),
  "Withdraw button hidden when status=declined",
);
assert(
  !canShowWithdrawalButton({ status: "submitted", canWithdraw: false }),
  "Withdraw button hidden when canWithdraw=false",
);

console.log(`\n=== TEST RESULTS: ${passed} PASSED, ${failed} FAILED ===`);
if (failed > 0) process.exit(1);
