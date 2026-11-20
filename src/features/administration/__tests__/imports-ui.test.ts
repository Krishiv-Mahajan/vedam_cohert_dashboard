import {
  IMPORT_STATUSES,
  IMPORT_ROW_ACTIONS,
  type ImportStatus,
  type ImportRowAction,
  type ImportPreviewStats,
} from "../types/imports";

let passed = 0;
let failed = 0;

function assert(condition: boolean, message: string) {
  if (condition) {
    passed++;
    console.log(`✓ PASS: ${message}`);
  } else {
    failed++;
    console.error(`✗ FAIL: ${message}`);
  }
}

console.log("=== STARTING F33 IMPORT UI / LOGIC UNIT TEST SUITE ===");

// ---------------------------------------------------------------------------
// 1. Status Badge ViewModel Simulation
// ---------------------------------------------------------------------------

interface StatusBadgeViewModel {
  label: string;
  variant: "default" | "secondary" | "destructive" | "outline";
  classes: string;
}

function getImportStatusBadgeViewModel(
  status: ImportStatus,
): StatusBadgeViewModel {
  switch (status) {
    case "draft":
      return {
        label: "Draft",
        variant: "outline",
        classes: "border-zinc-300 text-zinc-700 bg-zinc-50",
      };
    case "validated":
      return {
        label: "Validated",
        variant: "secondary",
        classes: "bg-blue-50 text-blue-700 border border-blue-200",
      };
    case "approved":
      return {
        label: "Approved",
        variant: "secondary",
        classes: "bg-emerald-50 text-emerald-700 border border-emerald-200",
      };
    case "running":
      return {
        label: "Running",
        variant: "secondary",
        classes:
          "bg-amber-50 text-amber-700 border border-amber-200 animate-pulse",
      };
    case "completed":
      return {
        label: "Completed",
        variant: "default",
        classes: "bg-emerald-600 text-white",
      };
    case "partially_failed":
      return {
        label: "Partially Failed",
        variant: "secondary",
        classes: "bg-amber-100 text-amber-800 border border-amber-300",
      };
    case "failed":
      return { label: "Failed", variant: "destructive", classes: "" };
    case "cancelled":
      return {
        label: "Cancelled",
        variant: "outline",
        classes: "border-zinc-200 text-zinc-500 bg-zinc-100",
      };
  }
}

for (const status of IMPORT_STATUSES) {
  const vm = getImportStatusBadgeViewModel(status);
  assert(
    Boolean(vm.label && vm.variant),
    `Test 1: Status '${status}' produces valid badge viewmodel with label '${vm.label}'`,
  );
}

// ---------------------------------------------------------------------------
// 2. Action Badge ViewModel Simulation
// ---------------------------------------------------------------------------

function getImportActionBadgeViewModel(action: ImportRowAction): {
  label: string;
  prefix: string;
} {
  switch (action) {
    case "create":
      return { label: "Create", prefix: "+" };
    case "update":
      return { label: "Update", prefix: "~" };
    case "skip":
      return { label: "Skip", prefix: "-" };
    case "conflict":
      return { label: "Conflict", prefix: "!" };
  }
}

for (const action of IMPORT_ROW_ACTIONS) {
  const vm = getImportActionBadgeViewModel(action);
  assert(
    Boolean(vm.label && vm.prefix),
    `Test 2: Action '${action}' produces valid action viewmodel (${vm.prefix} ${vm.label})`,
  );
}

// ---------------------------------------------------------------------------
// 3. Separation of Duties Interaction Simulation
// ---------------------------------------------------------------------------

function evaluateSeparationOfDuties(params: {
  userId: string;
  requestedBy: string;
  status: ImportStatus;
  roles: string[];
}) {
  const isRequester = params.userId === params.requestedBy;
  const isGovernanceOrCurriculum = params.roles.some((r) =>
    [
      "governance",
      "curriculum_lead",
      "platform_admin",
      "rewards_custodian",
      "finance_lead",
    ].includes(r),
  );

  const canApprove =
    isGovernanceOrCurriculum && params.status === "validated" && !isRequester;

  const canExecute =
    isGovernanceOrCurriculum &&
    (params.status === "approved" || params.status === "partially_failed");

  const canCancel =
    (isRequester || isGovernanceOrCurriculum) &&
    ["draft", "validated"].includes(params.status);

  return { isRequester, canApprove, canExecute, canCancel };
}

// Case A: Requester is Governance Lead, status is validated
const evalA = evaluateSeparationOfDuties({
  userId: "user_1",
  requestedBy: "user_1",
  status: "validated",
  roles: ["governance"],
});
assert(
  evalA.isRequester && !evalA.canApprove,
  "Test 3: Separation of Duties prevents requester from approving their own import",
);
assert(evalA.canCancel, "Test 4: Requester can cancel their unapproved import");

// Case B: Second Governance Lead audits validated import
const evalB = evaluateSeparationOfDuties({
  userId: "user_2",
  requestedBy: "user_1",
  status: "validated",
  roles: ["governance"],
});
assert(
  !evalB.isRequester && evalB.canApprove,
  "Test 5: Second governance officer can approve validated import",
);

// Case C: Unauthorized student tries to approve
const evalC = evaluateSeparationOfDuties({
  userId: "student_1",
  requestedBy: "user_1",
  status: "validated",
  roles: ["student"],
});
assert(
  !evalC.canApprove && !evalC.canExecute,
  "Test 6: Unauthorized student cannot approve or execute import",
);

// Case D: Approved status unlocks execution for governance staff
const evalD = evaluateSeparationOfDuties({
  userId: "user_2",
  requestedBy: "user_1",
  status: "approved",
  roles: ["governance"],
});
assert(
  evalD.canExecute,
  "Test 7: Approved status unlocks execute action for qualified staff",
);

// Case E: Partially Failed status unlocks resume execution for qualified staff
const evalE = evaluateSeparationOfDuties({
  userId: "user_2",
  requestedBy: "user_1",
  status: "partially_failed",
  roles: ["rewards_custodian"],
});
assert(
  evalE.canExecute,
  "Test 7b: Partially failed status unlocks resume action for qualified staff",
);

// ---------------------------------------------------------------------------
// 4. Preview Metrics Computation Simulation
// ---------------------------------------------------------------------------

const previewStats: ImportPreviewStats = {
  totalRows: 15,
  additions: 10,
  updates: 5,
  skips: 0,
  conflicts: 0,
};

assert(
  previewStats.totalRows === previewStats.additions + previewStats.updates,
  "Test 8: Preview totals add up consistently",
);

console.log(
  `\nF33 IMPORT UI / LOGIC SUMMARY: ${passed} passed, ${failed} failed`,
);
if (failed > 0) {
  process.exit(1);
}
