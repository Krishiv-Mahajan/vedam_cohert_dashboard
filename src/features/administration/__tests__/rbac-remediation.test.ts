import assert from "node:assert";
import {
  hasGlobalAdmin,
  canAccessCohortAdmin,
  canAccessRolesAdmin,
  canAccessPoliciesAdmin,
  canAccessImportsAdmin,
  canAccessAuditAdmin,
  canAccessSystemAdmin,
  canAccessOnboarding,
  canAccessAlumni,
  canAccessRewards,
  getAdminSubNavCapabilities,
} from "../utils/admin-authorization";
import type { UserAuthorizationResult } from "@/features/identity/queries/get-user-authorization";

console.log("=== STARTING RBAC AUDIT REMEDIATION TEST SUITE ===");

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
// Personas for Testing
// ---------------------------------------------------------------------------

const pureStudentAuth: UserAuthorizationResult = {
  isAuthorized: true,
  isStudent: true,
  isStaff: false,
  cohortMemberships: [
    {
      id: "mem-active",
      cohort_id: "cohort-2026-alpha",
      status: "active",
      academic_year: 2026,
    },
  ],
  activeRoles: [],
};

const pureAdminAuth: UserAuthorizationResult = {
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

const globalCurriculumLeadAuth: UserAuthorizationResult = {
  isAuthorized: true,
  isStudent: false,
  isStaff: true,
  cohortMemberships: [],
  activeRoles: [
    {
      id: "rg-curr-global",
      role: "curriculum_lead",
      scope_type: "global",
      scope_id: null,
    },
  ],
};

const scopedCurriculumLeadAuth: UserAuthorizationResult = {
  isAuthorized: true,
  isStudent: false,
  isStaff: true,
  cohortMemberships: [],
  activeRoles: [
    {
      id: "rg-curr-scoped",
      role: "curriculum_lead",
      scope_type: "cohort",
      scope_id: "cohort-2026-alpha",
    },
  ],
};

const graduatedAlumniAuth: UserAuthorizationResult = {
  isAuthorized: true,
  isStudent: true,
  isStaff: false,
  cohortMemberships: [
    {
      id: "mem-grad",
      cohort_id: "cohort-2025",
      status: "graduated",
      academic_year: 2025,
    },
  ],
  activeRoles: [],
};

const multiRoleAdminStudentAuth: UserAuthorizationResult = {
  isAuthorized: true,
  isStudent: true,
  isStaff: true,
  cohortMemberships: [
    {
      id: "mem-active",
      cohort_id: "cohort-2026-alpha",
      status: "active",
      academic_year: 2026,
    },
  ],
  activeRoles: [
    {
      id: "rg-admin",
      role: "platform_admin",
      scope_type: "global",
      scope_id: null,
    },
  ],
};

const purePeerMentorAuth: UserAuthorizationResult = {
  isAuthorized: true,
  isStudent: false,
  isStaff: true,
  cohortMemberships: [],
  activeRoles: [
    {
      id: "rg-mentor",
      role: "mentor",
      scope_type: "cohort",
      scope_id: "cohort-2026-alpha",
    },
  ],
};

// ---------------------------------------------------------------------------
// 1. Student Access Denial on Admin Routes (F1 - F4)
// ---------------------------------------------------------------------------

test("1.1: Student is strictly denied access to Cohort Administration (/settings/cohorts)", () => {
  assert.strictEqual(canAccessCohortAdmin(pureStudentAuth), false);
  assert.strictEqual(
    canAccessCohortAdmin(pureStudentAuth, "cohort-2026-alpha"),
    false,
  );
});

test("1.2: Student is strictly denied access to Roles & Access (/settings/roles)", () => {
  assert.strictEqual(canAccessRolesAdmin(pureStudentAuth), false);
});

test("1.3: Student is strictly denied access to Administrative Policies (/settings/policies)", () => {
  assert.strictEqual(canAccessPoliciesAdmin(pureStudentAuth), false);
});

test("1.4: Student is strictly denied access to Data Imports (/settings/imports)", () => {
  assert.strictEqual(canAccessImportsAdmin(pureStudentAuth), false);
  assert.strictEqual(
    canAccessImportsAdmin(pureStudentAuth, "cohort-2026-alpha"),
    false,
  );
});

test("1.5: Student is strictly denied access to Audit Trail (/settings/audit)", () => {
  assert.strictEqual(canAccessAuditAdmin(pureStudentAuth), false);
});

test("1.6: Student is strictly denied access to System Configuration (/settings/system)", () => {
  assert.strictEqual(canAccessSystemAdmin(pureStudentAuth), false);
});

// ---------------------------------------------------------------------------
// 2. Admin Access to Intended Administrative Routes
// ---------------------------------------------------------------------------

test("2.1: Platform Admin and Governance have full access to all administrative desks", () => {
  assert.strictEqual(hasGlobalAdmin(pureAdminAuth), true);
  assert.strictEqual(hasGlobalAdmin(governanceAuth), true);

  assert.strictEqual(canAccessCohortAdmin(pureAdminAuth), true);
  assert.strictEqual(canAccessRolesAdmin(pureAdminAuth), true);
  assert.strictEqual(canAccessPoliciesAdmin(pureAdminAuth), true);
  assert.strictEqual(canAccessImportsAdmin(pureAdminAuth), true);
  assert.strictEqual(canAccessAuditAdmin(pureAdminAuth), true);
  assert.strictEqual(canAccessSystemAdmin(pureAdminAuth), true);
});

test("2.2: Global Curriculum Lead has access to Cohorts and Imports, but NOT Roles, Policies, Audit, System", () => {
  assert.strictEqual(canAccessCohortAdmin(globalCurriculumLeadAuth), true);
  assert.strictEqual(canAccessImportsAdmin(globalCurriculumLeadAuth), true);

  assert.strictEqual(canAccessRolesAdmin(globalCurriculumLeadAuth), false);
  assert.strictEqual(canAccessPoliciesAdmin(globalCurriculumLeadAuth), false);
  assert.strictEqual(canAccessAuditAdmin(globalCurriculumLeadAuth), false);
  assert.strictEqual(canAccessSystemAdmin(globalCurriculumLeadAuth), false);
});

test("2.3: Cohort-scoped Curriculum Lead has access only to their scoped cohort", () => {
  assert.strictEqual(canAccessCohortAdmin(scopedCurriculumLeadAuth), true);
  assert.strictEqual(
    canAccessCohortAdmin(scopedCurriculumLeadAuth, "cohort-2026-alpha"),
    true,
  );
  assert.strictEqual(
    canAccessCohortAdmin(scopedCurriculumLeadAuth, "cohort-2026-beta"),
    false,
  );

  assert.strictEqual(
    canAccessImportsAdmin(scopedCurriculumLeadAuth, "cohort-2026-alpha"),
    true,
  );
  assert.strictEqual(
    canAccessImportsAdmin(scopedCurriculumLeadAuth, "cohort-2026-beta"),
    false,
  );
});

// ---------------------------------------------------------------------------
// 3. Admin Access to Onboarding (F5) & Alumni (F6)
// ---------------------------------------------------------------------------

test("3.1: Pure Admin without student membership is strictly denied Onboarding (/onboarding)", () => {
  assert.strictEqual(canAccessOnboarding(pureAdminAuth), false);
  assert.strictEqual(canAccessOnboarding(governanceAuth), false);
});

test("3.2: Enrolled student is granted access to Onboarding (/onboarding)", () => {
  assert.strictEqual(canAccessOnboarding(pureStudentAuth), true);
});

test("3.3: Pure Admin without student membership is strictly denied Alumni (/alumni)", () => {
  assert.strictEqual(canAccessAlumni(pureAdminAuth), false);
  assert.strictEqual(canAccessAlumni(governanceAuth), false);
});

test("3.4: Graduated student is granted access to Alumni (/alumni)", () => {
  assert.strictEqual(canAccessAlumni(graduatedAlumniAuth), true);
});

test("3.5: Non-student staff member (peer mentor) is denied both Onboarding and Alumni", () => {
  assert.strictEqual(canAccessOnboarding(purePeerMentorAuth), false);
  assert.strictEqual(canAccessAlumni(purePeerMentorAuth), false);
});

// ---------------------------------------------------------------------------
// 4. Rewards Access Control
// ---------------------------------------------------------------------------

test("4.1: Enrolled student and graduated alumni can access Rewards (/rewards)", () => {
  assert.strictEqual(canAccessRewards(pureStudentAuth), true);
  assert.strictEqual(canAccessRewards(graduatedAlumniAuth), true);
});

test("4.2: Admin with rewards management authority can access Rewards (/rewards)", () => {
  assert.strictEqual(canAccessRewards(pureAdminAuth), true);
});

test("4.3: Peer mentor without rewards role or student membership is denied Rewards", () => {
  assert.strictEqual(canAccessRewards(purePeerMentorAuth), false);
});

// ---------------------------------------------------------------------------
// 5. Multi-Role Additive Capabilities
// ---------------------------------------------------------------------------

test("5.1: Multi-role user (Platform Admin + Enrolled Student) retains additive capabilities", () => {
  // Can access both administrative desks...
  assert.strictEqual(canAccessCohortAdmin(multiRoleAdminStudentAuth), true);
  assert.strictEqual(canAccessRolesAdmin(multiRoleAdminStudentAuth), true);
  assert.strictEqual(canAccessPoliciesAdmin(multiRoleAdminStudentAuth), true);
  // ...AND student features!
  assert.strictEqual(canAccessOnboarding(multiRoleAdminStudentAuth), true);
  assert.strictEqual(canAccessRewards(multiRoleAdminStudentAuth), true);
});

// ---------------------------------------------------------------------------
// 6. Secondary Navigation Capabilities (F7)
// ---------------------------------------------------------------------------

test("6.1: Student receives all false for administrative desks in secondary navigation", () => {
  const caps = getAdminSubNavCapabilities(pureStudentAuth);
  assert.strictEqual(caps.canRoles, false);
  assert.strictEqual(caps.canCohorts, false);
  assert.strictEqual(caps.canPolicies, false);
  assert.strictEqual(caps.canImports, false);
  assert.strictEqual(caps.canAudit, false);
  assert.strictEqual(caps.canSystem, false);
});

test("6.2: Platform Admin receives all true for administrative desks in secondary navigation", () => {
  const caps = getAdminSubNavCapabilities(pureAdminAuth);
  assert.strictEqual(caps.canRoles, true);
  assert.strictEqual(caps.canCohorts, true);
  assert.strictEqual(caps.canPolicies, true);
  assert.strictEqual(caps.canImports, true);
  assert.strictEqual(caps.canAudit, true);
  assert.strictEqual(caps.canSystem, true);
});

test("6.3: Curriculum Lead receives only Cohorts and Imports in secondary navigation", () => {
  const caps = getAdminSubNavCapabilities(globalCurriculumLeadAuth);
  assert.strictEqual(caps.canCohorts, true);
  assert.strictEqual(caps.canImports, true);
  assert.strictEqual(caps.canRoles, false);
  assert.strictEqual(caps.canPolicies, false);
  assert.strictEqual(caps.canAudit, false);
  assert.strictEqual(caps.canSystem, false);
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
