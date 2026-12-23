import assert from "node:assert/strict";
import type { UserAuthorizationResult } from "@/features/identity/queries/get-user-authorization";
import {
  canAccessAssessmentReview,
  getAssessmentRubricScope,
  getStaffAssessmentsAccess,
} from "../assessments/assessment-access";

let passed = 0;
let failed = 0;

function test(name: string, fn: () => void) {
  try {
    fn();
    console.log(`PASS: ${name}`);
    passed++;
  } catch (err) {
    console.error(`FAIL: ${name}`);
    console.error(err);
    failed++;
  }
}

function auth(
  overrides: Partial<UserAuthorizationResult> = {},
): UserAuthorizationResult {
  return {
    isAuthorized: true,
    isStudent: false,
    isStaff: false,
    cohortMemberships: [],
    activeRoles: [],
    ...overrides,
  };
}

test("denies students and alumni from both /work/assessments and review", () => {
  for (const status of ["active", "paused", "graduated"] as const) {
    const caller = auth({
      isStudent: true,
      cohortMemberships: [
        { id: "m1", cohort_id: "c1", status, academic_year: 1 },
      ],
    });
    assert.equal(getStaffAssessmentsAccess(caller), "deny");
    assert.equal(canAccessAssessmentReview(caller), false);
    assert.deepEqual(getAssessmentRubricScope(caller), {
      global: false,
      allowed: [],
    });
  }
});

test("denies contribution-only roles (scorer, verification_lead, appeals_panel)", () => {
  for (const role of [
    "scorer",
    "verification_lead",
    "appeals_panel",
  ] as const) {
    const caller = auth({
      isStaff: true,
      activeRoles: [{ id: "r1", role, scope_type: "cohort", scope_id: "c1" }],
    });
    assert.equal(getStaffAssessmentsAccess(caller), "deny", role);
    assert.equal(canAccessAssessmentReview(caller), false, role);
  }
});

test("routes mentor.qa persona (mentor + scorer + verification_lead + appeals_panel) to /work/assessments/review", () => {
  const mentorQa = auth({
    isStaff: true,
    activeRoles: [
      { id: "r1", role: "mentor", scope_type: "pod", scope_id: "pod-1" },
      { id: "r2", role: "scorer", scope_type: "global", scope_id: null },
      {
        id: "r3",
        role: "verification_lead",
        scope_type: "global",
        scope_id: null,
      },
      { id: "r4", role: "appeals_panel", scope_type: "global", scope_id: null },
    ],
  });
  assert.equal(getStaffAssessmentsAccess(mentorQa), "review");
  assert.equal(canAccessAssessmentReview(mentorQa), true);
  assert.deepEqual(getAssessmentRubricScope(mentorQa), {
    global: false,
    allowed: [],
  });
});

test("routes track_lead and technical_lead without lead/governance grant to review", () => {
  for (const role of ["track_lead", "technical_lead"] as const) {
    const caller = auth({
      isStaff: true,
      activeRoles: [{ id: "r1", role, scope_type: "cohort", scope_id: "c1" }],
    });
    assert.equal(getStaffAssessmentsAccess(caller), "review", role);
    assert.equal(canAccessAssessmentReview(caller), true, role);
  }
});

test("allows curriculum_lead and governance with global or cohort scope", () => {
  for (const role of ["curriculum_lead", "governance"] as const) {
    const globalCaller = auth({
      isStaff: true,
      activeRoles: [{ id: "r1", role, scope_type: "global", scope_id: null }],
    });
    assert.equal(getStaffAssessmentsAccess(globalCaller), "allow", role);
    assert.deepEqual(getAssessmentRubricScope(globalCaller), {
      global: true,
      allowed: [],
    });

    const cohortCaller = auth({
      isStaff: true,
      activeRoles: [{ id: "r2", role, scope_type: "cohort", scope_id: "c1" }],
    });
    assert.equal(getStaffAssessmentsAccess(cohortCaller), "allow", role);
    assert.deepEqual(getAssessmentRubricScope(cohortCaller), {
      global: false,
      allowed: ["c1"],
    });
  }
});

test("does not grant rubric authoring for cohort scope missing scope_id or non-cohort scope", () => {
  const missingId = auth({
    isStaff: true,
    activeRoles: [
      {
        id: "r1",
        role: "curriculum_lead",
        scope_type: "cohort",
        scope_id: null,
      },
    ],
  });
  assert.equal(getStaffAssessmentsAccess(missingId), "review");
  assert.deepEqual(getAssessmentRubricScope(missingId), {
    global: false,
    allowed: [],
  });

  const trackScoped = auth({
    isStaff: true,
    activeRoles: [
      {
        id: "r2",
        role: "governance",
        scope_type: "track",
        scope_id: "track-1",
      },
    ],
  });
  assert.equal(getStaffAssessmentsAccess(trackScoped), "review");
  assert.deepEqual(getAssessmentRubricScope(trackScoped), {
    global: false,
    allowed: [],
  });
});

test("fails closed when authorization lookup returns an error", () => {
  const errored = auth({
    isStaff: true,
    activeRoles: [
      {
        id: "r1",
        role: "curriculum_lead",
        scope_type: "global",
        scope_id: null,
      },
      { id: "r2", role: "mentor", scope_type: "cohort", scope_id: "c1" },
    ],
    error: "Authorization could not be verified.",
  });
  assert.equal(getStaffAssessmentsAccess(errored), "deny");
  assert.equal(canAccessAssessmentReview(errored), false);
  assert.deepEqual(getAssessmentRubricScope(errored), {
    global: false,
    allowed: [],
  });
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
