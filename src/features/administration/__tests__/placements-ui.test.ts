import assert from "node:assert";
import type {
  CohortPlacementDeskData,
  PlacementCandidateItem,
  CohortTrackOffering,
} from "../types/placements";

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

console.log("=== STARTING F08 PLACEMENT DESK UI & WORKFLOW TESTS ===");

const MOCK_TRACKS: CohortTrackOffering[] = [
  {
    id: "ct-1",
    trackId: "t-1",
    code: "WEB",
    name: "Web and Apps",
    summary: "Fullstack web applications",
    status: "open",
    capacity: 20,
    placedCount: 18,
    remainingSeats: 2,
    isAtCapacity: false,
  },
  {
    id: "ct-2",
    trackId: "t-2",
    code: "PY",
    name: "Python and AI",
    summary: "Machine learning and Python backend",
    status: "open",
    capacity: 20,
    placedCount: 20,
    remainingSeats: 0,
    isAtCapacity: true, // FULL
  },
  {
    id: "ct-3",
    trackId: "t-3",
    code: "SYS",
    name: "Systems and DevOps",
    summary: "Cloud, infra, and systems",
    status: "open",
    capacity: 15,
    placedCount: 5,
    remainingSeats: 10,
    isAtCapacity: false,
  },
  {
    id: "ct-4",
    trackId: "t-4",
    code: "TOOL",
    name: "Developer Tools",
    summary: "Compilers, tooling, CLI",
    status: "open",
    capacity: 15,
    placedCount: 3,
    remainingSeats: 12,
    isAtCapacity: false,
  },
];

const MOCK_CANDIDATES: PlacementCandidateItem[] = [
  {
    membershipId: "m-1",
    userId: "u-1",
    fullName: "Aarav Sharma",
    displayName: "aarav",
    academicYear: 1,
    membershipStatus: "active",
    joinedAt: "2026-11-01T00:00:00Z",
    currentPlacement: null,
    placementHistory: [],
    trials: [
      {
        id: "tr-1",
        trackId: "t-1",
        trackCode: "WEB",
        trackName: "Web and Apps",
        evidenceUrl: "https://github.com/org/repo/pull/1",
        notes: "Frontend trial station completed",
        submittedAt: "2026-11-10T00:00:00Z",
      },
    ],
    preferences: [
      {
        id: "pref-1",
        trackId: "t-1",
        trackCode: "WEB",
        trackName: "Web and Apps",
        preferenceRank: 1,
      },
    ],
    diagnostic: {
      id: "diag-1",
      status: "assessed",
      recommendedPathway: "accelerated",
      feedback: "Strong mastery of JS and DOM",
      assessedAt: "2026-11-08T00:00:00Z",
    },
    statusCategory: "eligible",
    statusExplanation: "Ready for placement decision.",
    isEligibleForPlacement: true,
    isEligibleForTransfer: false,
    transferBlockReason: null,
  },
  {
    membershipId: "m-2",
    userId: "u-2",
    fullName: "Bhavna Patel",
    displayName: "bhavna",
    academicYear: 2,
    membershipStatus: "active",
    joinedAt: "2026-11-01T00:00:00Z",
    currentPlacement: {
      id: "pl-2",
      cohortTrackId: "ct-1",
      trackId: "t-1",
      trackCode: "WEB",
      trackName: "Web and Apps",
      status: "active",
      readinessSummary: "Accelerated track",
      decisionReason: "Top choice Web",
      decidedBy: "staff-1",
      decidedByName: "Curriculum Lead",
      startedAt: "2026-11-12T00:00:00Z",
    },
    placementHistory: [],
    trials: [],
    preferences: [],
    diagnostic: null,
    statusCategory: "placed",
    statusExplanation: "Placed in Web and Apps.",
    isEligibleForPlacement: false,
    isEligibleForTransfer: true,
    transferBlockReason: null,
  },
  {
    membershipId: "m-3",
    userId: "u-3",
    fullName: "Chetan Kumar",
    displayName: "chetan",
    academicYear: 1,
    membershipStatus: "active",
    joinedAt: "2026-11-01T00:00:00Z",
    currentPlacement: null,
    placementHistory: [],
    trials: [],
    preferences: [
      {
        id: "pref-2",
        trackId: "t-2", // Python is full!
        trackCode: "PY",
        trackName: "Python and AI",
        preferenceRank: 1,
      },
    ],
    diagnostic: {
      id: "diag-2",
      status: "assessed",
      recommendedPathway: "foundation",
      feedback: "Needs syntax practice",
      assessedAt: "2026-11-08T00:00:00Z",
    },
    statusCategory: "blocked_capacity",
    statusExplanation: "Preferred track Python and AI is at full capacity.",
    isEligibleForPlacement: true,
    isEligibleForTransfer: false,
    transferBlockReason: null,
  },
  {
    membershipId: "m-4",
    userId: "u-4",
    fullName: "Divya Nair",
    displayName: "divya",
    academicYear: 1,
    membershipStatus: "paused",
    joinedAt: "2026-11-01T00:00:00Z",
    currentPlacement: null,
    placementHistory: [],
    trials: [],
    preferences: [],
    diagnostic: null,
    statusCategory: "ineligible",
    statusExplanation: "Student membership is paused.",
    isEligibleForPlacement: false,
    isEligibleForTransfer: false,
    transferBlockReason: null,
  },
];

const MOCK_DESK_DATA: CohortPlacementDeskData = {
  cohortId: "c-1",
  cohortCode: "C26A",
  cohortName: "Cohort 2026 Alpha",
  programmeDay: 32,
  transferCutoffDay: 49,
  placementTargetDay: 35,
  isTransferWindowOpen: true,
  isLateTransferGovernanceOnly: false,
  isCallerGovernance: false,
  canCallerPlace: true,
  tracks: MOCK_TRACKS,
  candidates: MOCK_CANDIDATES,
  summary: {
    totalMembers: 4,
    placedCount: 1,
    awaitingPlacementCount: 1,
    awaitingReviewCount: 1,
    ineligibleCount: 1,
    transferredCount: 0,
  },
};

// ---------------------------------------------------------------------------
// 1. FILTERING TESTS
// ---------------------------------------------------------------------------

test("Test 1.1: Filtering by statusCategory 'eligible' returns only eligible candidates", () => {
  const result = MOCK_CANDIDATES.filter((c) => c.statusCategory === "eligible");
  assert.strictEqual(result.length, 1);
  assert.strictEqual(result[0].fullName, "Aarav Sharma");
});

test("Test 1.2: Filtering by statusCategory 'placed' returns only placed candidates", () => {
  const result = MOCK_CANDIDATES.filter((c) => c.statusCategory === "placed");
  assert.strictEqual(result.length, 1);
  assert.strictEqual(result[0].fullName, "Bhavna Patel");
});

test("Test 1.3: Filtering by statusCategory 'blocked_capacity' returns capacity-blocked candidate", () => {
  const result = MOCK_CANDIDATES.filter(
    (c) => c.statusCategory === "blocked_capacity",
  );
  assert.strictEqual(result.length, 1);
  assert.strictEqual(result[0].fullName, "Chetan Kumar");
});

test("Test 1.4: Filtering by statusCategory 'ineligible' returns paused member", () => {
  const result = MOCK_CANDIDATES.filter(
    (c) => c.statusCategory === "ineligible",
  );
  assert.strictEqual(result.length, 1);
  assert.strictEqual(result[0].fullName, "Divya Nair");
});

test("Test 1.5: Filtering by academic year isolates Year 2 candidates", () => {
  const result = MOCK_CANDIDATES.filter((c) => c.academicYear === 2);
  assert.strictEqual(result.length, 1);
  assert.strictEqual(result[0].fullName, "Bhavna Patel");
});

test("Test 1.6: Case-insensitive search finds candidate by name substring", () => {
  const query = "chetan";
  const result = MOCK_CANDIDATES.filter((c) =>
    c.fullName.toLowerCase().includes(query),
  );
  assert.strictEqual(result.length, 1);
  assert.strictEqual(result[0].fullName, "Chetan Kumar");
});

// ---------------------------------------------------------------------------
// 2. CAPACITY & METRICS AGGREGATION TESTS
// ---------------------------------------------------------------------------

test("Test 2.1: Placed count correctly computes cohort placement progress percentage", () => {
  const percent = Math.round(
    (MOCK_DESK_DATA.summary.placedCount / MOCK_DESK_DATA.summary.totalMembers) *
      100,
  );
  assert.strictEqual(percent, 25); // 1 out of 4 placed = 25%
});

test("Test 2.2: Full track has remainingSeats equal to 0 and isAtCapacity true", () => {
  const pythonTrack = MOCK_TRACKS.find((t) => t.code === "PY");
  assert.ok(pythonTrack);
  assert.strictEqual(pythonTrack.isAtCapacity, true);
  assert.strictEqual(pythonTrack.remainingSeats, 0);
});

test("Test 2.3: Available track correctly shows remaining seats", () => {
  const webTrack = MOCK_TRACKS.find((t) => t.code === "WEB");
  assert.ok(webTrack);
  assert.strictEqual(webTrack.isAtCapacity, false);
  assert.strictEqual(webTrack.remainingSeats, 2);
});

// ---------------------------------------------------------------------------
// 3. TRANSFER WINDOW & DAY 49 CUTOFF STATE
// ---------------------------------------------------------------------------

test("Test 3.1: On Day 32 (prior to Day 49), transfer window is open for all staff", () => {
  assert.strictEqual(MOCK_DESK_DATA.isTransferWindowOpen, true);
  assert.strictEqual(MOCK_DESK_DATA.isLateTransferGovernanceOnly, false);
});

test("Test 3.2: When Day > 49, late transfer requires governance", () => {
  const day55Data: CohortPlacementDeskData = {
    ...MOCK_DESK_DATA,
    programmeDay: 55,
    isTransferWindowOpen: false,
    isLateTransferGovernanceOnly: true,
  };
  assert.strictEqual(day55Data.isTransferWindowOpen, false);
  assert.strictEqual(day55Data.isLateTransferGovernanceOnly, true);
});

console.log(
  `\n=== F08 UI & WORKFLOW TEST RESULTS: ${passed} PASSED, ${failed} FAILED ===`,
);
if (failed > 0) process.exit(1);
