import assert from "node:assert";
import {
  isAuthorizedForApprovals,
  canDecideApprovalRequest,
} from "../utils/approvals-authorization";
import type { UserAuthorizationResult } from "@/features/identity/queries/get-user-authorization";
import { PERMITTED_STAFF_ROLES } from "@/features/identity/queries/get-user-authorization";
import type { Database } from "@/types/database";

type AppRole = Database["public"]["Enums"]["app_role"];

console.log(
  "=== STARTING OPERATIONAL APPROVALS AUTHORIZATION & SECURITY TEST SUITE ===",
);

let passed = 0;
let failed = 0;

function test(name: string, fn: () => void) {
  try {
    fn();
    console.log(`✓ PASS: ${name}`);
    passed++;
  } catch (err) {
    console.error(`✗ FAIL: ${name}`);
    console.error(err);
    failed++;
  }
}

// ---------------------------------------------------------------------------
// 1. isAuthorizedForApprovals Guard Tests
// ---------------------------------------------------------------------------

test("1.1: Unauthenticated or unauthorized user is denied access to approvals", () => {
  const auth: UserAuthorizationResult = {
    isAuthorized: false,
    isStudent: false,
    isStaff: false,
    cohortMemberships: [],
    activeRoles: [],
  };

  assert.strictEqual(isAuthorizedForApprovals(auth), false);
});

test("1.2: Enrolled student without staff roles is strictly denied access to approvals", () => {
  const studentAuth: UserAuthorizationResult = {
    isAuthorized: true,
    isStudent: true,
    isStaff: false,
    cohortMemberships: [
      {
        id: "mem-1",
        cohort_id: "cohort-alpha",
        status: "active",
        academic_year: 2026,
      },
    ],
    activeRoles: [],
  };

  assert.strictEqual(isAuthorizedForApprovals(studentAuth), false);
});

test("1.3: Paused or graduated student without staff roles is denied access to approvals", () => {
  const graduatedAuth: UserAuthorizationResult = {
    isAuthorized: true,
    isStudent: true,
    isStaff: false,
    cohortMemberships: [
      {
        id: "mem-2",
        cohort_id: "cohort-alpha",
        status: "graduated",
        academic_year: 2025,
      },
    ],
    activeRoles: [],
  };

  assert.strictEqual(isAuthorizedForApprovals(graduatedAuth), false);
});

test("1.4: Machine or non-human service role (e.g. integration_worker) is denied", () => {
  const workerAuth: UserAuthorizationResult = {
    isAuthorized: true,
    isStudent: false,
    isStaff: false,
    cohortMemberships: [],
    activeRoles: [
      {
        id: "rg-worker",
        role: "integration_worker" as unknown as AppRole,
        scope_type: "global",
        scope_id: null,
      },
    ],
  };

  assert.strictEqual(isAuthorizedForApprovals(workerAuth), false);
});

test("1.5: Platform admin and governance have full approvals access", () => {
  const adminAuth: UserAuthorizationResult = {
    isAuthorized: true,
    isStudent: false,
    isStaff: true,
    cohortMemberships: [],
    activeRoles: [
      {
        id: "rg-admin",
        role: "platform_admin",
        scope_type: "global",
        scope_id: null,
      },
      {
        id: "rg-gov",
        role: "governance",
        scope_type: "global",
        scope_id: null,
      },
    ],
  };

  assert.strictEqual(isAuthorizedForApprovals(adminAuth), true);
});

test("1.6: All permitted human staff roles are granted approvals desk access", () => {
  for (const role of PERMITTED_STAFF_ROLES) {
    const staffAuth: UserAuthorizationResult = {
      isAuthorized: true,
      isStudent: false,
      isStaff: true,
      cohortMemberships: [],
      activeRoles: [
        {
          id: `rg-${role}`,
          role,
          scope_type: "global",
          scope_id: null,
        },
      ],
    };

    assert.strictEqual(
      isAuthorizedForApprovals(staffAuth),
      true,
      `Role ${role} should be permitted to access approvals`,
    );
  }
});

test("1.7: Dual-persona user (enrolled student who is also a mentor/scorer) is permitted staff access", () => {
  const dualAuth: UserAuthorizationResult = {
    isAuthorized: true,
    isStudent: true,
    isStaff: true,
    cohortMemberships: [
      {
        id: "mem-3",
        cohort_id: "cohort-alpha",
        status: "active",
        academic_year: 2026,
      },
    ],
    activeRoles: [
      {
        id: "rg-mentor",
        role: "mentor",
        scope_type: "cohort",
        scope_id: "cohort-alpha",
      },
    ],
  };

  assert.strictEqual(isAuthorizedForApprovals(dualAuth), true);
});

// ---------------------------------------------------------------------------
// 2. Decision Authority & Separation of Duties (canDecideApprovalRequest)
// ---------------------------------------------------------------------------

test("2.1: Requester cannot decide their own approval request (Separation of Duties)", () => {
  const financeLeadAuth: UserAuthorizationResult = {
    isAuthorized: true,
    isStudent: false,
    isStaff: true,
    cohortMemberships: [],
    activeRoles: [
      {
        id: "rg-fin",
        role: "finance_lead",
        scope_type: "global",
        scope_id: null,
      },
    ],
  };

  const request = {
    requested_by: "user-finance-1",
    approver_role: "finance_lead" as AppRole,
    cohort_id: null,
  };

  const decision = canDecideApprovalRequest(
    financeLeadAuth,
    request,
    "user-finance-1",
  );
  assert.strictEqual(decision.canDecide, false);
  assert.match(decision.reason ?? "", /Separation of duties/);
});

test("2.2: Different user with matching global approver role can decide", () => {
  const financeLeadAuth: UserAuthorizationResult = {
    isAuthorized: true,
    isStudent: false,
    isStaff: true,
    cohortMemberships: [],
    activeRoles: [
      {
        id: "rg-fin-2",
        role: "finance_lead",
        scope_type: "global",
        scope_id: null,
      },
    ],
  };

  const request = {
    requested_by: "user-mentor-1",
    approver_role: "finance_lead" as AppRole,
    cohort_id: "cohort-beta",
  };

  const decision = canDecideApprovalRequest(
    financeLeadAuth,
    request,
    "user-finance-2",
  );
  assert.strictEqual(decision.canDecide, true);
});

test("2.3: User with mismatched role is denied decision authority", () => {
  const curriculumAuth: UserAuthorizationResult = {
    isAuthorized: true,
    isStudent: false,
    isStaff: true,
    cohortMemberships: [],
    activeRoles: [
      {
        id: "rg-curr",
        role: "curriculum_lead",
        scope_type: "global",
        scope_id: null,
      },
    ],
  };

  const request = {
    requested_by: "user-mentor-1",
    approver_role: "finance_lead" as AppRole,
    cohort_id: null,
  };

  const decision = canDecideApprovalRequest(
    curriculumAuth,
    request,
    "user-curr-1",
  );
  assert.strictEqual(decision.canDecide, false);
  assert.match(decision.reason ?? "", /Missing required role/);
});

test("2.4: Cohort-scoped approver can decide requests within their cohort scope", () => {
  const scopedFinanceAuth: UserAuthorizationResult = {
    isAuthorized: true,
    isStudent: false,
    isStaff: true,
    cohortMemberships: [],
    activeRoles: [
      {
        id: "rg-fin-cohort",
        role: "finance_lead",
        scope_type: "cohort",
        scope_id: "cohort-2026-a",
      },
    ],
  };

  const matchingRequest = {
    requested_by: "user-mentor-1",
    approver_role: "finance_lead" as AppRole,
    cohort_id: "cohort-2026-a",
  };

  const decision = canDecideApprovalRequest(
    scopedFinanceAuth,
    matchingRequest,
    "user-fin-scoped",
  );
  assert.strictEqual(decision.canDecide, true);
});

test("2.5: Cohort-scoped approver cannot decide requests for a different cohort", () => {
  const scopedFinanceAuth: UserAuthorizationResult = {
    isAuthorized: true,
    isStudent: false,
    isStaff: true,
    cohortMemberships: [],
    activeRoles: [
      {
        id: "rg-fin-cohort",
        role: "finance_lead",
        scope_type: "cohort",
        scope_id: "cohort-2026-a",
      },
    ],
  };

  const otherCohortRequest = {
    requested_by: "user-mentor-1",
    approver_role: "finance_lead" as AppRole,
    cohort_id: "cohort-2026-b",
  };

  const decision = canDecideApprovalRequest(
    scopedFinanceAuth,
    otherCohortRequest,
    "user-fin-scoped",
  );
  assert.strictEqual(decision.canDecide, false);
  assert.match(decision.reason ?? "", /Grant scope does not cover/);
});

test("2.6: Student attempting to decide any request is strictly denied", () => {
  const studentAuth: UserAuthorizationResult = {
    isAuthorized: true,
    isStudent: true,
    isStaff: false,
    cohortMemberships: [
      {
        id: "mem-1",
        cohort_id: "cohort-2026-a",
        status: "active",
        academic_year: 2026,
      },
    ],
    activeRoles: [],
  };

  const request = {
    requested_by: "user-mentor-1",
    approver_role: "finance_lead" as AppRole,
    cohort_id: "cohort-2026-a",
  };

  const decision = canDecideApprovalRequest(studentAuth, request, "student-id");
  assert.strictEqual(decision.canDecide, false);
  assert.match(decision.reason ?? "", /Staff authorization required/);
});

// ---------------------------------------------------------------------------
// 3. Server-Side Protection Simulation (Actions & Queries fail-closed)
// ---------------------------------------------------------------------------

test("3.1: Student attempting to submit an approval request is blocked at application layer", () => {
  const studentAuth: UserAuthorizationResult = {
    isAuthorized: true,
    isStudent: true,
    isStaff: false,
    cohortMemberships: [
      { id: "m", cohort_id: "c", status: "active", academic_year: 2026 },
    ],
    activeRoles: [],
  };

  function simulateSubmitCheck(auth: UserAuthorizationResult) {
    if (!isAuthorizedForApprovals(auth)) {
      return {
        success: false,
        error:
          "Permission denied: Only authorized staff members can submit operational approval requests.",
      };
    }
    return { success: true };
  }

  const result = simulateSubmitCheck(studentAuth);
  assert.strictEqual(result.success, false);
  assert.strictEqual(
    result.error,
    "Permission denied: Only authorized staff members can submit operational approval requests.",
  );
});

test("3.2: Student attempting to decide an approval request is blocked at application layer", () => {
  const studentAuth: UserAuthorizationResult = {
    isAuthorized: true,
    isStudent: true,
    isStaff: false,
    cohortMemberships: [
      { id: "m", cohort_id: "c", status: "active", academic_year: 2026 },
    ],
    activeRoles: [],
  };

  function simulateDecideCheck(auth: UserAuthorizationResult) {
    if (!isAuthorizedForApprovals(auth)) {
      return {
        success: false,
        error:
          "Permission denied: Only authorized staff members can decide approval requests.",
      };
    }
    return { success: true };
  }

  const result = simulateDecideCheck(studentAuth);
  assert.strictEqual(result.success, false);
  assert.strictEqual(
    result.error,
    "Permission denied: Only authorized staff members can decide approval requests.",
  );
});

test("3.3: Student attempting to revise or withdraw an approval request is blocked at application layer", () => {
  const studentAuth: UserAuthorizationResult = {
    isAuthorized: true,
    isStudent: true,
    isStaff: false,
    cohortMemberships: [
      { id: "m", cohort_id: "c", status: "active", academic_year: 2026 },
    ],
    activeRoles: [],
  };

  function simulateReviseCheck(auth: UserAuthorizationResult) {
    if (!isAuthorizedForApprovals(auth)) {
      return {
        success: false,
        error:
          "Permission denied: Only authorized staff members can revise operational approval requests.",
      };
    }
    return { success: true };
  }

  function simulateWithdrawCheck(auth: UserAuthorizationResult) {
    if (!isAuthorizedForApprovals(auth)) {
      return {
        success: false,
        error:
          "Permission denied: Only authorized staff members can withdraw operational approval requests.",
      };
    }
    return { success: true };
  }

  assert.strictEqual(simulateReviseCheck(studentAuth).success, false);
  assert.strictEqual(simulateWithdrawCheck(studentAuth).success, false);
});

test("3.4: Approvals queries fail-closed for students returning empty sets or null", () => {
  const studentAuth: UserAuthorizationResult = {
    isAuthorized: true,
    isStudent: true,
    isStaff: false,
    cohortMemberships: [
      { id: "m", cohort_id: "c", status: "active", academic_year: 2026 },
    ],
    activeRoles: [],
  };

  function simulatePendingApprovalsQuery(auth: UserAuthorizationResult) {
    if (!isAuthorizedForApprovals(auth)) {
      return { items: [], total: 0, page: 1, limit: 15, totalPages: 0 };
    }
    return {
      items: [{ id: "app-1" }],
      total: 1,
      page: 1,
      limit: 15,
      totalPages: 1,
    };
  }

  function simulateDetailQuery(auth: UserAuthorizationResult) {
    if (!isAuthorizedForApprovals(auth)) {
      return null;
    }
    return { id: "app-1", title: "Secret Budget Request" };
  }

  const listResult = simulatePendingApprovalsQuery(studentAuth);
  assert.strictEqual(listResult.items.length, 0);
  assert.strictEqual(listResult.total, 0);

  const detailResult = simulateDetailQuery(studentAuth);
  assert.strictEqual(detailResult, null);
});

// ---------------------------------------------------------------------------
// Execution Summary
// ---------------------------------------------------------------------------

console.log("\n=== TEST EXECUTION SUMMARY ===");
console.log(`Total tests: ${passed + failed}`);
console.log(`Passed:      ${passed}`);
console.log(`Failed:      ${failed}`);

if (failed > 0) {
  process.exit(1);
}
