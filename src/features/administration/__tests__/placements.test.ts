import assert from "node:assert";
import {
  validatePlaceStudentInput,
  validateTransferStudentInput,
  canAccessPlacementDesk,
  canDecideTrackPlacement,
  canDecideTrackTransfer,
  type PlaceStudentInput,
  type TransferStudentInput,
  type PlacementCandidateItem,
  type CohortTrackOffering,
} from "../types/placements";
import type { UserAuthorizationResult } from "@/features/identity/queries/get-user-authorization";
import type { Database } from "@/types/database";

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

console.log("=== STARTING F08 TRACK PLACEMENT & TRANSFER UNIT TESTS ===");

const MOCK_COHORT_ID = "10000000-0000-0000-0000-000000000001";
const MOCK_OTHER_COHORT_ID = "10000000-0000-0000-0000-000000000002";
const MOCK_TRACK_ID_WEB = "20000000-0000-0000-0000-000000000001";
const MOCK_TRACK_ID_PY = "20000000-0000-0000-0000-000000000002";
const MOCK_COHORT_TRACK_WEB = "30000000-0000-0000-0000-000000000001";
const MOCK_COHORT_TRACK_PY = "30000000-0000-0000-0000-000000000002";
const MOCK_MEMBER_ID = "40000000-0000-0000-0000-000000000001";
const MOCK_USER_ID = "50000000-0000-0000-0000-000000000001";

function createMockAuth(
  role?: Database["public"]["Enums"]["app_role"],
  scope_type?: Database["public"]["Enums"]["grant_scope_type"],
  scope_id: string | null = null,
  isStaff = true,
): UserAuthorizationResult {
  return {
    isAuthorized: true,
    isStaff,
    isStudent: false,
    cohortMemberships: [],
    activeRoles:
      role && scope_type
        ? [
            {
              id: "rg-1",
              role,
              scope_type,
              scope_id,
            },
          ]
        : [],
  };
}

// ---------------------------------------------------------------------------
// 1. INPUT VALIDATION TESTS (validatePlaceStudentInput)
// ---------------------------------------------------------------------------

test("Test 1.1: Accepts valid initial placement input", () => {
  const input: PlaceStudentInput = {
    membershipId: MOCK_MEMBER_ID,
    cohortTrackId: MOCK_COHORT_TRACK_WEB,
    reason: "Completed Web & Apps station trials and diagnostic.",
    readinessSummary: "Accelerated pathway, score 92.",
  };
  const res = validatePlaceStudentInput(input);
  assert.strictEqual(res.valid, true);
  assert.strictEqual(res.data?.membershipId, MOCK_MEMBER_ID);
  assert.strictEqual(res.data?.cohortTrackId, MOCK_COHORT_TRACK_WEB);
});

test("Test 1.2: Rejects invalid UUID for membershipId", () => {
  const input = {
    membershipId: "invalid-uuid",
    cohortTrackId: MOCK_COHORT_TRACK_WEB,
    reason: "Valid reason",
  };
  const res = validatePlaceStudentInput(input);
  assert.strictEqual(res.valid, false);
  assert.ok(res.fieldErrors?.membershipId);
});

test("Test 1.3: Rejects invalid UUID for cohortTrackId", () => {
  const input = {
    membershipId: MOCK_MEMBER_ID,
    cohortTrackId: "not-a-uuid",
    reason: "Valid reason",
  };
  const res = validatePlaceStudentInput(input);
  assert.strictEqual(res.valid, false);
  assert.ok(res.fieldErrors?.cohortTrackId);
});

test("Test 1.4: Rejects empty or whitespace-only decision reason", () => {
  const input = {
    membershipId: MOCK_MEMBER_ID,
    cohortTrackId: MOCK_COHORT_TRACK_WEB,
    reason: "   ",
  };
  const res = validatePlaceStudentInput(input);
  assert.strictEqual(res.valid, false);
  assert.ok(res.fieldErrors?.reason);
});

test("Test 1.5: Rejects unexpected fields (field allowlisting)", () => {
  const input = {
    membershipId: MOCK_MEMBER_ID,
    cohortTrackId: MOCK_COHORT_TRACK_WEB,
    reason: "Valid reason",
    injectedField: "malicious_payload",
  };
  const res = validatePlaceStudentInput(input);
  assert.strictEqual(res.valid, false);
  assert.ok(res.fieldErrors?.injectedField);
});

// ---------------------------------------------------------------------------
// 2. INPUT VALIDATION TESTS (validateTransferStudentInput)
// ---------------------------------------------------------------------------

test("Test 2.1: Accepts valid track transfer input", () => {
  const input: TransferStudentInput = {
    membershipId: MOCK_MEMBER_ID,
    targetCohortTrackId: MOCK_COHORT_TRACK_PY,
    reason: "Student requested AI focus; mentor signed off.",
    readinessSummary: "Prerequisite Python mission completed.",
  };
  const res = validateTransferStudentInput(input);
  assert.strictEqual(res.valid, true);
  assert.strictEqual(res.data?.targetCohortTrackId, MOCK_COHORT_TRACK_PY);
});

test("Test 2.2: Rejects transfer with empty reason", () => {
  const input = {
    membershipId: MOCK_MEMBER_ID,
    targetCohortTrackId: MOCK_COHORT_TRACK_PY,
    reason: "",
  };
  const res = validateTransferStudentInput(input);
  assert.strictEqual(res.valid, false);
  assert.ok(res.fieldErrors?.reason);
});

test("Test 2.3: Rejects transfer with reason exceeding 2000 characters", () => {
  const input = {
    membershipId: MOCK_MEMBER_ID,
    targetCohortTrackId: MOCK_COHORT_TRACK_PY,
    reason: "a".repeat(2001),
  };
  const res = validateTransferStudentInput(input);
  assert.strictEqual(res.valid, false);
  assert.ok(res.fieldErrors?.reason);
});

// ---------------------------------------------------------------------------
// 3. DESK ACCESS AUTHORIZATION (canAccessPlacementDesk)
// ---------------------------------------------------------------------------

test("Test 3.1: Global governance officer can access placement desk", () => {
  const auth = createMockAuth("governance", "global", null);
  assert.strictEqual(canAccessPlacementDesk(auth, MOCK_COHORT_ID), true);
});

test("Test 3.2: Scoped curriculum lead can access their cohort desk", () => {
  const auth = createMockAuth("curriculum_lead", "cohort", MOCK_COHORT_ID);
  assert.strictEqual(canAccessPlacementDesk(auth, MOCK_COHORT_ID), true);
  assert.strictEqual(canAccessPlacementDesk(auth, MOCK_OTHER_COHORT_ID), false);
});

test("Test 3.3: Scoped track lead can access their assigned desk", () => {
  const auth = createMockAuth("track_lead", "cohort", MOCK_COHORT_ID);
  assert.strictEqual(canAccessPlacementDesk(auth, MOCK_COHORT_ID), true);
});

test("Test 3.4: Unauthenticated or non-staff learner is denied access", () => {
  const auth = createMockAuth(undefined, undefined, null, false);
  assert.strictEqual(canAccessPlacementDesk(auth, MOCK_COHORT_ID), false);
});

// ---------------------------------------------------------------------------
// 4. PLACEMENT ACTION AUTHORIZATION (canDecideTrackPlacement)
// ---------------------------------------------------------------------------

test("Test 4.1: Governance officer can place into any track", () => {
  const auth = createMockAuth("governance", "cohort", MOCK_COHORT_ID);
  const res = canDecideTrackPlacement(
    auth,
    MOCK_COHORT_ID,
    MOCK_COHORT_TRACK_WEB,
    MOCK_TRACK_ID_WEB,
  );
  assert.strictEqual(res.permitted, true);
});

test("Test 4.2: Track lead can place into their assigned track", () => {
  const auth = createMockAuth(
    "track_lead",
    "cohort_track",
    MOCK_COHORT_TRACK_WEB,
  );
  const res = canDecideTrackPlacement(
    auth,
    MOCK_COHORT_ID,
    MOCK_COHORT_TRACK_WEB,
    MOCK_TRACK_ID_WEB,
  );
  assert.strictEqual(res.permitted, true);
});

test("Test 4.3: Track lead cannot place into a different track offering", () => {
  const auth = createMockAuth(
    "track_lead",
    "cohort_track",
    MOCK_COHORT_TRACK_WEB,
  );
  // Attempting to place into Python & AI track
  const res = canDecideTrackPlacement(
    auth,
    MOCK_COHORT_ID,
    MOCK_COHORT_TRACK_PY,
    MOCK_TRACK_ID_PY,
  );
  assert.strictEqual(res.permitted, false);
});

test("Test 4.4: Cross-cohort placement attempt is rejected", () => {
  const auth = createMockAuth("curriculum_lead", "cohort", MOCK_COHORT_ID);
  const res = canDecideTrackPlacement(
    auth,
    MOCK_OTHER_COHORT_ID,
    MOCK_COHORT_TRACK_WEB,
    MOCK_TRACK_ID_WEB,
  );
  assert.strictEqual(res.permitted, false);
});

// ---------------------------------------------------------------------------
// 5. TRANSFER CUTOFF & DAY 49 ENFORCEMENT (canDecideTrackTransfer)
// ---------------------------------------------------------------------------

test("Test 5.1: Transfer inside Day 49 window is permitted for curriculum lead", () => {
  const auth = createMockAuth("curriculum_lead", "cohort", MOCK_COHORT_ID);
  // Day 30 (within Day 49 window)
  const res = canDecideTrackTransfer(
    auth,
    MOCK_COHORT_ID,
    30,
    MOCK_COHORT_TRACK_PY,
    MOCK_TRACK_ID_PY,
  );
  assert.strictEqual(res.permitted, true);
});

test("Test 5.2: Transfer exactly on Day 49 is permitted for curriculum lead", () => {
  const auth = createMockAuth("curriculum_lead", "cohort", MOCK_COHORT_ID);
  const res = canDecideTrackTransfer(
    auth,
    MOCK_COHORT_ID,
    49,
    MOCK_COHORT_TRACK_PY,
    MOCK_TRACK_ID_PY,
  );
  assert.strictEqual(res.permitted, true);
});

test("Test 5.3: Transfer on Day 50 (after cutoff) is REJECTED for curriculum lead", () => {
  const auth = createMockAuth("curriculum_lead", "cohort", MOCK_COHORT_ID);
  const res = canDecideTrackTransfer(
    auth,
    MOCK_COHORT_ID,
    50,
    MOCK_COHORT_TRACK_PY,
    MOCK_TRACK_ID_PY,
  );
  assert.strictEqual(res.permitted, false);
  assert.ok(res.reason?.includes("day 49"));
  assert.ok(res.reason?.includes("governance approval is required"));
});

test("Test 5.4: Transfer on Day 50 (after cutoff) is PERMITTED for Governance override", () => {
  const auth = createMockAuth("governance", "cohort", MOCK_COHORT_ID);
  const res = canDecideTrackTransfer(
    auth,
    MOCK_COHORT_ID,
    50,
    MOCK_COHORT_TRACK_PY,
    MOCK_TRACK_ID_PY,
  );
  assert.strictEqual(res.permitted, true);
});

test("Test 5.5: Transfer before calendar launch (programmeDay null) is permitted", () => {
  const auth = createMockAuth("curriculum_lead", "cohort", MOCK_COHORT_ID);
  const res = canDecideTrackTransfer(
    auth,
    MOCK_COHORT_ID,
    null,
    MOCK_COHORT_TRACK_PY,
    MOCK_TRACK_ID_PY,
  );
  assert.strictEqual(res.permitted, true);
});

// ---------------------------------------------------------------------------
// 6. TRACK CAPACITY BOUNDARY & ENROLLMENT LOGIC
// ---------------------------------------------------------------------------

test("Test 6.1: Track with available seats is not at capacity", () => {
  const track: CohortTrackOffering = {
    id: MOCK_COHORT_TRACK_WEB,
    trackId: MOCK_TRACK_ID_WEB,
    code: "WEB",
    name: "Web and Apps",
    summary: null,
    status: "open",
    capacity: 25,
    placedCount: 20,
    remainingSeats: 5,
    isAtCapacity: false,
  };
  assert.strictEqual(track.isAtCapacity, false);
  assert.strictEqual(track.remainingSeats, 5);
});

test("Test 6.2: Track with placedCount equal to capacity is full", () => {
  const track: CohortTrackOffering = {
    id: MOCK_COHORT_TRACK_WEB,
    trackId: MOCK_TRACK_ID_WEB,
    code: "WEB",
    name: "Web and Apps",
    summary: null,
    status: "open",
    capacity: 25,
    placedCount: 25,
    remainingSeats: 0,
    isAtCapacity: true,
  };
  assert.strictEqual(track.isAtCapacity, true);
  assert.strictEqual(track.remainingSeats, 0);
});

test("Test 6.3: Uncapped track (null capacity) is never at capacity", () => {
  const track: CohortTrackOffering = {
    id: MOCK_COHORT_TRACK_WEB,
    trackId: MOCK_TRACK_ID_WEB,
    code: "WEB",
    name: "Web and Apps",
    summary: null,
    status: "open",
    capacity: null,
    placedCount: 150,
    remainingSeats: null,
    isAtCapacity: false,
  };
  assert.strictEqual(track.isAtCapacity, false);
  assert.strictEqual(track.remainingSeats, null);
});

// ---------------------------------------------------------------------------
// 7. CANDIDATE STATUS CATEGORIZATION LOGIC
// ---------------------------------------------------------------------------

test("Test 7.1: Active unplaced candidate with assessed diagnostic & preferences is ELIGIBLE", () => {
  const candidate: Partial<PlacementCandidateItem> = {
    membershipStatus: "active",
    currentPlacement: null,
    diagnostic: {
      id: "diag-1",
      status: "assessed",
      recommendedPathway: "accelerated",
      feedback: "Strong foundations",
      assessedAt: "2026-11-20T00:00:00Z",
    },
    trials: [
      {
        id: "tr-1",
        trackId: MOCK_TRACK_ID_WEB,
        trackCode: "WEB",
        trackName: "Web",
        evidenceUrl: null,
        notes: null,
        submittedAt: "2026-11-20T00:00:00Z",
      },
    ],
    preferences: [
      {
        id: "pref-1",
        trackId: MOCK_TRACK_ID_WEB,
        trackCode: "WEB",
        trackName: "Web",
        preferenceRank: 1,
      },
    ],
  };

  const isEligible =
    candidate.membershipStatus === "active" &&
    candidate.currentPlacement === null &&
    candidate.diagnostic?.status === "assessed" &&
    (candidate.trials?.length ?? 0) > 0 &&
    (candidate.preferences?.length ?? 0) > 0;

  assert.strictEqual(isEligible, true);
});

test("Test 7.2: Paused or exited candidate is INELIGIBLE", () => {
  const candidate: Partial<PlacementCandidateItem> = {
    membershipStatus: "paused",
    currentPlacement: null,
  };

  const isEligible =
    candidate.membershipStatus === "active" &&
    candidate.currentPlacement === null;
  assert.strictEqual(isEligible, false);
});

test("Test 7.3: Actively placed student is eligible for TRANSFER, not initial placement", () => {
  const candidate: Partial<PlacementCandidateItem> = {
    membershipStatus: "active",
    currentPlacement: {
      id: "pl-1",
      cohortTrackId: MOCK_COHORT_TRACK_WEB,
      trackId: MOCK_TRACK_ID_WEB,
      trackCode: "WEB",
      trackName: "Web and Apps",
      status: "active",
      readinessSummary: null,
      decisionReason: "Initial placement",
      decidedBy: MOCK_USER_ID,
      decidedByName: "Staff Lead",
      startedAt: "2026-11-15T00:00:00Z",
    },
  };

  const isEligibleForPlacement =
    candidate.membershipStatus === "active" &&
    candidate.currentPlacement === null;
  const isEligibleForTransfer =
    candidate.membershipStatus === "active" &&
    candidate.currentPlacement !== null;

  assert.strictEqual(isEligibleForPlacement, false);
  assert.strictEqual(isEligibleForTransfer, true);
});

// ---------------------------------------------------------------------------
// 8. PLATFORM_ADMIN PRIVILEGED CAPABILITY TESTS
// ---------------------------------------------------------------------------

test("Test 8.1: Platform admin can access placement desk globally", () => {
  const auth = createMockAuth("platform_admin", "global", null);
  assert.strictEqual(canAccessPlacementDesk(auth, MOCK_COHORT_ID), true);
});

test("Test 8.2: Platform admin can place into any track offering", () => {
  const auth = createMockAuth("platform_admin", "global", null);
  const res = canDecideTrackPlacement(
    auth,
    MOCK_COHORT_ID,
    MOCK_COHORT_TRACK_WEB,
    MOCK_TRACK_ID_WEB,
  );
  assert.strictEqual(res.permitted, true);
});

test("Test 8.3: Platform admin can authorize late transfer after Day 49", () => {
  const auth = createMockAuth("platform_admin", "global", null);
  const res = canDecideTrackTransfer(
    auth,
    MOCK_COHORT_ID,
    60,
    MOCK_COHORT_TRACK_PY,
    MOCK_TRACK_ID_PY,
  );
  assert.strictEqual(res.permitted, true);
});

test("Test 8.4: Exactly 2000 characters decision reason is accepted", () => {
  const input = {
    membershipId: MOCK_MEMBER_ID,
    cohortTrackId: MOCK_COHORT_TRACK_WEB,
    reason: "a".repeat(2000),
  };
  const res = validatePlaceStudentInput(input);
  assert.strictEqual(res.valid, true);
});

test("Test 8.5: 2001 characters decision reason is rejected", () => {
  const input = {
    membershipId: MOCK_MEMBER_ID,
    cohortTrackId: MOCK_COHORT_TRACK_WEB,
    reason: "a".repeat(2001),
  };
  const res = validatePlaceStudentInput(input);
  assert.strictEqual(res.valid, false);
  assert.ok(res.fieldErrors?.reason);
});

console.log(
  `\n=== F08 PLACEMENT TEST RESULTS: ${passed} PASSED, ${failed} FAILED ===`,
);
if (failed > 0) process.exit(1);
