import {
  CANONICAL_CURRICULUM_PHASES,
  calculateCurriculumProgress,
  calculateCurrentCohortDay,
  deriveCatchUpOptions,
  derivePhaseProgress,
  formatDayDisplay,
  formatSessionTimeWindow,
  parseDateRange,
} from "../utils/learning-domain";
import type {
  CalendarPauseInfo,
  DailyFocusMission,
  LearningSessionItem,
} from "../types/roadmap";

function assert(condition: boolean, message: string) {
  if (!condition) {
    throw new Error(`FAIL: ${message}`);
  }
  console.log(`✓ PASS: ${message}`);
}

console.log("=== F05 LEARNING DOMAIN & ROADMAP UNIT TESTS ===");

// 1. parseDateRange
const range1 = parseDateRange("[2026-11-20,2026-11-25)");
assert(
  range1.start === "2026-11-20" &&
    range1.end === "2026-11-25" &&
    range1.durationDays === 5,
  "parseDateRange parses standard PostgreSQL [start, end) range",
);

const range2 = parseDateRange('["2026-12-01","2026-12-08")');
assert(
  range2.start === "2026-12-01" &&
    range2.end === "2026-12-08" &&
    range2.durationDays === 7,
  "parseDateRange parses quoted daterange string with correct duration",
);

const emptyRange = parseDateRange(null);
assert(
  emptyRange.start === null && emptyRange.durationDays === 0,
  "parseDateRange handles null or invalid inputs safely without throwing",
);

// 2. calculateCurrentCohortDay: Normal progression
const startIso = "2026-11-15T00:00:00.000Z";

// Exact launch day
const launchDay = calculateCurrentCohortDay({
  startDate: startIso,
  nowMs: Date.parse("2026-11-15T12:00:00.000Z"),
});
assert(
  launchDay.dayNumber === 1 &&
    !launchDay.isPreLaunch &&
    !launchDay.isCompleted &&
    !launchDay.isPaused,
  "Launch date yields Day 1 of cohort",
);

// Day 14
const day14 = calculateCurrentCohortDay({
  startDate: startIso,
  nowMs: Date.parse("2026-11-28T12:00:00.000Z"),
});
assert(day14.dayNumber === 14, "13 days after launch yields Day 14");

// Day 28: Readiness boundary
const day28 = calculateCurrentCohortDay({
  startDate: startIso,
  nowMs: Date.parse("2026-12-12T12:00:00.000Z"),
});
assert(
  day28.dayNumber === 28,
  "Day 28 matches readiness phase transition boundary",
);

// Pre-launch orientation state
const preLaunch = calculateCurrentCohortDay({
  startDate: startIso,
  nowMs: Date.parse("2026-11-10T12:00:00.000Z"),
});
assert(
  preLaunch.dayNumber === 0 && preLaunch.isPreLaunch && !preLaunch.isCompleted,
  "Date prior to start date yields Day 0 and isPreLaunch = true",
);

// Completed cohort state (Day 181+)
const completedCohort = calculateCurrentCohortDay({
  startDate: startIso,
  nowMs: Date.parse("2027-06-01T12:00:00.000Z"),
});
assert(
  completedCohort.dayNumber === 180 && completedCohort.isCompleted,
  "Date past day 180 clamps to 180 and marks isCompleted = true",
);

// 3. Calendar Pause math
const pause1: CalendarPauseInfo = {
  id: "p1",
  startDate: "2026-11-20",
  endDate: "2026-11-25",
  reason: "National Holiday Break",
  isActiveNow: false,
  isPast: false,
  isFuture: false,
  durationDays: 5,
};

// During the active pause (e.g. 2026-11-22)
const activePauseState = calculateCurrentCohortDay({
  startDate: startIso,
  nowMs: Date.parse("2026-11-22T12:00:00.000Z"),
  pauses: [pause1],
});
assert(
  activePauseState.isPaused &&
    activePauseState.activePause?.id === "p1" &&
    activePauseState.dayNumber === 6,
  "During active pause, day number freezes at the day before pause (Day 6) and isPaused = true",
);

// After pause concludes (e.g. 2026-11-26, gross 11 days elapsed minus 5 paused days = Day 7)
const postPauseState = calculateCurrentCohortDay({
  startDate: startIso,
  nowMs: Date.parse("2026-11-26T12:00:00.000Z"),
  pauses: [pause1],
});
assert(
  !postPauseState.isPaused && postPauseState.dayNumber === 7,
  "After pause concludes, day calculation deducts paused days accurately (Day 7)",
);

// 4. derivePhaseProgress
const phase1 = CANONICAL_CURRICULUM_PHASES[0]!; // Days 1..28
const phase2 = CANONICAL_CURRICULUM_PHASES[1]!; // Days 29..90

const p1AtDay14 = derivePhaseProgress(phase1, 14);
assert(
  p1AtDay14.isCurrent &&
    !p1AtDay14.isCompleted &&
    p1AtDay14.progressPercent === 50,
  "Day 14 is inside Phase 1 with exactly 50% progress",
);

const p1AtDay28 = derivePhaseProgress(phase1, 28);
assert(
  p1AtDay28.isCurrent && p1AtDay28.progressPercent === 100,
  "Day 28 completes Phase 1 with 100% progress",
);

const p1AtDay29 = derivePhaseProgress(phase1, 29);
assert(
  !p1AtDay29.isCurrent &&
    p1AtDay29.isCompleted &&
    p1AtDay29.progressPercent === 100,
  "Day 29 marks Phase 1 completed",
);

const p2AtDay14 = derivePhaseProgress(phase2, 14);
assert(
  !p2AtDay14.isCurrent &&
    p2AtDay14.isUpcoming &&
    p2AtDay14.progressPercent === 0,
  "Phase 2 is upcoming at Day 14 with 0% progress",
);

// 5. calculateCurriculumProgress
assert(
  calculateCurriculumProgress(0) === 0,
  "Day 0 yields 0% curriculum progress",
);
assert(
  calculateCurriculumProgress(90, 180) === 50,
  "Day 90 of 180 yields exactly 50% progress",
);
assert(
  calculateCurriculumProgress(180, 180) === 100,
  "Day 180 of 180 yields 100% progress",
);
assert(
  calculateCurriculumProgress(45, 180) === 25,
  "Day 45 of 180 yields exactly 25% progress",
);

// 6. deriveCatchUpOptions
const testSessions: LearningSessionItem[] = [
  {
    id: "s1",
    code: "S01",
    sequence: 1,
    dayNumber: 3,
    title: "Orientation Session",
    objectives: "Kickoff",
    trackId: null,
    trackName: null,
    status: "delivered",
    scheduledStart: "2026-11-18T10:00:00Z",
    scheduledEnd: "2026-11-18T11:30:00Z",
    locationLabel: "Main Room",
    asyncAlternativeUrl: "https://vedam.local/recordings/s01",
    isNextUpcoming: false,
    isDelivered: true,
    hasAsyncCatchup: true,
  },
  {
    id: "s2",
    code: "S02",
    sequence: 2,
    dayNumber: 10,
    title: "Git Workflow Session",
    objectives: "Git",
    trackId: null,
    trackName: null,
    status: "scheduled",
    scheduledStart: "2026-11-25T10:00:00Z",
    scheduledEnd: "2026-11-25T11:30:00Z",
    locationLabel: "Main Room",
    asyncAlternativeUrl: null,
    isNextUpcoming: true,
    isDelivered: false,
    hasAsyncCatchup: false,
  },
];

const testMissions: DailyFocusMission[] = [
  {
    id: "m1",
    code: "M01",
    dayNumber: 2,
    title: "Environment Setup",
    objective: "Setup dev tools",
    difficulty: "foundation",
    estimatedMinutes: 60,
    starterUrl: "https://github.com/vedam-starter",
    kind: "required",
    submissionStatus: "accepted",
    submissionAcceptedAt: "2026-11-17T12:00:00Z",
  },
  {
    id: "m2",
    code: "M02",
    dayNumber: 4,
    title: "Command Line Practical",
    objective: "Bash tools",
    difficulty: "standard",
    estimatedMinutes: 90,
    starterUrl: null,
    kind: "required",
    submissionStatus: "draft",
    submissionAcceptedAt: null,
  },
];

const catchUp = deriveCatchUpOptions(testSessions, testMissions, 7); // At Day 7
assert(
  catchUp.hasCatchUpNeeded,
  "deriveCatchUpOptions detects catch-up items when past sessions or missions are pending",
);
assert(
  catchUp.missedSessionsWithAsync.length === 1 &&
    catchUp.missedSessionsWithAsync[0]?.id === "s1",
  "Missed delivered session S01 with async URL is surfaced in catch-up",
);
assert(
  catchUp.pendingPastMissions.length === 1 &&
    catchUp.pendingPastMissions[0]?.id === "m2",
  "Unaccepted required mission M02 is surfaced in catch-up (accepted M01 is excluded)",
);
assert(
  catchUp.totalCatchUpItemsCount === 2,
  "Total catch-up count is exact sum of missed sessions and unaccepted missions",
);

// 7. Time and String Formatting
assert(
  formatDayDisplay(0) === "Pre-Launch Orientation",
  "Day 0 formats as Pre-Launch Orientation",
);
assert(
  formatDayDisplay(42) === "Day 42 of 180",
  "Day 42 formats cleanly as 'Day 42 of 180'",
);
assert(
  formatDayDisplay(185) === "Curriculum Complete",
  "Day > 180 formats as Curriculum Complete",
);

const timeWindow = formatSessionTimeWindow(
  "2026-11-23T14:00:00Z",
  "2026-11-23T15:30:00Z",
);
assert(
  timeWindow.includes("23 Nov 2026") &&
    timeWindow.includes("14:00 – 15:30 UTC"),
  "formatSessionTimeWindow displays readable UTC time range",
);

console.log("\n=== ALL LEARNING DOMAIN UNIT TESTS PASSED ===");
