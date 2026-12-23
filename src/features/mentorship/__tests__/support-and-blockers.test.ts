import assert from "node:assert";
import { canManageSupport } from "../../administration/utils/admin-authorization";
import { canTransitionBlockerStatus } from "../types/blockers";
import type { UserAuthorizationResult } from "../../identity/queries/get-user-authorization";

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

console.log("=== STARTING F09 & F10 SUPPORT ISOLATION & BLOCKER TESTS ===");

// ---------------------------------------------------------------------------
// 1. W14 Confidential Support Desk Role Isolation (canManageSupport)
// ---------------------------------------------------------------------------

test("Test 1: Global Governance officer is authorized for W14 Support Desk", () => {
  const auth: UserAuthorizationResult = {
    isAuthorized: true,
    isStaff: true,
    isStudent: false,
    cohortMemberships: [],
    activeRoles: [
      {
        id: "r-gov",
        role: "governance",
        scope_type: "global",
        scope_id: null,
      },
    ],
  };
  assert.strictEqual(canManageSupport(auth), true);
});

test("Test 2: Global Platform Admin is authorized for W14 Support Desk", () => {
  const auth: UserAuthorizationResult = {
    isAuthorized: true,
    isStaff: true,
    isStudent: false,
    cohortMemberships: [],
    activeRoles: [
      {
        id: "r-sys",
        role: "platform_admin",
        scope_type: "global",
        scope_id: null,
      },
    ],
  };
  assert.strictEqual(canManageSupport(auth), true);
});

test("Test 3: Pod Mentor (MEN) is strictly denied W14 Confidential Support Desk", () => {
  const auth: UserAuthorizationResult = {
    isAuthorized: true,
    isStaff: true,
    isStudent: false,
    cohortMemberships: [],
    activeRoles: [
      {
        id: "r-men",
        role: "mentor",
        scope_type: "pod",
        scope_id: "pod-1",
      },
    ],
  };
  assert.strictEqual(canManageSupport(auth), false);
});

test("Test 4: Track Lead (TRL) is strictly denied W14 Confidential Support Desk", () => {
  const auth: UserAuthorizationResult = {
    isAuthorized: true,
    isStaff: true,
    isStudent: false,
    cohortMemberships: [],
    activeRoles: [
      {
        id: "r-trl",
        role: "track_lead",
        scope_type: "global",
        scope_id: null,
      },
    ],
  };
  assert.strictEqual(canManageSupport(auth), false);
});

test("Test 5: Curriculum Lead (CUR) and Students (STU) are strictly denied W14", () => {
  const curAuth: UserAuthorizationResult = {
    isAuthorized: true,
    isStaff: true,
    isStudent: false,
    cohortMemberships: [],
    activeRoles: [
      {
        id: "r-cur",
        role: "curriculum_lead",
        scope_type: "global",
        scope_id: null,
      },
    ],
  };
  assert.strictEqual(canManageSupport(curAuth), false);

  const studentAuth: UserAuthorizationResult = {
    isAuthorized: true,
    isStaff: false,
    isStudent: true,
    cohortMemberships: [
      {
        id: "m-1",
        cohort_id: "c-1",
        status: "active",
        academic_year: 1,
      },
    ],
    activeRoles: [],
  };
  assert.strictEqual(canManageSupport(studentAuth), false);
});

// ---------------------------------------------------------------------------
// 2. F09 Blocker State Transitions (canTransitionBlockerStatus)
// ---------------------------------------------------------------------------

test("Test 6: Learners can confirm closure on open/resolved blockers only", () => {
  assert.strictEqual(
    canTransitionBlockerStatus("learner", "open", "closed"),
    true,
  );
  assert.strictEqual(
    canTransitionBlockerStatus("learner", "resolved", "closed"),
    true,
  );
  assert.strictEqual(
    canTransitionBlockerStatus("learner", "open", "escalated"),
    false,
  );
  assert.strictEqual(
    canTransitionBlockerStatus("learner", "open", "in_progress"),
    false,
  );
  assert.strictEqual(
    canTransitionBlockerStatus("learner", "closed", "closed"),
    false,
  );
});

test("Test 7: Pod staff can transition blockers to in_progress, resolved, or escalated", () => {
  assert.strictEqual(
    canTransitionBlockerStatus("staff", "open", "in_progress"),
    true,
  );
  assert.strictEqual(
    canTransitionBlockerStatus("staff", "in_progress", "resolved"),
    true,
  );
  assert.strictEqual(
    canTransitionBlockerStatus("staff", "in_progress", "escalated"),
    true,
  );
  assert.strictEqual(
    canTransitionBlockerStatus("staff", "closed", "open"),
    false,
  );
});

console.log(`=== F09 & F10 TESTS: ${passed} PASSED, ${failed} FAILED ===`);
if (failed > 0) {
  process.exit(1);
}
