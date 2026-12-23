import {
  CANONICAL_CURRICULUM_PHASES,
  calculateCurriculumProgress,
  calculateCurrentCohortDay,
  deriveCatchUpOptions,
  derivePhaseProgress,
  diffCalendarDays,
  formatDayDisplay,
  formatSessionTimeWindow,
  getCalendarDateInTimezone,
  parseDateRange,
  resolveActiveCohortMembership,
  type CohortMembershipRecord,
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

// ---------------------------------------------------------------------------
// 1. resolveActiveCohortMembership
// ---------------------------------------------------------------------------
console.log("\n--- Suite 1: resolveActiveCohortMembership ---");

const dummyCohort = {
  id: "cohort-c01",
  code: "C01",
  name: "Cohort 01",
  planned_days: 180,
  planned_sessions: 26,
  status: "active",
};

assert(
  resolveActiveCohortMembership(null) === null,
  "resolveActiveCohortMembership safely handles null",
);

assert(
  resolveActiveCohortMembership([]) === null,
  "resolveActiveCohortMembership safely handles empty array",
);

// Active takes precedence over paused
const mActive: CohortMembershipRecord = {
  id: "m-active-1",
  cohort_id: "c-active",
  status: "active",
  academic_year: 3,
  joined_at: "2026-11-01T10:00:00Z",
  cohorts: dummyCohort,
};
const mPaused: CohortMembershipRecord = {
  id: "m-paused-1",
  cohort_id: "c-paused",
  status: "paused",
  academic_year: 2,
  joined_at: "2026-11-10T10:00:00Z", // later joined_at, but paused
  cohorts: dummyCohort,
};

const resolved1 = resolveActiveCohortMembership([mPaused, mActive]);
assert(
  resolved1?.id === "m-active-1",
  "Active membership takes precedence over paused membership regardless of array order",
);

// Multiple active memberships: latest joined_at wins
const mActiveOlder: CohortMembershipRecord = {
  id: "m-active-old",
  cohort_id: "c-old",
  status: "active",
  academic_year: 3,
  joined_at: "2026-09-01T10:00:00Z",
  cohorts: dummyCohort,
};
const mActiveNewer: CohortMembershipRecord = {
  id: "m-active-new",
  cohort_id: "c-new",
  status: "active",
  academic_year: 3,
  joined_at: "2026-11-15T10:00:00Z",
  cohorts: dummyCohort,
};
const resolved2 = resolveActiveCohortMembership([mActiveOlder, mActiveNewer]);
assert(
  resolved2?.id === "m-active-new",
  "When multiple active memberships exist, latest joined_at is selected",
);

// Stable tie-breaker when joined_at is identical
const mTieA: CohortMembershipRecord = {
  id: "m-aaa",
  cohort_id: "c-1",
  status: "active",
  academic_year: 3,
  joined_at: "2026-11-15T10:00:00Z",
  cohorts: dummyCohort,
};
const mTieB: CohortMembershipRecord = {
  id: "m-zzz",
  cohort_id: "c-2",
  status: "active",
  academic_year: 3,
  joined_at: "2026-11-15T10:00:00Z",
  cohorts: dummyCohort,
};
const resolved3 = resolveActiveCohortMembership([mTieA, mTieB]);
assert(
  resolved3?.id === "m-zzz",
  "Deterministic tie-breaking on id descending when timestamps are identical",
);

// ---------------------------------------------------------------------------
// 2. parseDateRange: Inclusive & Exclusive Boundaries
// ---------------------------------------------------------------------------
console.log("\n--- Suite 2: parseDateRange & Pause Boundaries ---");

const rangeMultiDay = parseDateRange("[2026-11-20,2026-11-25)");
assert(
  rangeMultiDay.start === "2026-11-20" &&
    rangeMultiDay.end === "2026-11-25" &&
    rangeMultiDay.inclusiveEnd === "2026-11-24" &&
    rangeMultiDay.resumesDate === "2026-11-25" &&
    rangeMultiDay.durationDays === 5,
  "parseDateRange computes 5-day pause with inclusive final day (2026-11-24) and resume date (2026-11-25)",
);

const rangeSingleDay = parseDateRange("[2026-11-20,2026-11-21)");
assert(
  rangeSingleDay.start === "2026-11-20" &&
    rangeSingleDay.end === "2026-11-21" &&
    rangeSingleDay.inclusiveEnd === "2026-11-20" &&
    rangeSingleDay.resumesDate === "2026-11-21" &&
    rangeSingleDay.durationDays === 1,
  "parseDateRange computes 1-day pause with identical start and inclusive end, resuming next day",
);

assert(
  parseDateRange(null).durationDays === 0,
  "parseDateRange handles null safely",
);

// ---------------------------------------------------------------------------
// 3. Timezone Calendar Date & Day Differences
// ---------------------------------------------------------------------------
console.log("\n--- Suite 3: Timezone Resolution & Diff Math ---");

// 2026-11-22T19:00:00Z is 2026-11-23 00:30 in Asia/Kolkata (UTC+5:30)
const msUtcEvening = Date.parse("2026-11-22T19:00:00.000Z");
const calIndia = getCalendarDateInTimezone(msUtcEvening, "Asia/Kolkata");
assert(
  calIndia.dateStr === "2026-11-23",
  "Timezone resolution correctly identifies midnight rollover in Asia/Kolkata (+5:30)",
);

const calUtc = getCalendarDateInTimezone(msUtcEvening, "UTC");
assert(
  calUtc.dateStr === "2026-11-22",
  "Same timestamp in UTC corresponds to 2026-11-22",
);

assert(
  diffCalendarDays("2026-11-15", "2026-11-23") === 8,
  "diffCalendarDays returns exact integer calendar days difference",
);

// ---------------------------------------------------------------------------
// 4. calculateCurrentCohortDay: Calendar Approval & Pre-Launch
// ---------------------------------------------------------------------------
console.log("\n--- Suite 4: Cohort Calendar State & Unapproved Launch ---");

assert(
  calculateCurrentCohortDay({ startDate: null }).dayNumber === 0 &&
    calculateCurrentCohortDay({ startDate: null }).isPreLaunch,
  "Cohort with null start_date (unapproved calendar) evaluates to Day 0 (Pre-Launch)",
);

assert(
  calculateCurrentCohortDay({ startDate: "invalid-date" }).dayNumber === 0 &&
    calculateCurrentCohortDay({ startDate: "invalid-date" }).isPreLaunch,
  "Cohort with malformed start_date evaluates to Day 0 (Pre-Launch)",
);

// Pre-launch date
assert(
  calculateCurrentCohortDay({
    startDate: "2026-11-15",
    nowMs: Date.parse("2026-11-10T12:00:00Z"),
  }).dayNumber === 0,
  "Date prior to start date yields Day 0 and isPreLaunch = true",
);

// Launch date -> Day 1
assert(
  calculateCurrentCohortDay({
    startDate: "2026-11-15",
    nowMs: Date.parse("2026-11-15T12:00:00Z"),
  }).dayNumber === 1,
  "Launch date yields Day 1 of cohort",
);

// Day 14
assert(
  calculateCurrentCohortDay({
    startDate: "2026-11-15",
    nowMs: Date.parse("2026-11-28T12:00:00Z"),
  }).dayNumber === 14,
  "13 days after launch yields Day 14",
);

// ---------------------------------------------------------------------------
// 5. Active Pause Day Calculation (Ambiguity Fix)
// ---------------------------------------------------------------------------
console.log("\n--- Suite 5: Active Pause Freezing & Resume Day ---");

const pause1: CalendarPauseInfo = {
  id: "p1",
  startDate: "2026-11-20",
  endDate: "2026-11-25",
  inclusiveEndDate: "2026-11-24",
  resumesDate: "2026-11-25",
  reason: "National Exam Break",
  isActiveNow: false,
  isPast: false,
  isFuture: false,
  durationDays: 5,
};

// Launch: Nov 15 (Day 1). Nov 19 is Day 5.
// Nov 20 pause starts.
// During active pause (Nov 22):
const activePauseState = calculateCurrentCohortDay({
  startDate: "2026-11-15",
  nowMs: Date.parse("2026-11-22T12:00:00Z"),
  pauses: [pause1],
});

assert(
  activePauseState.isPaused &&
    activePauseState.dayNumber === 5 &&
    activePauseState.frozenDayNumber === 5 &&
    activePauseState.resumeDayNumber === 6,
  "During active pause, progression freezes at Day 5 (last completed active day) and resumes on Day 6",
);

// On resume date (Nov 25), pause has lifted and curriculum resumes on Day 6
const resumeState = calculateCurrentCohortDay({
  startDate: "2026-11-15",
  nowMs: Date.parse("2026-11-25T12:00:00Z"),
  pauses: [pause1],
});

assert(
  !resumeState.isPaused && resumeState.dayNumber === 6,
  "On resume date (2026-11-25), pause has lifted and day progression resumes on Day 6",
);

// Day after resume date (Nov 26) -> Day 7
const postResumeState = calculateCurrentCohortDay({
  startDate: "2026-11-15",
  nowMs: Date.parse("2026-11-26T12:00:00Z"),
  pauses: [pause1],
});
assert(
  postResumeState.dayNumber === 7,
  "Day after resume date evaluates to Day 7",
);

// Multiple pauses handling:
// Concluded Pause 1: Nov 20-25 (5 days)
// Concluded Pause 2: Dec 01-04 (3 days, resumes Dec 04)
const pause2: CalendarPauseInfo = {
  id: "p2",
  startDate: "2026-12-01",
  endDate: "2026-12-04",
  inclusiveEndDate: "2026-12-03",
  resumesDate: "2026-12-04",
  reason: "Winter Break",
  isActiveNow: false,
  isPast: false,
  isFuture: false,
  durationDays: 3,
};

// Dec 05: gross 20 days since Nov 15. Paused days = 5 + 3 = 8.
// netDay = 20 - 8 + 1 = 13.
const multiPauseState = calculateCurrentCohortDay({
  startDate: "2026-11-15",
  nowMs: Date.parse("2026-12-05T12:00:00Z"),
  pauses: [pause1, pause2],
});
assert(
  multiPauseState.dayNumber === 13,
  "Multiple concluded pauses deduct total paused days accurately (gross 20 - 8 paused = Day 13)",
);

// ---------------------------------------------------------------------------
// 6. Timezone Midnight Rollover Test
// ---------------------------------------------------------------------------
console.log("\n--- Suite 6: Timezone Midnight Boundaries ---");

// In Asia/Kolkata (+5:30), 2026-11-16 01:00 IST is 2026-11-15 19:30 UTC.
// In UTC it is still Launch Day (Day 1). In India it is already Day 2!
const msIndiaDay2 = Date.parse("2026-11-15T19:30:00.000Z");
const cohortInIndia = calculateCurrentCohortDay({
  startDate: "2026-11-15",
  timezone: "Asia/Kolkata",
  nowMs: msIndiaDay2,
});
assert(
  cohortInIndia.dayNumber === 2,
  "In Asia/Kolkata (+5:30), Day 2 activates at local midnight even when UTC is still previous day",
);

const cohortInUtc = calculateCurrentCohortDay({
  startDate: "2026-11-15",
  timezone: "UTC",
  nowMs: msIndiaDay2,
});
assert(
  cohortInUtc.dayNumber === 1,
  "Same timestamp in UTC evaluates accurately as Day 1",
);

// ---------------------------------------------------------------------------
// 7. Phase Progression & Catch-Up Options
// ---------------------------------------------------------------------------
console.log("\n--- Suite 7: Phase Progression & Catch-Up Logic ---");

const phase1 = CANONICAL_CURRICULUM_PHASES[0]!; // Days 1..28
const phase2 = CANONICAL_CURRICULUM_PHASES[1]!; // Days 29..90

assert(
  derivePhaseProgress(phase1, 14).progressPercent === 50,
  "Day 14 is inside Phase 1 with 50% progress",
);

assert(
  derivePhaseProgress(phase1, 28).progressPercent === 100,
  "Day 28 completes Phase 1 with 100% progress",
);

assert(
  derivePhaseProgress(phase1, 29).isCompleted,
  "Day 29 marks Phase 1 completed",
);

assert(
  derivePhaseProgress(phase2, 14).isUpcoming,
  "Phase 2 is upcoming at Day 14",
);

assert(
  calculateCurriculumProgress(0) === 0 &&
    calculateCurriculumProgress(90, 180) === 50 &&
    calculateCurriculumProgress(180, 180) === 100,
  "calculateCurriculumProgress correctly scales 0%, 50%, and 100%",
);

// Catch-up sessions & missions differentiation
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
    submissionStatus: "accepted", // Accepted: excluded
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
    submissionStatus: "submitted", // Under Review: included
    submissionAcceptedAt: null,
  },
  {
    id: "m3",
    code: "M03",
    dayNumber: 5,
    title: "Git Collaboration",
    objective: "Branching",
    difficulty: "standard",
    estimatedMinutes: 90,
    starterUrl: null,
    kind: "required",
    submissionStatus: "changes_requested", // Revision Needed: included
    submissionAcceptedAt: null,
  },
];

const catchUp = deriveCatchUpOptions(testSessions, testMissions, 7);
assert(catchUp.hasCatchUpNeeded, "deriveCatchUpOptions detects catch-up items");
assert(
  catchUp.missedSessionsWithAsync.length === 1 &&
    catchUp.missedSessionsWithAsync[0]?.id === "s1",
  "Past delivered session with recording is surfaced as an available async alternative",
);
assert(
  catchUp.pendingPastMissions.length === 2 &&
    catchUp.pendingPastMissions.some((m) => m.id === "m2") &&
    catchUp.pendingPastMissions.some((m) => m.id === "m3") &&
    !catchUp.pendingPastMissions.some((m) => m.id === "m1"),
  "Both 'submitted' and 'changes_requested' past missions require attention while 'accepted' is excluded",
);

// Formatting checks
assert(
  formatDayDisplay(0) === "Pre-Launch Orientation",
  "Day 0 formats as Pre-Launch Orientation",
);
assert(formatDayDisplay(42) === "Day 42 of 180", "Day 42 formats cleanly");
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
  "formatSessionTimeWindow formats UTC time window cleanly",
);

console.log("\n=== ALL LEARNING DOMAIN UNIT TESTS PASSED ===");
