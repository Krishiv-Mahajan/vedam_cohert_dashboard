import assert from "node:assert";
import { canManagePlacements } from "../../administration/utils/admin-authorization";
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

console.log("=== STARTING F08 / W02 PLACEMENT MANAGER TESTS ===");

const MOCK_COHORT_ID = "11111111-1111-1111-1111-111111111111";
const OTHER_COHORT_ID = "22222222-2222-2222-2222-222222222222";

test("Test 1: Global Platform Admin is authorized to manage placements", () => {
  const auth: UserAuthorizationResult = {
    isAuthorized: true,
    isStaff: true,
    isStudent: false,
    cohortMemberships: [],
    activeRoles: [
      {
        id: "r-1",
        role: "platform_admin",
        scope_type: "global",
        scope_id: null,
      },
    ],
  };

  assert.strictEqual(canManagePlacements(auth, MOCK_COHORT_ID), true);
  assert.strictEqual(canManagePlacements(auth), true);
});

test("Test 2: Global Governance is authorized to manage placements", () => {
  const auth: UserAuthorizationResult = {
    isAuthorized: true,
    isStaff: true,
    isStudent: false,
    cohortMemberships: [],
    activeRoles: [
      {
        id: "r-2",
        role: "governance",
        scope_type: "global",
        scope_id: null,
      },
    ],
  };

  assert.strictEqual(canManagePlacements(auth, MOCK_COHORT_ID), true);
});

test("Test 3: Cohort-scoped Curriculum Lead is authorized only for assigned cohort", () => {
  const auth: UserAuthorizationResult = {
    isAuthorized: true,
    isStaff: true,
    isStudent: false,
    cohortMemberships: [],
    activeRoles: [
      {
        id: "r-3",
        role: "curriculum_lead",
        scope_type: "cohort",
        scope_id: MOCK_COHORT_ID,
      },
    ],
  };

  assert.strictEqual(canManagePlacements(auth, MOCK_COHORT_ID), true);
  assert.strictEqual(canManagePlacements(auth, OTHER_COHORT_ID), false);
  assert.strictEqual(canManagePlacements(auth), true); // general desk index check
});

test("Test 4: Scoped Track Lead is authorized for placement management", () => {
  const auth: UserAuthorizationResult = {
    isAuthorized: true,
    isStaff: true,
    isStudent: false,
    cohortMemberships: [],
    activeRoles: [
      {
        id: "r-4",
        role: "track_lead",
        scope_type: "track",
        scope_id: "track-web",
      },
    ],
  };

  assert.strictEqual(canManagePlacements(auth, MOCK_COHORT_ID), true);
});

test("Test 5: Students and Applicants are strictly denied placement management (403)", () => {
  const studentAuth: UserAuthorizationResult = {
    isAuthorized: true,
    isStaff: false,
    isStudent: true,
    cohortMemberships: [
      {
        id: "m-1",
        cohort_id: MOCK_COHORT_ID,
        status: "active",
        academic_year: 2,
      },
    ],
    activeRoles: [],
  };

  assert.strictEqual(canManagePlacements(studentAuth, MOCK_COHORT_ID), false);

  const unauthAuth: UserAuthorizationResult = {
    isAuthorized: false,
    isStaff: false,
    isStudent: false,
    cohortMemberships: [],
    activeRoles: [],
  };

  assert.strictEqual(canManagePlacements(unauthAuth, MOCK_COHORT_ID), false);
});

test("Test 6: Pure Mentor without track lead or admin role cannot access W02 placement desk", () => {
  const mentorAuth: UserAuthorizationResult = {
    isAuthorized: true,
    isStaff: true,
    isStudent: false,
    cohortMemberships: [],
    activeRoles: [
      {
        id: "r-5",
        role: "mentor",
        scope_type: "pod",
        scope_id: "pod-1",
      },
    ],
  };

  assert.strictEqual(canManagePlacements(mentorAuth, MOCK_COHORT_ID), false);
});

console.log(`=== F08 / W02 TESTS: ${passed} PASSED, ${failed} FAILED ===`);
if (failed > 0) {
  process.exit(1);
}
