import assert from "node:assert";
import {
  resolveNavigation,
  resolveMobileNavigationStructure,
} from "../resolve-navigation";
import {
  hasMentorCapability,
  hasMentorScope,
  canAccessMentor,
  canAccessCohortAdmin,
  hasApprovalsAccess,
} from "@/features/administration";
import type { UserAuthorizationResult } from "@/features/identity/queries/get-user-authorization";

console.log("=== STARTING ADDITIVE NAVIGATION RESOLUTION UNIT TEST SUITE ===");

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
// 1. Pure Global Staff (Admin-only)
// ---------------------------------------------------------------------------
test("Test 1: Global Platform Admin (Admin-only) receives clean primary nav with grouped admin workspace", () => {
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

  // Primary navigation: clean baseline for non-student staff
  const primaryHrefs = nav.primaryItems.map((i) => i.href);
  assert.deepStrictEqual(primaryHrefs, [
    "/welcome",
    "/work/assessments/review",
    "/work/assessments",
    "/rewards",
    "/notifications",
    "/settings/profile",
  ]);
  assert(
    !primaryHrefs.includes("/app/portfolio"),
    "Portfolio must not be visible to pure admins",
  );
  assert(
    !primaryHrefs.includes("/app/recognition"),
    "Recognition must not be visible to pure admins",
  );

  // Administrative desks are grouped distinctly in adminWorkspaceItems
  const adminHrefs = nav.adminWorkspaceItems.map((i) => i.href);
  assert.deepStrictEqual(adminHrefs, [
    "/approvals",
    "/settings/cohorts",
    "/work/placements",
    "/work/pod-blockers",
    "/work/support",
    "/settings/roles",
  ]);

  assert(
    !primaryHrefs.includes("/onboarding"),
    "Onboarding must not be visible to pure admins",
  );
  assert(
    !primaryHrefs.includes("/alumni"),
    "Alumni must not be visible to non-graduates",
  );
  assert.strictEqual(
    nav.roleBadge.label,
    "Staff · Platform Admin + Governance",
    "Multi-role staff user displays deterministic combined badge",
  );
});

// ---------------------------------------------------------------------------
// 2. Pure Enrolled Student (Active)
// ---------------------------------------------------------------------------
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

  const primaryHrefs = nav.primaryItems.map((i) => i.href);
  assert.deepStrictEqual(primaryHrefs, [
    "/app",
    "/app/roadmap",
    "/app/missions",
    "/app/sessions",
    "/onboarding",
    "/app/pod",
    "/app/projects",
    "/app/assessments",
    "/app/issues",
    "/app/contributions",
    "/app/portfolio",
    "/app/recognition",
    "/rewards",
    "/support",
    "/notifications",
    "/settings/profile",
  ]);

  // Student receives zero admin workspace items
  assert.strictEqual(nav.adminWorkspaceItems.length, 0);
  assert.strictEqual(nav.roleBadge.label, "Student");
});

// ---------------------------------------------------------------------------
// 3. Paused Student Membership
// ---------------------------------------------------------------------------
test("Test 3: Paused student status preserves enrolled onboarding capability in primary navigation", () => {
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
  assert.strictEqual(nav.capabilities.isStudent, true);
  const primaryHrefs = nav.primaryItems.map((i) => i.href);
  assert(
    primaryHrefs.includes("/onboarding"),
    "Paused student retains onboarding link in primary navigation",
  );
  assert(
    primaryHrefs.includes("/app/portfolio") &&
      primaryHrefs.includes("/app/recognition"),
    "Paused student retains Portfolio and Recognition links",
  );
  assert.strictEqual(nav.adminWorkspaceItems.length, 0);
  assert.strictEqual(nav.roleBadge.label, "Student");
});

// ---------------------------------------------------------------------------
// 4. Graduated Alumni (Alumni-only)
// ---------------------------------------------------------------------------
test("Test 4: Graduated alumni receives Alumni portal and rewards without Onboarding or Admin desks", () => {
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

  const primaryHrefs = nav.primaryItems.map((i) => i.href);
  assert.deepStrictEqual(primaryHrefs, [
    "/welcome",
    "/app/projects",
    "/app/assessments",
    "/app/portfolio",
    "/app/recognition",
    "/rewards",
    "/alumni",
    "/notifications",
    "/settings/profile",
  ]);

  assert(
    !primaryHrefs.includes("/onboarding"),
    "Graduated alumni must not see Onboarding",
  );
  assert.strictEqual(nav.adminWorkspaceItems.length, 0);
  assert.strictEqual(nav.roleBadge.label, "Graduate · Alumni");
});

// ---------------------------------------------------------------------------
// 5. Student + Admin (Additive Multi-Role)
// ---------------------------------------------------------------------------
test("Test 5: Student + Admin retains full student navigation AND receives grouped admin desks", () => {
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

  // Invariant 1: Student baseline is completely preserved in primaryItems
  const primaryHrefs = nav.primaryItems.map((i) => i.href);
  assert.deepStrictEqual(
    primaryHrefs,
    [
      "/app",
      "/app/roadmap",
      "/app/missions",
      "/app/sessions",
      "/onboarding",
      "/app/pod",
      "/app/projects",
      "/app/assessments",
      "/app/issues",
      "/app/contributions",
      "/app/portfolio",
      "/app/recognition",
      "/rewards",
      "/support",
      "/notifications",
      "/settings/profile",
    ],
    "Primary navigation must retain complete student baseline",
  );

  // Invariant 2: Administrative desks are grouped distinctly in adminWorkspaceItems
  const adminHrefs = nav.adminWorkspaceItems.map((i) => i.href);
  assert.deepStrictEqual(
    adminHrefs,
    [
      "/approvals",
      "/settings/cohorts",
      "/work/placements",
      "/work/pod-blockers",
      "/work/support",
      "/settings/roles",
    ],
    "Admin desks must be grouped distinctly without displacing student links",
  );

  // Invariant 3: Additive role badge
  assert.strictEqual(nav.roleBadge.label, "Student + Admin");
  assert.strictEqual(nav.roleBadge.isStaff, true);
  assert.strictEqual(nav.roleBadge.isStudent, true);
});

// ---------------------------------------------------------------------------
// 6. Student + Mentor (Additive Multi-Role)
// ---------------------------------------------------------------------------
test("Test 6: Student + Mentor retains student navigation and has additive mentor capability", () => {
  const auth: UserAuthorizationResult = {
    isAuthorized: true,
    isStudent: true,
    isStaff: true,
    cohortMemberships: [
      {
        id: "m-stu",
        cohort_id: "c-live",
        status: "active",
        academic_year: 2026,
      },
    ],
    activeRoles: [
      {
        id: "r-men",
        role: "mentor",
        scope_type: "pod",
        scope_id: "pod-101",
      },
    ],
  };

  const nav = resolveNavigation(auth);

  // Student baseline intact
  const primaryHrefs = nav.primaryItems.map((i) => i.href);
  assert.deepStrictEqual(primaryHrefs, [
    "/app",
    "/app/roadmap",
    "/app/missions",
    "/app/sessions",
    "/onboarding",
    "/app/pod",
    "/app/projects",
    "/app/assessments",
    "/work/assessments/review",
    "/app/issues",
    "/app/contributions",
    "/app/portfolio",
    "/app/recognition",
    "/rewards",
    "/support",
    "/notifications",
    "/settings/profile",
  ]);

  // Capabilities (serializable booleans)
  assert.strictEqual(nav.capabilities.canAccessMentor, true);
  assert.strictEqual(nav.capabilities.hasGlobalAdmin, false);

  // Server-side scoped authorization
  assert.strictEqual(hasMentorScope(auth, "pod-101"), true);
  assert.strictEqual(hasMentorScope(auth, "pod-999"), false);
  // Role badge is additive
  assert.strictEqual(nav.roleBadge.label, "Student + Mentor");
});

// ---------------------------------------------------------------------------
// 7. Student + Cohort Lead (Additive Multi-Role)
// ---------------------------------------------------------------------------
test("Test 7: Student + Cohort Lead retains student navigation and receives scoped cohort admin", () => {
  const auth: UserAuthorizationResult = {
    isAuthorized: true,
    isStudent: true,
    isStaff: true,
    cohortMemberships: [
      {
        id: "m-lead-student",
        cohort_id: "c-live",
        status: "active",
        academic_year: 2026,
      },
    ],
    activeRoles: [
      {
        id: "r-lead",
        role: "curriculum_lead",
        scope_type: "cohort",
        scope_id: "c-live",
      },
    ],
  };

  const nav = resolveNavigation(auth);

  // Primary navigation: Student baseline
  const primaryHrefs = nav.primaryItems.map((i) => i.href);
  assert.deepStrictEqual(primaryHrefs, [
    "/app",
    "/app/roadmap",
    "/app/missions",
    "/app/sessions",
    "/onboarding",
    "/app/pod",
    "/app/projects",
    "/app/assessments",
    "/work/assessments/review",
    "/work/assessments",
    "/app/issues",
    "/app/contributions",
    "/app/portfolio",
    "/app/recognition",
    "/rewards",
    "/support",
    "/notifications",
    "/settings/profile",
  ]);

  // Admin desks grouped: has Approvals, Cohorts, Placements, and Pod Blockers, but NOT global Admin Desks
  const adminHrefs = nav.adminWorkspaceItems.map((i) => i.href);
  assert.deepStrictEqual(adminHrefs, [
    "/approvals",
    "/settings/cohorts",
    "/work/placements",
    "/work/pod-blockers",
  ]);
  assert(!adminHrefs.includes("/settings/roles"));

  // Scope enforcement
  assert.strictEqual(nav.capabilities.canAccessCohortLead, true);
  assert.strictEqual(canAccessCohortAdmin(auth, "c-live"), true);
  assert.strictEqual(canAccessCohortAdmin(auth, "c-other"), false);

  // Role badge is additive
  assert.strictEqual(nav.roleBadge.label, "Student + Cohort Lead");
});

// ---------------------------------------------------------------------------
// 8. Student + Admin + Mentor (Multiple Simultaneous Staff Roles)
// ---------------------------------------------------------------------------
test("Test 8: Student + Admin + Mentor represents multiple additive roles cleanly", () => {
  const auth: UserAuthorizationResult = {
    isAuthorized: true,
    isStudent: true,
    isStaff: true,
    cohortMemberships: [
      {
        id: "m-multi",
        cohort_id: "c-live",
        status: "active",
        academic_year: 2026,
      },
    ],
    activeRoles: [
      {
        id: "r-adm",
        role: "platform_admin",
        scope_type: "global",
        scope_id: null,
      },
      {
        id: "r-men",
        role: "mentor",
        scope_type: "pod",
        scope_id: "pod-1",
      },
    ],
  };

  const nav = resolveNavigation(auth);

  // Primary navigation remains student baseline
  const primaryHrefs = nav.primaryItems.map((i) => i.href);
  assert.deepStrictEqual(primaryHrefs, [
    "/app",
    "/app/roadmap",
    "/app/missions",
    "/app/sessions",
    "/onboarding",
    "/app/pod",
    "/app/projects",
    "/app/assessments",
    "/work/assessments/review",
    "/app/issues",
    "/app/contributions",
    "/app/portfolio",
    "/app/recognition",
    "/rewards",
    "/support",
    "/notifications",
    "/settings/profile",
  ]);

  // Admin items grouped
  const adminHrefs = nav.adminWorkspaceItems.map((i) => i.href);
  assert.deepStrictEqual(adminHrefs, [
    "/approvals",
    "/settings/cohorts",
    "/work/placements",
    "/work/pod-blockers",
    "/work/support",
    "/settings/roles",
  ]);

  // Additive role badge
  assert.strictEqual(nav.roleBadge.label, "Student + Admin + Mentor");
});

// ---------------------------------------------------------------------------
// 9. All Roles Combined: Student + Admin + Mentor + Cohort Lead
// ---------------------------------------------------------------------------
test("Test 9: All roles combined retains student baseline and reflects all additive capabilities", () => {
  const auth: UserAuthorizationResult = {
    isAuthorized: true,
    isStudent: true,
    isStaff: true,
    cohortMemberships: [
      {
        id: "m-all",
        cohort_id: "c-live",
        status: "active",
        academic_year: 2026,
      },
    ],
    activeRoles: [
      {
        id: "r-adm",
        role: "platform_admin",
        scope_type: "global",
        scope_id: null,
      },
      {
        id: "r-lead",
        role: "curriculum_lead",
        scope_type: "cohort",
        scope_id: "c-live",
      },
      {
        id: "r-men",
        role: "mentor",
        scope_type: "pod",
        scope_id: "pod-1",
      },
    ],
  };

  const nav = resolveNavigation(auth);

  // Student baseline never displaced
  const primaryHrefs = nav.primaryItems.map((i) => i.href);
  assert.deepStrictEqual(primaryHrefs, [
    "/app",
    "/app/roadmap",
    "/app/missions",
    "/app/sessions",
    "/onboarding",
    "/app/pod",
    "/app/projects",
    "/app/assessments",
    "/work/assessments/review",
    "/work/assessments",
    "/app/issues",
    "/app/contributions",
    "/app/portfolio",
    "/app/recognition",
    "/rewards",
    "/support",
    "/notifications",
    "/settings/profile",
  ]);

  // Admin workspace items
  const adminHrefs = nav.adminWorkspaceItems.map((i) => i.href);
  assert.deepStrictEqual(adminHrefs, [
    "/approvals",
    "/settings/cohorts",
    "/work/placements",
    "/work/pod-blockers",
    "/work/support",
    "/settings/roles",
  ]);

  assert.strictEqual(
    nav.roleBadge.label,
    "Student + Admin + Cohort Lead + Mentor",
  );
});

// ---------------------------------------------------------------------------
// 10. Paused Student with Additional Staff Roles
// ---------------------------------------------------------------------------
test("Test 10: Paused student + Admin retains Onboarding in primary navigation", () => {
  const auth: UserAuthorizationResult = {
    isAuthorized: true,
    isStudent: true,
    isStaff: true,
    cohortMemberships: [
      {
        id: "m-paused",
        cohort_id: "c-live",
        status: "paused",
        academic_year: 2026,
      },
    ],
    activeRoles: [
      {
        id: "r-adm",
        role: "platform_admin",
        scope_type: "global",
        scope_id: null,
      },
    ],
  };

  const nav = resolveNavigation(auth);

  assert.strictEqual(nav.capabilities.isEnrolledStudent, true);
  const primaryHrefs = nav.primaryItems.map((i) => i.href);
  assert(
    primaryHrefs.includes("/onboarding"),
    "Paused student with staff role still has Onboarding in primary navigation",
  );
  assert(
    nav.adminWorkspaceItems.some((i) => i.href === "/settings/roles"),
    "Admin desks present in grouped admin workspace",
  );
  assert.strictEqual(nav.roleBadge.label, "Student + Admin");
});

// ---------------------------------------------------------------------------
// 11. Scoped Peer Mentor (Non-Student, Pure Staff)
// ---------------------------------------------------------------------------
test("Test 11: Scoped Peer Mentor (Non-Student) does not see Rewards or Admin Desks", () => {
  const auth: UserAuthorizationResult = {
    isAuthorized: true,
    isStudent: false,
    isStaff: true,
    cohortMemberships: [],
    activeRoles: [
      {
        id: "r-pure-mentor",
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
  assert.strictEqual(nav.capabilities.canAccessMentor, true);
  assert.strictEqual(hasMentorScope(auth, "pod-99"), true);
  assert.strictEqual(hasMentorScope(auth, "pod-other"), false);

  const primaryHrefs = nav.primaryItems.map((i) => i.href);
  assert.deepStrictEqual(primaryHrefs, [
    "/welcome",
    "/work/assessments/review",
    "/notifications",
    "/settings/profile",
  ]);
  const adminHrefs = nav.adminWorkspaceItems.map((i) => i.href);
  assert.deepStrictEqual(adminHrefs, ["/work/pod-blockers"]);
  assert.strictEqual(nav.roleBadge.label, "Staff · Mentor");
});

// ---------------------------------------------------------------------------
// 12. Desktop & Mobile Navigation Invariants
// ---------------------------------------------------------------------------
test("Test 12: Additive navigation model exposes identical structure for desktop and mobile", () => {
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
        id: "r-gov",
        role: "governance",
        scope_type: "global",
        scope_id: null,
      },
    ],
  };

  const nav = resolveNavigation(auth);

  // Both desktop and mobile rely on primaryItems and adminWorkspaceItems
  assert(nav.primaryItems.length > 0, "Primary items must not be empty");
  assert(
    nav.adminWorkspaceItems.length > 0,
    "Admin items must be present for governance staff",
  );

  // Ensure no student route is placed inside adminWorkspaceItems
  const adminHrefs = nav.adminWorkspaceItems.map((i) => i.href);
  assert(!adminHrefs.includes("/onboarding"));
  assert(!adminHrefs.includes("/welcome"));

  // Ensure no admin route is flattened into primaryItems
  const primaryHrefs = nav.primaryItems.map((i) => i.href);
  assert(!primaryHrefs.includes("/settings/roles"));
  assert(!primaryHrefs.includes("/settings/cohorts"));
  assert(!primaryHrefs.includes("/approvals"));
});

// ---------------------------------------------------------------------------
// 13. Mentor Capability vs Scoped Access (Fix 1 Verification)
// ---------------------------------------------------------------------------
test("Test 13: Mentor Capability vs Scoped Access semantics", () => {
  // A: Pod-scoped mentor
  const podMentorAuth: UserAuthorizationResult = {
    isAuthorized: true,
    isStudent: true,
    isStaff: true,
    cohortMemberships: [
      {
        id: "m-1",
        cohort_id: "cohort-alpha",
        status: "active",
        academic_year: 2026,
      },
    ],
    activeRoles: [
      { id: "r-pm", role: "mentor", scope_type: "pod", scope_id: "pod-10" },
    ],
  };

  // 1. General capability check
  assert.strictEqual(
    hasMentorCapability(podMentorAuth),
    true,
    "Pod mentor has mentor capability",
  );
  assert.strictEqual(
    canAccessMentor(podMentorAuth),
    true,
    "Unscoped canAccessMentor checks capability",
  );

  // 2. Specific pod scope check
  assert.strictEqual(
    hasMentorScope(podMentorAuth, "pod-10"),
    true,
    "hasMentorScope succeeds for assigned pod-10",
  );
  assert.strictEqual(
    hasMentorScope(podMentorAuth, "pod-99"),
    false,
    "hasMentorScope fails for foreign pod-99",
  );

  // 3. Specific cohort scope check (pod mentor does not hold cohort-wide scope)
  assert.strictEqual(
    hasMentorScope(podMentorAuth, undefined, "cohort-alpha"),
    false,
    "Pod mentor does not hold cohort-wide mentor scope without podId",
  );

  // 4. Pod-Cohort combination
  assert.strictEqual(
    hasMentorScope(podMentorAuth, "pod-10", "cohort-alpha"),
    true,
    "hasMentorScope succeeds for matching pod-10 within cohort",
  );
  assert.strictEqual(
    hasMentorScope(podMentorAuth, "pod-99", "cohort-alpha"),
    false,
    "hasMentorScope fails when pod-99 does not match user's grant",
  );

  // 4b. Edge Case: Matching Pod (pod-10) with Mismatched Cohort (cohort-beta)
  assert.strictEqual(
    hasMentorScope(podMentorAuth, "pod-10", "cohort-beta"),
    true,
    "hasMentorScope succeeds for matching pod-10 even with mismatched cohort-beta (disjunctive scope matching DB private.user_has_role)",
  );

  // 5. Fail-closed guard: Unscoped hasMentorScope check fails for scoped mentor
  assert.strictEqual(
    hasMentorScope(podMentorAuth),
    false,
    "Calling hasMentorScope() without scope fails closed for scoped mentor",
  );

  // B: Cohort-scoped mentor
  const cohortMentorAuth: UserAuthorizationResult = {
    isAuthorized: true,
    isStudent: false,
    isStaff: true,
    cohortMemberships: [],
    activeRoles: [
      {
        id: "r-cm",
        role: "mentor",
        scope_type: "cohort",
        scope_id: "cohort-beta",
      },
    ],
  };

  assert.strictEqual(
    hasMentorScope(cohortMentorAuth, undefined, "cohort-beta"),
    true,
    "Cohort mentor has scope for assigned cohort-beta",
  );
  assert.strictEqual(
    hasMentorScope(cohortMentorAuth, undefined, "cohort-gamma"),
    false,
    "Cohort mentor lacks scope for foreign cohort-gamma",
  );
  assert.strictEqual(
    hasMentorScope(cohortMentorAuth, "pod-any", "cohort-beta"),
    true,
    "Cohort mentor oversees pods within assigned cohort-beta",
  );
  assert.strictEqual(
    hasMentorScope(cohortMentorAuth),
    false,
    "Unscoped hasMentorScope fails closed for cohort-scoped mentor",
  );

  // C: Global mentor
  const globalMentorAuth: UserAuthorizationResult = {
    isAuthorized: true,
    isStudent: false,
    isStaff: true,
    cohortMemberships: [],
    activeRoles: [
      { id: "r-gm", role: "mentor", scope_type: "global", scope_id: null },
    ],
  };

  assert.strictEqual(
    hasMentorScope(globalMentorAuth),
    true,
    "Global mentor satisfies unscoped check",
  );
  assert.strictEqual(
    hasMentorScope(globalMentorAuth, "pod-x"),
    true,
    "Global mentor satisfies any pod",
  );
  assert.strictEqual(
    hasMentorScope(globalMentorAuth, undefined, "cohort-x"),
    true,
    "Global mentor satisfies any cohort",
  );
});

// ---------------------------------------------------------------------------
// 14. Mobile Navigation Drawer Structural Parity & Section Isolation (Fix 3 Verification)
// ---------------------------------------------------------------------------
test("Test 14: Mobile Navigation Drawer Structural Parity & Section Isolation", () => {
  // Case A: Pure enrolled student
  const studentAuth: UserAuthorizationResult = {
    isAuthorized: true,
    isStudent: true,
    isStaff: false,
    cohortMemberships: [
      { id: "m-st", cohort_id: "c-1", status: "active", academic_year: 2026 },
    ],
    activeRoles: [],
  };
  const studentNav = resolveNavigation(studentAuth);
  const studentMobile = resolveMobileNavigationStructure(studentNav);

  assert.strictEqual(
    studentMobile.hasAdministrationSection,
    false,
    "Pure student mobile drawer does NOT render Administration section",
  );
  assert.strictEqual(
    studentMobile.administrationLinks.length,
    0,
    "Pure student mobile drawer has 0 administration links",
  );
  const studentHrefs = studentMobile.baselineLinks.map((i) => i.href);
  assert(studentHrefs.includes("/app"), "Student mobile has /app");
  assert(
    studentHrefs.includes("/onboarding"),
    "Student mobile has /onboarding",
  );
  assert(
    studentHrefs.includes("/app/issues"),
    "Student mobile drawer has /app/issues",
  );
  assert(
    studentHrefs.includes("/app/contributions"),
    "Student mobile drawer has /app/contributions",
  );
  assert(studentHrefs.includes("/rewards"), "Student mobile has /rewards");
  assert(
    studentHrefs.includes("/settings/profile"),
    "Student mobile has /settings/profile",
  );

  // Case B: Student + Platform Admin
  const studentAdminAuth: UserAuthorizationResult = {
    isAuthorized: true,
    isStudent: true,
    isStaff: true,
    cohortMemberships: [
      { id: "m-sta", cohort_id: "c-1", status: "active", academic_year: 2026 },
    ],
    activeRoles: [
      {
        id: "r-pa",
        role: "platform_admin",
        scope_type: "global",
        scope_id: null,
      },
    ],
  };
  const studentAdminNav = resolveNavigation(studentAdminAuth);
  const studentAdminMobile = resolveMobileNavigationStructure(studentAdminNav);

  assert.strictEqual(
    studentAdminMobile.hasAdministrationSection,
    true,
    "Student + Admin mobile drawer renders Administration section",
  );
  // Student links retained in baseline section
  const saBaselineHrefs = studentAdminMobile.baselineLinks.map((i) => i.href);
  assert(
    saBaselineHrefs.includes("/app"),
    "Student+Admin retains /app in baseline",
  );
  assert(
    saBaselineHrefs.includes("/onboarding"),
    "Student+Admin retains /onboarding in baseline",
  );
  assert(
    saBaselineHrefs.includes("/rewards"),
    "Student+Admin retains /rewards in baseline",
  );
  assert(
    saBaselineHrefs.includes("/settings/profile"),
    "Student+Admin retains /settings/profile in baseline",
  );

  // Admin links isolated in Administration section
  const saAdminHrefs = studentAdminMobile.administrationLinks.map(
    (i) => i.href,
  );
  assert(
    saAdminHrefs.includes("/approvals"),
    "Student+Admin has /approvals in admin section",
  );
  assert(
    saAdminHrefs.includes("/settings/cohorts"),
    "Student+Admin has /settings/cohorts in admin section",
  );
  assert(
    saAdminHrefs.includes("/settings/roles"),
    "Student+Admin has /settings/roles in admin section",
  );
  assert(
    !saAdminHrefs.includes("/onboarding"),
    "Admin section never contains student routes",
  );

  // Case C: Pure Admin (Non-student)
  const pureAdminAuth: UserAuthorizationResult = {
    isAuthorized: true,
    isStudent: false,
    isStaff: true,
    cohortMemberships: [],
    activeRoles: [
      {
        id: "r-pa-only",
        role: "platform_admin",
        scope_type: "global",
        scope_id: null,
      },
    ],
  };
  const pureAdminNav = resolveNavigation(pureAdminAuth);
  const pureAdminMobile = resolveMobileNavigationStructure(pureAdminNav);

  assert.strictEqual(pureAdminMobile.hasAdministrationSection, true);
  const paBaselineHrefs = pureAdminMobile.baselineLinks.map((i) => i.href);
  assert(
    !paBaselineHrefs.includes("/onboarding"),
    "Non-student pure admin does not have /onboarding",
  );
  assert(
    pureAdminMobile.administrationLinks.length > 0,
    "Pure admin has admin links in drawer",
  );
});

// ---------------------------------------------------------------------------
// 15. Deterministic Staff-Only Role Badge for Multi-Role Users (Fix 4 Verification)
// ---------------------------------------------------------------------------
test("Test 15: Deterministic Staff-Only Role Badge for Multi-Role Users", () => {
  // Order 1: track_lead then curriculum_lead
  const multiStaffAuth1: UserAuthorizationResult = {
    isAuthorized: true,
    isStudent: false,
    isStaff: true,
    cohortMemberships: [],
    activeRoles: [
      { id: "r-1", role: "track_lead", scope_type: "cohort", scope_id: "c-1" },
      {
        id: "r-2",
        role: "curriculum_lead",
        scope_type: "cohort",
        scope_id: "c-1",
      },
    ],
  };

  // Order 2: reversed (curriculum_lead then track_lead)
  const multiStaffAuth2: UserAuthorizationResult = {
    isAuthorized: true,
    isStudent: false,
    isStaff: true,
    cohortMemberships: [],
    activeRoles: [
      {
        id: "r-2",
        role: "curriculum_lead",
        scope_type: "cohort",
        scope_id: "c-1",
      },
      { id: "r-1", role: "track_lead", scope_type: "cohort", scope_id: "c-1" },
    ],
  };

  const nav1 = resolveNavigation(multiStaffAuth1);
  const nav2 = resolveNavigation(multiStaffAuth2);

  // Both permutations must yield the exact same deterministic label
  assert.strictEqual(
    nav1.roleBadge.label,
    "Staff · Cohort Lead + Track Lead",
    "Staff with Curriculum Lead and Track Lead receives deterministic label",
  );
  assert.strictEqual(
    nav2.roleBadge.label,
    nav1.roleBadge.label,
    "Array ordering in activeRoles does not change staff role badge label",
  );

  // Combination with Finance Lead + Rewards Custodian
  const financeRewardsAuth: UserAuthorizationResult = {
    isAuthorized: true,
    isStudent: false,
    isStaff: true,
    cohortMemberships: [],
    activeRoles: [
      {
        id: "r-rc",
        role: "rewards_custodian",
        scope_type: "cohort",
        scope_id: "c-1",
      },
      {
        id: "r-fl",
        role: "finance_lead",
        scope_type: "global",
        scope_id: null,
      },
    ],
  };
  const frNav = resolveNavigation(financeRewardsAuth);
  assert.strictEqual(
    frNav.roleBadge.label,
    "Staff · Finance Lead + Rewards Custodian",
    "Finance Lead is prioritized before Rewards Custodian deterministically",
  );
});

// ---------------------------------------------------------------------------
// 16. Scoped Approvals Access Navigation Invariant (Fix 2 Verification)
// ---------------------------------------------------------------------------
test("Test 16: Scoped Approvals Access Navigation Invariant", () => {
  // Scoped Curriculum Lead has approvals navigation visibility
  const scopedLeadAuth: UserAuthorizationResult = {
    isAuthorized: true,
    isStudent: false,
    isStaff: true,
    cohortMemberships: [],
    activeRoles: [
      {
        id: "r-cl",
        role: "curriculum_lead",
        scope_type: "cohort",
        scope_id: "cohort-live",
      },
    ],
  };
  assert.strictEqual(
    hasApprovalsAccess(scopedLeadAuth),
    true,
    "Scoped curriculum lead has navigation entry to approvals desk",
  );

  // Peer Mentor does NOT have approvals navigation entry
  const peerMentorAuth: UserAuthorizationResult = {
    isAuthorized: true,
    isStudent: false,
    isStaff: true,
    cohortMemberships: [],
    activeRoles: [
      { id: "r-pm", role: "mentor", scope_type: "pod", scope_id: "pod-1" },
    ],
  };
  assert.strictEqual(
    hasApprovalsAccess(peerMentorAuth),
    false,
    "Peer mentor does not have approvals desk in navigation",
  );
});

// ---------------------------------------------------------------------------
// 17. Client Component Boundary Serialization Invariant
// ---------------------------------------------------------------------------
test("Test 17: NavigationModel is 100% JSON-serializable across Server->Client boundary without functions", () => {
  const multiRoleAuth: UserAuthorizationResult = {
    isAuthorized: true,
    isStudent: true,
    isStaff: true,
    cohortMemberships: [
      {
        id: "m-1",
        cohort_id: "c-1",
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
      {
        id: "r-mentor",
        role: "mentor",
        scope_type: "pod",
        scope_id: "pod-1",
      },
    ],
  };

  const nav = resolveNavigation(multiRoleAuth);

  // Recursively verify that NO function exists anywhere in the navigationModel
  function assertNoFunctions(value: unknown, path = "nav"): void {
    if (typeof value === "function") {
      throw new Error(
        `Serialization violation: non-serializable function found at ${path}`,
      );
    }
    if (value && typeof value === "object") {
      for (const [k, v] of Object.entries(value)) {
        assertNoFunctions(v, `${path}.${k}`);
      }
    }
  }

  assertNoFunctions(nav);

  // Verify round-trip JSON serialization
  const serialized = JSON.stringify(nav);
  const parsed = JSON.parse(serialized);
  assert.deepStrictEqual(
    parsed,
    nav,
    "NavigationModel survives JSON round-trip identically",
  );
});
console.log(
  `\n=== ADDITIVE NAVIGATION TEST RESULTS: ${passed} PASSED, ${failed} FAILED ===`,
);
if (failed > 0) process.exit(1);
