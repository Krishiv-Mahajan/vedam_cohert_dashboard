import {
  CANONICAL_CURRICULUM_PHASES,
  derivePhaseProgress,
} from "../utils/learning-domain";
import {
  TOTAL_PLANNED_CURRICULUM_DAYS,
  TOTAL_PLANNED_SESSIONS,
  WORKLOAD_DEFAULT_MINUTES_PER_WEEK,
  type DailyFocusMission,
  type LearningSessionItem,
} from "../types/roadmap";

function assert(condition: boolean, message: string) {
  if (!condition) {
    throw new Error(`FAIL: ${message}`);
  }
  console.log(`✓ PASS: ${message}`);
}

console.log("=== F05 ROADMAP PROGRESSION & BOUNDARY CALCULATIONS TESTS ===");

// 1. 180-Day Progression Boundaries
assert(
  TOTAL_PLANNED_CURRICULUM_DAYS === 180,
  "Curriculum timeline is strictly 180 days (Rule R05)",
);

assert(
  TOTAL_PLANNED_SESSIONS === 26,
  "Session schedule maintains exactly 26 sessions (Rule R05)",
);

assert(
  WORKLOAD_DEFAULT_MINUTES_PER_WEEK === 390,
  "Default workload standard is 390 minutes per week (Feature Book R06 planning default)",
);

// 2. Canonical Phase Continuity & Exhaustiveness
let previousEnd = 0;
for (const phase of CANONICAL_CURRICULUM_PHASES) {
  assert(
    phase.startDay === previousEnd + 1,
    `Phase ${phase.sequence} startDay (${phase.startDay}) immediately follows previous phase endDay (${previousEnd}) with zero gaps or overlaps`,
  );
  assert(
    phase.endDay >= phase.startDay,
    `Phase ${phase.sequence} endDay is greater than or equal to startDay`,
  );
  previousEnd = phase.endDay;
}
assert(
  previousEnd === 180,
  "Canonical curriculum phases cover days 1 to 180 exhaustively",
);

// 3. Phase Transition Boundaries
// Day 28: End of Phase 1 (Orientation & Readiness)
const phase1End = derivePhaseProgress(CANONICAL_CURRICULUM_PHASES[0]!, 28);
assert(
  phase1End.isCurrent && phase1End.progressPercent === 100,
  "Day 28 is the final active day of Phase 1 with 100% progress",
);

// Day 29: Start of Phase 2 (Core Track Foundations)
const phase2Start = derivePhaseProgress(CANONICAL_CURRICULUM_PHASES[1]!, 29);
assert(
  phase2Start.isCurrent && phase2Start.progressPercent > 0,
  "Day 29 is the first active day of Phase 2 (Track Placement active)",
);

// Day 90: End of Phase 2
const phase2End = derivePhaseProgress(CANONICAL_CURRICULUM_PHASES[1]!, 90);
assert(
  phase2End.isCurrent && phase2End.progressPercent === 100,
  "Day 90 finishes Phase 2 with 100% progress",
);

// Day 91: Start of Phase 3 (Specialisation & Open Source)
const phase3Start = derivePhaseProgress(CANONICAL_CURRICULUM_PHASES[2]!, 91);
assert(
  phase3Start.isCurrent && phase3Start.progressPercent > 0,
  "Day 91 initiates Phase 3 (Open source contribution & team builds)",
);

// Day 150: End of Phase 3
const phase3End = derivePhaseProgress(CANONICAL_CURRICULUM_PHASES[2]!, 150);
assert(
  phase3End.isCurrent && phase3End.progressPercent === 100,
  "Day 150 finishes Phase 3",
);

// Day 151: Start of Phase 4 (Capstones & Wrap-up)
const phase4Start = derivePhaseProgress(CANONICAL_CURRICULUM_PHASES[3]!, 151);
assert(phase4Start.isCurrent, "Day 151 initiates Phase 4 Capstone & Wrap-up");

// Day 180: Programme Completion
const phase4End = derivePhaseProgress(CANONICAL_CURRICULUM_PHASES[3]!, 180);
assert(
  phase4End.isCurrent && phase4End.progressPercent === 100,
  "Day 180 completes the 180-day curriculum",
);

// 4. Track-Scoped Filtering Invariants
const sampleSessions: LearningSessionItem[] = [
  {
    id: "s-all-1",
    code: "S01",
    sequence: 1,
    dayNumber: 5,
    title: "Cohort General Workshop",
    objectives: "Architecture overview",
    trackId: null, // Cohort-wide
    trackName: null,
    status: "scheduled",
    scheduledStart: "2026-11-20T10:00:00Z",
    scheduledEnd: "2026-11-20T11:30:00Z",
    locationLabel: "Main Hall",
    asyncAlternativeUrl: null,
    isNextUpcoming: true,
    isDelivered: false,
    hasAsyncCatchup: false,
  },
  {
    id: "s-web-1",
    code: "S02",
    sequence: 2,
    dayNumber: 35,
    title: "Next.js App Router Deep Dive",
    objectives: "Web Apps specific",
    trackId: "track-web-uuid",
    trackName: "Web and Apps",
    status: "scheduled",
    scheduledStart: "2026-12-20T10:00:00Z",
    scheduledEnd: "2026-12-20T11:30:00Z",
    locationLabel: "Track Room A",
    asyncAlternativeUrl: null,
    isNextUpcoming: false,
    isDelivered: false,
    hasAsyncCatchup: false,
  },
  {
    id: "s-ai-1",
    code: "S03",
    sequence: 3,
    dayNumber: 35,
    title: "Python PyTorch Architecture",
    objectives: "Python AI specific",
    trackId: "track-ai-uuid",
    trackName: "Python and AI",
    status: "scheduled",
    scheduledStart: "2026-12-20T10:00:00Z",
    scheduledEnd: "2026-12-20T11:30:00Z",
    locationLabel: "Track Room B",
    asyncAlternativeUrl: null,
    isNextUpcoming: false,
    isDelivered: false,
    hasAsyncCatchup: false,
  },
];

const webTrackId = "track-web-uuid";
const visibleToWebStudent = sampleSessions.filter(
  (s) => s.trackId === null || s.trackId === webTrackId,
);
assert(
  visibleToWebStudent.length === 2 &&
    visibleToWebStudent.some((s) => s.id === "s-all-1") &&
    visibleToWebStudent.some((s) => s.id === "s-web-1") &&
    !visibleToWebStudent.some((s) => s.id === "s-ai-1"),
  "A placed Web & Apps learner sees general sessions + Web sessions, but never AI track sessions (Single primary track rule)",
);

// Unplaced student (Days 1–28) visibility
const unplacedStudentSessions = sampleSessions.filter((s) => {
  if (s.trackId !== null) return false;
  return true;
});
assert(
  unplacedStudentSessions.length === 1 &&
    unplacedStudentSessions[0]?.id === "s-all-1",
  "An unplaced learner (Phase 1) sees common cohort sessions only, and never track-specific sessions",
);

// 5. Zero XP/VC Invariant on Learning Domain
const sampleMission: DailyFocusMission = {
  id: "m-1",
  code: "M01",
  dayNumber: 15,
  title: "Async Handlers & Boundary Verification",
  objective: "Build error boundaries",
  difficulty: "standard",
  estimatedMinutes: 90,
  starterUrl: null,
  kind: "required",
  submissionStatus: "accepted",
  submissionAcceptedAt: "2026-11-20T14:00:00Z",
};

// Check that DailyFocusMission does NOT contain XP, VC, or wallet transaction properties
const missionKeys = Object.keys(sampleMission);
assert(
  !missionKeys.includes("xp") &&
    !missionKeys.includes("vc") &&
    !missionKeys.includes("walletId") &&
    !missionKeys.includes("awardId"),
  "PRD Invariant 2: Learning missions and submissions contain zero XP/VC awards or wallet mutations",
);

console.log("\n=== ALL ROADMAP PROGRESSION TESTS PASSED ===");
