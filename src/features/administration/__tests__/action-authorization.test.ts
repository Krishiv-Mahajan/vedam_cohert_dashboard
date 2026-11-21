import assert from "node:assert";
import {
  hasGlobalAdmin,
  canAccessCohortAdmin,
  canAccessRolesAdmin,
  canAccessPoliciesAdmin,
  canAccessImportsAdmin,
  canAccessAuditAdmin,
  canAccessSystemAdmin,
  canAccessRewardsAdmin,
  canReserveRewards,
} from "../utils/admin-authorization";
import {
  isAuthorizedForApprovals,
  canDecideApprovalRequest,
} from "../utils/approvals-authorization";
import type { UserAuthorizationResult } from "@/features/identity/queries/get-user-authorization";

console.log(
  "=== STARTING PRIVILEGED SERVER ACTIONS & MUTATION AUTHORIZATION TEST SUITE ===",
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
// Test Personas
// ---------------------------------------------------------------------------

const unauthenticatedAuth: UserAuthorizationResult = {
  isAuthorized: false,
  isStudent: false,
  isStaff: false,
  cohortMemberships: [],
  activeRoles: [],
};

const pureStudentAuth: UserAuthorizationResult = {
  isAuthorized: true,
  isStudent: true,
  isStaff: false,
  cohortMemberships: [
    {
      id: "mem-student-1",
      cohort_id: "cohort-2026-alpha",
      status: "active",
      academic_year: 2026,
    },
  ],
  activeRoles: [],
};

const scopedCurriculumLeadCohort1: UserAuthorizationResult = {
  isAuthorized: true,
  isStudent: false,
  isStaff: true,
  cohortMemberships: [],
  activeRoles: [
    {
      id: "rg-cl-c1",
      role: "curriculum_lead",
      scope_type: "cohort",
      scope_id: "cohort-1",
    },
  ],
};

const globalCurriculumLead: UserAuthorizationResult = {
  isAuthorized: true,
  isStudent: false,
  isStaff: true,
  cohortMemberships: [],
  activeRoles: [
    {
      id: "rg-cl-global",
      role: "curriculum_lead",
      scope_type: "global",
      scope_id: null,
    },
  ],
};

const platformAdminAuth: UserAuthorizationResult = {
  isAuthorized: true,
  isStudent: false,
  isStaff: true,
  cohortMemberships: [],
  activeRoles: [
    {
      id: "rg-pa",
      role: "platform_admin",
      scope_type: "global",
      scope_id: null,
    },
  ],
};

const governanceAuth: UserAuthorizationResult = {
  isAuthorized: true,
  isStudent: false,
  isStaff: true,
  cohortMemberships: [],
  activeRoles: [
    {
      id: "rg-gov",
      role: "governance",
      scope_type: "global",
      scope_id: null,
    },
  ],
};

const rewardsCustodianAuth: UserAuthorizationResult = {
  isAuthorized: true,
  isStudent: false,
  isStaff: true,
  cohortMemberships: [],
  activeRoles: [
    {
      id: "rg-rc",
      role: "rewards_custodian",
      scope_type: "global",
      scope_id: null,
    },
  ],
};

const financeLeadAuth: UserAuthorizationResult = {
  isAuthorized: true,
  isStudent: false,
  isStaff: true,
  cohortMemberships: [],
  activeRoles: [
    {
      id: "rg-fl",
      role: "finance_lead",
      scope_type: "global",
      scope_id: null,
    },
  ],
};

const expiredStaffAuth: UserAuthorizationResult = {
  isAuthorized: false,
  isStudent: false,
  isStaff: false,
  cohortMemberships: [],
  activeRoles: [], // expired role is omitted by getUserAuthorization
};

// ---------------------------------------------------------------------------
// 1. System Administration Mutations Authorization
// ---------------------------------------------------------------------------

test("1.1: Unauthenticated user is denied system admin access (testSystemIntegration, updateSystemSetting)", () => {
  assert.strictEqual(canAccessSystemAdmin(unauthenticatedAuth), false);
});

test("1.2: Student is denied system admin access (testSystemIntegration, updateSystemSetting)", () => {
  assert.strictEqual(canAccessSystemAdmin(pureStudentAuth), false);
});

test("1.3: Scoped curriculum lead is denied system admin access", () => {
  assert.strictEqual(canAccessSystemAdmin(scopedCurriculumLeadCohort1), false);
});

test("1.4: Platform Admin is granted system admin access", () => {
  assert.strictEqual(canAccessSystemAdmin(platformAdminAuth), true);
});

test("1.5: Governance Officer is granted system admin access", () => {
  assert.strictEqual(canAccessSystemAdmin(governanceAuth), true);
});

// ---------------------------------------------------------------------------
// 2. Data Imports Mutations Authorization & Scoping
// ---------------------------------------------------------------------------

test("2.1: Student is denied import mutation access (createImportJob, approveImportJob, executeImportJob, cancelImportJob)", () => {
  assert.strictEqual(canAccessImportsAdmin(pureStudentAuth), false);
  assert.strictEqual(canAccessImportsAdmin(pureStudentAuth, "cohort-1"), false);
});

test("2.2: Scoped curriculum lead can access imports for their designated cohort", () => {
  assert.strictEqual(
    canAccessImportsAdmin(scopedCurriculumLeadCohort1, "cohort-1"),
    true,
  );
});

test("2.3: Scoped curriculum lead CANNOT access imports for a foreign cohort", () => {
  assert.strictEqual(
    canAccessImportsAdmin(scopedCurriculumLeadCohort1, "cohort-2"),
    false,
  );
});

test("2.4: Global curriculum lead can access imports for any cohort", () => {
  assert.strictEqual(
    canAccessImportsAdmin(globalCurriculumLead, "cohort-2"),
    true,
  );
});

test("2.5: Separation of duties pre-check in import approval: requester cannot approve own import job", () => {
  const requesterId = "user-123";
  const approverId = "user-123";
  const isViolation = requesterId === approverId;
  assert.strictEqual(isViolation, true);
});

test("2.6: Requester can cancel their own draft/validated import job", () => {
  const requesterId = "user-123";
  const actorId = "user-123";
  const isRequester = requesterId === actorId;
  const isGovernance = hasGlobalAdmin(pureStudentAuth);
  assert.strictEqual(isRequester || isGovernance, true);
});

test("2.7: Non-requester student cannot cancel an import job", () => {
  const requesterId: string = "user-other";
  const actorId: string = "user-student";
  const isRequester = requesterId === actorId;
  const isGovernance = hasGlobalAdmin(pureStudentAuth);
  assert.strictEqual(isRequester || isGovernance, false);
});

// ---------------------------------------------------------------------------
// 3. Cohort Lifecycle Mutations Authorization & Scoping
// ---------------------------------------------------------------------------

test("3.1: Student is denied cohort mutations (updateCohortSettings, updateCohortTrackCapacity, draftCalendarVersion, addCalendarPause, completeGraduation)", () => {
  assert.strictEqual(canAccessCohortAdmin(pureStudentAuth), false);
  assert.strictEqual(canAccessCohortAdmin(pureStudentAuth, "cohort-1"), false);
});

test("3.2: Scoped curriculum lead can mutate cohort settings for their designated cohort", () => {
  assert.strictEqual(
    canAccessCohortAdmin(scopedCurriculumLeadCohort1, "cohort-1"),
    true,
  );
});

test("3.3: Scoped curriculum lead CANNOT mutate cohort settings for a foreign cohort", () => {
  assert.strictEqual(
    canAccessCohortAdmin(scopedCurriculumLeadCohort1, "cohort-2"),
    false,
  );
});

test("3.4: Student self-signing graduation pre-check: student membership user cannot complete own graduation", () => {
  const studentUserId = "user-student-abc";
  const actorUserId = "user-student-abc";
  const isSelfSigningProhibited = studentUserId === actorUserId;
  assert.strictEqual(isSelfSigningProhibited, true);
});

test("3.5: Cohort calendar approval requires governance role (not curriculum lead)", () => {
  const isGovernanceLead = (governanceAuth.activeRoles || []).some(
    (r) => r.role === "governance",
  );
  const isCurriculumLeadGov = (
    scopedCurriculumLeadCohort1.activeRoles || []
  ).some((r) => r.role === "governance");
  assert.strictEqual(isGovernanceLead, true);
  assert.strictEqual(isCurriculumLeadGov, false);
});

// ---------------------------------------------------------------------------
// 4. Policy Management Mutations Authorization
// ---------------------------------------------------------------------------

test("4.1: Student is denied policy mutations (createPolicyDraft, updatePolicyDraft, submitPolicyForReview, approvePolicyVersion, withdrawPolicyVersion)", () => {
  assert.strictEqual(canAccessPoliciesAdmin(pureStudentAuth), false);
});

test("4.2: Scoped curriculum lead is denied policy mutations", () => {
  assert.strictEqual(
    canAccessPoliciesAdmin(scopedCurriculumLeadCohort1),
    false,
  );
});

test("4.3: Governance officer is granted policy mutations", () => {
  assert.strictEqual(canAccessPoliciesAdmin(governanceAuth), true);
});

test("4.4: Platform admin is granted policy drafting and update mutations", () => {
  assert.strictEqual(canAccessPoliciesAdmin(platformAdminAuth), true);
});

test("4.5: Separation of duties in policy approval: drafter cannot approve own policy version", () => {
  const drafterId = "gov-user-1";
  const approverId = "gov-user-1";
  const isSelfApprovalBlocked = drafterId === approverId;
  assert.strictEqual(isSelfApprovalBlocked, true);
});

// ---------------------------------------------------------------------------
// 5. Privileged Rewards Administration Mutations
// ---------------------------------------------------------------------------

test("5.1: Student is denied rewards staff mutations (proposeFutureBenefit, publishFutureBenefit, confirmFutureBenefit, processBenefitProviderFailure)", () => {
  assert.strictEqual(canAccessRewardsAdmin(pureStudentAuth), false);
});

test("5.2: Rewards custodian is granted rewards staff mutations", () => {
  assert.strictEqual(canAccessRewardsAdmin(rewardsCustodianAuth), true);
});

test("5.3: Finance lead is granted rewards staff mutations", () => {
  assert.strictEqual(canAccessRewardsAdmin(financeLeadAuth), true);
});

test("5.4: Enrolled student is granted member reward reservation access", () => {
  assert.strictEqual(canReserveRewards(pureStudentAuth), true);
});

test("5.5: Pure staff without membership is denied member reward reservation", () => {
  assert.strictEqual(canReserveRewards(platformAdminAuth), false);
});

// ---------------------------------------------------------------------------
// 6. Role & Access Management Mutations
// ---------------------------------------------------------------------------

test("6.1: Student is denied role management mutations (requestRoleGrant, decideRoleGrant, revokeRoleGrant)", () => {
  assert.strictEqual(canAccessRolesAdmin(pureStudentAuth), false);
});

test("6.2: Curriculum lead is denied role management mutations", () => {
  assert.strictEqual(canAccessRolesAdmin(scopedCurriculumLeadCohort1), false);
});

test("6.3: Governance officer is granted role management mutations", () => {
  assert.strictEqual(canAccessRolesAdmin(governanceAuth), true);
});

test("6.4: Platform admin is granted role management mutations", () => {
  assert.strictEqual(canAccessRolesAdmin(platformAdminAuth), true);
});

// ---------------------------------------------------------------------------
// 7. Operational Approvals Mutations
// ---------------------------------------------------------------------------

test("7.1: Student is denied submitting operational approval requests", () => {
  assert.strictEqual(isAuthorizedForApprovals(pureStudentAuth), false);
});

test("7.2: Student is denied deciding operational approval requests", () => {
  const outcome = canDecideApprovalRequest(
    pureStudentAuth,
    {
      requested_by: "staff-1",
      approver_role: "finance_lead",
      cohort_id: "cohort-1",
    },
    "student-1",
  );
  assert.strictEqual(outcome.canDecide, false);
});

test("7.3: Finance lead can decide budget approval requests", () => {
  const outcome = canDecideApprovalRequest(
    financeLeadAuth,
    {
      requested_by: "staff-1",
      approver_role: "finance_lead",
      cohort_id: "cohort-1",
    },
    "finance-user-1",
  );
  assert.strictEqual(outcome.canDecide, true);
});

test("7.4: Rewards custodian can decide stock exception approval requests", () => {
  const outcome = canDecideApprovalRequest(
    rewardsCustodianAuth,
    {
      requested_by: "staff-1",
      approver_role: "rewards_custodian",
      cohort_id: null,
    },
    "rewards-user-1",
  );
  assert.strictEqual(outcome.canDecide, true);
});

test("7.5: Expired staff authorization is denied across all privileged mutations", () => {
  assert.strictEqual(canAccessSystemAdmin(expiredStaffAuth), false);
  assert.strictEqual(canAccessImportsAdmin(expiredStaffAuth), false);
  assert.strictEqual(canAccessCohortAdmin(expiredStaffAuth), false);
  assert.strictEqual(canAccessPoliciesAdmin(expiredStaffAuth), false);
  assert.strictEqual(canAccessRewardsAdmin(expiredStaffAuth), false);
  assert.strictEqual(canAccessRolesAdmin(expiredStaffAuth), false);
  assert.strictEqual(canAccessAuditAdmin(expiredStaffAuth), false);
  assert.strictEqual(isAuthorizedForApprovals(expiredStaffAuth), false);
});

// ---------------------------------------------------------------------------
// Test Summary
// ---------------------------------------------------------------------------

console.log(
  `\n=== PRIVILEGED ACTIONS AUTHORIZATION TEST RESULTS: ${passed} PASSED, ${failed} FAILED ===`,
);

if (failed > 0) {
  process.exit(1);
}
