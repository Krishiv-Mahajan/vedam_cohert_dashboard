import assert from "node:assert";
import { resolveNavigation } from "../resolve-navigation";
import type { UserAuthorizationResult } from "@/features/identity/queries/get-user-authorization";

console.log("=== STARTING NAVIGATION RESOLUTION UNIT TEST SUITE ===");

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

// 1. Platform Admin + Governance (Pure Global Staff)
test("Test 1: Global Platform Admin + Governance receives admin workflow without learner clutter", () => {
  const auth: UserAuthorizationResult = {
    isAuthorized: true,
    isStudent: false,
    isStaff: true,
    cohortMemberships: [],
    activeRoles: [
      {
        id: "r-1",
        role: "platform_admin",
        scope_type: "global",
        scope_id: null,
      },
      {
        id: "r-2",
        role: "governance",
        scope_type: "global",
        scope_id: null,
      },
    ],
  };

  const nav = resolveNavigation(auth);

  assert.strictEqual(nav.capabilities.hasGlobalAdmin, true);
  assert.strictEqual(nav.capabilities.hasCohortAdmin, true);
  assert.strictEqual(nav.capabilities.hasApprovalsAccess, true);
  assert.strictEqual(nav.capabilities.hasRewardsManagement, true);
  assert.strictEqual(nav.capabilities.canAccessRewards, true);
  assert.strictEqual(nav.capabilities.isEnrolledStudent, false);
  assert.strictEqual(nav.capabilities.isGraduatedAlumni, false);

  const hrefs = nav.primaryItems.map((i) => i.href);
  assert.deepStrictEqual(hrefs, [
    "/welcome",
    "/settings/cohorts",
    "/approvals",
    "/settings/roles",
    "/rewards",
  ]);

  assert(
    !hrefs.includes("/onboarding"),
    "Onboarding must not be visible to pure admins",
  );
  assert(
    !hrefs.includes("/alumni"),
    "Alumni must not be visible to non-graduates",
  );
  assert.strictEqual(
    nav.learnerWorkspaceItems.length,
    0,
    "No learner workspace items for pure staff",
  );
  assert(
    nav.roleBadge.label.includes("Platform Admin"),
    "Role badge should reflect platform admin",
  );
});

// 2. Pure Enrolled Student (Active)
test("Test 2: Enrolled active student receives learner navigation without administrative desks", () => {
  const auth: UserAuthorizationResult = {
    isAuthorized: true,
    isStudent: true,
    isStaff: false,
    cohortMemberships: [
      {
        id: "m-1",
        cohort_id: "c-alpha",
        status: "active",
        academic_year: 2026,
      },
    ],
    activeRoles: [],
  };

  const nav = resolveNavigation(auth);

  assert.strictEqual(nav.capabilities.hasGlobalAdmin, false);
  assert.strictEqual(nav.capabilities.hasCohortAdmin, false);
  assert.strictEqual(nav.capabilities.hasApprovalsAccess, false);
  assert.strictEqual(nav.capabilities.isEnrolledStudent, true);
  assert.strictEqual(nav.capabilities.isGraduatedAlumni, false);
  assert.strictEqual(nav.capabilities.hasStudentRewards, true);

  const hrefs = nav.primaryItems.map((i) => i.href);
  assert.deepStrictEqual(hrefs, [
    "/welcome",
    "/onboarding",
    "/rewards",
    "/settings/profile",
  ]);

  assert(
    !hrefs.includes("/settings/roles"),
    "Student must not see Admin Desks",
  );
  assert(!hrefs.includes("/approvals"), "Student must not see Approvals desk");
  assert(
    !hrefs.includes("/settings/cohorts"),
    "Student must not see Cohorts desk",
  );
  assert(!hrefs.includes("/alumni"), "Enrolled student must not see Alumni");
  assert.strictEqual(nav.learnerWorkspaceItems.length, 0);
  assert.strictEqual(nav.roleBadge.label, "Student");
});

// 3. Graduated Alumni
test("Test 3: Graduated alumni receives Alumni portal and rewards, but not Onboarding", () => {
  const auth: UserAuthorizationResult = {
    isAuthorized: true,
    isStudent: true,
    isStaff: false,
    cohortMemberships: [
      {
        id: "m-2",
        cohort_id: "c-old",
        status: "graduated",
        academic_year: 2025,
      },
    ],
    activeRoles: [],
  };

  const nav = resolveNavigation(auth);

  assert.strictEqual(nav.capabilities.isEnrolledStudent, false);
  assert.strictEqual(nav.capabilities.isGraduatedAlumni, true);
  assert.strictEqual(nav.capabilities.hasStudentRewards, true);

  const hrefs = nav.primaryItems.map((i) => i.href);
  assert.deepStrictEqual(hrefs, [
    "/welcome",
    "/rewards",
    "/alumni",
    "/settings/profile",
  ]);

  assert(
    !hrefs.includes("/onboarding"),
    "Graduated alumni must not see Onboarding",
  );
  assert.strictEqual(nav.roleBadge.label, "Graduate · Alumni");
});

// 4. Cohort-Scoped Curriculum Lead
test("Test 4: Cohort-scoped Curriculum Lead sees Cohorts and Approvals, but NOT global Admin Desks", () => {
  const auth: UserAuthorizationResult = {
    isAuthorized: true,
    isStudent: false,
    isStaff: true,
    cohortMemberships: [],
    activeRoles: [
      {
        id: "r-3",
        role: "curriculum_lead",
        scope_type: "cohort",
        scope_id: "cohort-123",
      },
    ],
  };

  const nav = resolveNavigation(auth);

  assert.strictEqual(nav.capabilities.hasGlobalAdmin, false);
  assert.strictEqual(
    nav.capabilities.hasCohortAdmin,
    true,
    "Cohort-scoped curriculum lead can manage assigned cohort",
  );
  assert.strictEqual(
    nav.capabilities.hasApprovalsAccess,
    true,
    "Cohort-scoped curriculum lead has approval rights",
  );
  assert.strictEqual(nav.capabilities.canAccessRewards, false);

  const hrefs = nav.primaryItems.map((i) => i.href);
  assert.deepStrictEqual(hrefs, [
    "/welcome",
    "/settings/cohorts",
    "/approvals",
    "/settings/profile",
  ]);

  assert(
    !hrefs.includes("/settings/roles"),
    "Cohort-scoped lead must not see global Admin Desks",
  );
  assert(
    !hrefs.includes("/rewards"),
    "Curriculum lead without rewards grant must not see Rewards",
  );
});

// 5. Non-Permitted Scope Combination for Curriculum Lead (e.g. track/pod)
test("Test 5: Curriculum Lead with non-permitted scope does not receive Cohorts navigation", () => {
  const auth: UserAuthorizationResult = {
    isAuthorized: true,
    isStudent: false,
    isStaff: true,
    cohortMemberships: [],
    activeRoles: [
      {
        id: "r-4",
        role: "curriculum_lead",
        scope_type: "pod",
        scope_id: "pod-1",
      },
    ],
  };

  const nav = resolveNavigation(auth);

  assert.strictEqual(
    nav.capabilities.hasCohortAdmin,
    false,
    "Pod scope is not valid for Cohort configuration",
  );
  const hrefs = nav.primaryItems.map((i) => i.href);
  assert(
    !hrefs.includes("/settings/cohorts"),
    "Invalid scope must not expose Cohorts",
  );
});

// 6. Scoped Peer Mentor (Non-Student, Scoped to Pod)
test("Test 6: Scoped Peer Mentor does not see Rewards, Cohorts, or Admin Desks", () => {
  const auth: UserAuthorizationResult = {
    isAuthorized: true,
    isStudent: false,
    isStaff: true,
    cohortMemberships: [],
    activeRoles: [
      {
        id: "r-5",
        role: "mentor",
        scope_type: "pod",
        scope_id: "pod-99",
      },
    ],
  };

  const nav = resolveNavigation(auth);

  assert.strictEqual(nav.capabilities.hasGlobalAdmin, false);
  assert.strictEqual(nav.capabilities.hasCohortAdmin, false);
  assert.strictEqual(nav.capabilities.hasApprovalsAccess, false);
  assert.strictEqual(nav.capabilities.canAccessRewards, false);

  const hrefs = nav.primaryItems.map((i) => i.href);
  assert.deepStrictEqual(hrefs, ["/welcome", "/settings/profile"]);

  assert(
    !hrefs.includes("/rewards"),
    "Mentor without student wallet or rewards grant must not see Rewards (prevents /access-denied)",
  );
  assert(!hrefs.includes("/approvals"));
  assert(!hrefs.includes("/settings/cohorts"));
});

// 7. Multi-Role User (Platform Admin + Active Enrolled Student)
test("Test 7: Multi-role admin + student receives additive access without mode switching", () => {
  const auth: UserAuthorizationResult = {
    isAuthorized: true,
    isStudent: true,
    isStaff: true,
    cohortMemberships: [
      {
        id: "m-active",
        cohort_id: "c-live",
        status: "active",
        academic_year: 2026,
      },
    ],
    activeRoles: [
      {
        id: "r-admin",
        role: "platform_admin",
        scope_type: "global",
        scope_id: null,
      },
    ],
  };

  const nav = resolveNavigation(auth);

  assert.strictEqual(nav.capabilities.hasGlobalAdmin, true);
  assert.strictEqual(nav.capabilities.isEnrolledStudent, true);

  // Primary navigation shows admin workflow
  const primaryHrefs = nav.primaryItems.map((i) => i.href);
  assert(primaryHrefs.includes("/settings/cohorts"));
  assert(primaryHrefs.includes("/approvals"));
  assert(primaryHrefs.includes("/settings/roles"));
  assert(primaryHrefs.includes("/rewards"));

  // Learner workspace items are additively populated
  const learnerHrefs = nav.learnerWorkspaceItems.map((i) => i.href);
  assert(
    learnerHrefs.includes("/onboarding"),
    "Enrolled student items must be in learner workspace",
  );
  assert.strictEqual(
    nav.learnerWorkspaceItems.find((i) => i.href === "/onboarding")?.label,
    "Onboarding & Diagnostic",
  );
});

// 8. Multi-Role User (Staff Reviewer + Graduated Alumni)
test("Test 8: Staff reviewer + graduated alumni receives Alumni item in Learner Workspace", () => {
  const auth: UserAuthorizationResult = {
    isAuthorized: true,
    isStudent: true,
    isStaff: true,
    cohortMemberships: [
      {
        id: "m-grad",
        cohort_id: "c-past",
        status: "graduated",
        academic_year: 2025,
      },
    ],
    activeRoles: [
      {
        id: "r-reviewer",
        role: "track_lead",
        scope_type: "cohort_track",
        scope_id: "ct-10",
      },
    ],
  };

  const nav = resolveNavigation(auth);

  assert.strictEqual(nav.capabilities.isGraduatedAlumni, true);
  assert.strictEqual(nav.capabilities.hasApprovalsAccess, true);

  const learnerHrefs = nav.learnerWorkspaceItems.map((i) => i.href);
  assert(
    learnerHrefs.includes("/alumni"),
    "Graduated alumni items must be in learner workspace for staff",
  );
});

// 9. Paused student status
test("Test 9: Paused student status preserves enrolled onboarding capability", () => {
  const auth: UserAuthorizationResult = {
    isAuthorized: true,
    isStudent: true,
    isStaff: false,
    cohortMemberships: [
      {
        id: "m-paused",
        cohort_id: "c-paused",
        status: "paused",
        academic_year: 2026,
      },
    ],
    activeRoles: [],
  };

  const nav = resolveNavigation(auth);

  assert.strictEqual(nav.capabilities.isEnrolledStudent, true);
  const hrefs = nav.primaryItems.map((i) => i.href);
  assert(
    hrefs.includes("/onboarding"),
    "Paused student should still have onboarding access",
  );
});

console.log(`\n=== TEST RESULTS: ${passed} PASSED, ${failed} FAILED ===`);
if (failed > 0) process.exit(1);
