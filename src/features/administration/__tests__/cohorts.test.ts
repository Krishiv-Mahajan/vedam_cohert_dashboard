import {
  createCohortSchema,
  updateCohortSettingsSchema,
  draftCalendarVersionSchema,
  addCalendarPauseSchema,
  approveCohortCalendarSchema,
  updateCohortTrackCapacitySchema,
  transitionCohortStatusSchema,
  validateCreateCohortInput,
  validateUpdateCohortSettingsInput,
  validateDraftCalendarVersionInput,
  validateAddCalendarPauseInput,
  validateApproveCohortCalendarInput,
  validateUpdateCohortTrackCapacityInput,
  validateTransitionCohortStatusInput,
} from "../types/cohorts";

let passed = 0;
let failed = 0;

function assert(condition: boolean, message: string) {
  if (condition) {
    passed++;
    console.log(`✓ PASS: ${message}`);
  } else {
    failed++;
    console.error(`✗ FAIL: ${message}`);
  }
}

console.log(
  "=== STARTING F30 COHORT CONFIGURATION & MANAGEMENT TEST SUITE ===",
);

// ---------------------------------------------------------------------------
// 1. Create Cohort Schema & Intake Rules
// ---------------------------------------------------------------------------

// Test 1: Valid Intake 1 allows Year 1 and Year 2
const validIntake1 = {
  code: "C01",
  name: "Vedam Cohort 01",
  intakeNumber: 1,
  eligibleAcademicYears: [1, 2],
  plannedDays: 180,
  plannedSessions: 26,
  summary: "Inaugural cohort",
};
const res1 = createCohortSchema.safeParse(validIntake1);
assert(
  res1.success,
  "Test 1: Intake 1 allows mixed Year 1 and Year 2 eligibility",
);

// Test 2: Later intakes (Intake 2+) must admit Year 1 only
const invalidIntake2 = {
  code: "C02",
  name: "Vedam Cohort 02",
  intakeNumber: 2,
  eligibleAcademicYears: [1, 2], // Forbidden for intake > 1
  plannedDays: 180,
  plannedSessions: 26,
};
const res2 = createCohortSchema.safeParse(invalidIntake2);
assert(
  !res2.success,
  "Test 2a: Later intake (2) rejects multiple academic years [1, 2]",
);

const validIntake2 = {
  code: "C02",
  name: "Vedam Cohort 02",
  intakeNumber: 2,
  eligibleAcademicYears: [1], // Year 1 only
  plannedDays: 180,
  plannedSessions: 26,
};
const res2b = createCohortSchema.safeParse(validIntake2);
assert(res2b.success, "Test 2b: Later intake (2) accepts first-year only [1]");

// Test 3: Code format validation
const invalidCodeSpaces = { ...validIntake1, code: "C 01" };
assert(
  !createCohortSchema.safeParse(invalidCodeSpaces).success,
  "Test 3a: Rejects code containing spaces",
);

const invalidCodeLower = { ...validIntake1, code: "c01" };
assert(
  !createCohortSchema.safeParse(invalidCodeLower).success,
  "Test 3b: Rejects lowercase code",
);

const validCodeHyphen = { ...validIntake1, code: "COHORT-2027_FALL" };
assert(
  createCohortSchema.safeParse(validCodeHyphen).success,
  "Test 3c: Accepts alphanumeric code with hyphens and underscores",
);

// Test 4: Planned days and sessions constraints
const invalidDaysZero = { ...validIntake1, plannedDays: 0 };
assert(
  !createCohortSchema.safeParse(invalidDaysZero).success,
  "Test 4a: Rejects plannedDays = 0",
);

const invalidDaysNegative = { ...validIntake1, plannedDays: -10 };
assert(
  !createCohortSchema.safeParse(invalidDaysNegative).success,
  "Test 4b: Rejects negative plannedDays",
);

const invalidSessionsNegative = { ...validIntake1, plannedSessions: -1 };
assert(
  !createCohortSchema.safeParse(invalidSessionsNegative).success,
  "Test 4c: Rejects negative plannedSessions",
);

// Test 4d: Update cohort settings schema
const validUpdateSettings = {
  cohortId: "20000000-0000-4000-8000-000000000001",
  name: "Vedam Cohort 01 Updated",
  summary: "Updated summary notes",
};
assert(
  updateCohortSettingsSchema.safeParse(validUpdateSettings).success,
  "Test 4d: updateCohortSettingsSchema accepts valid update",
);
const outcomeUpdateSettings =
  validateUpdateCohortSettingsInput(validUpdateSettings);
assert(
  outcomeUpdateSettings.valid &&
    outcomeUpdateSettings.data?.name === "Vedam Cohort 01 Updated",
  "Test 4e: validateUpdateCohortSettingsInput wrapper returns valid",
);

// Test 4f: Approve cohort calendar schema
const validApproveCal = {
  calendarVersionId: "11000000-0000-4000-8000-000000000001",
};
assert(
  approveCohortCalendarSchema.safeParse(validApproveCal).success,
  "Test 4f: approveCohortCalendarSchema accepts valid UUID",
);

// ---------------------------------------------------------------------------
// 2. Draft Calendar Version Schema
// ---------------------------------------------------------------------------

const validCalendarDraft = {
  cohortId: "20000000-0000-4000-8000-000000000001",
  startDate: "2026-12-01",
  timezone: "Asia/Kolkata",
  changeReason: "Official approved inaugural launch calendar",
};
assert(
  draftCalendarVersionSchema.safeParse(validCalendarDraft).success,
  "Test 5a: Accepts valid calendar draft with YYYY-MM-DD date and timezone",
);

const invalidDateFormat = {
  ...validCalendarDraft,
  startDate: "01-12-2026",
};
assert(
  !draftCalendarVersionSchema.safeParse(invalidDateFormat).success,
  "Test 5b: Rejects invalid date format DD-MM-YYYY",
);

const emptyReason = {
  ...validCalendarDraft,
  changeReason: "   ",
};
assert(
  !draftCalendarVersionSchema.safeParse(emptyReason).success,
  "Test 5c: Rejects empty or whitespace-only change reason",
);

const reason2001Chars = {
  ...validCalendarDraft,
  changeReason: "a".repeat(2001),
};
assert(
  !draftCalendarVersionSchema.safeParse(reason2001Chars).success,
  "Test 5d: Rejects changeReason exceeding 2000 characters",
);

// ---------------------------------------------------------------------------
// 3. Calendar Pauses Schema
// ---------------------------------------------------------------------------

const validPause = {
  calendarVersionId: "11000000-0000-4000-8000-000000000001",
  startDate: "2026-12-20",
  endDate: "2026-12-27",
  reason: "Mid-cohort holiday recess",
};
assert(
  addCalendarPauseSchema.safeParse(validPause).success,
  "Test 6a: Accepts valid pause range where endDate >= startDate",
);

const singleDayPause = {
  ...validPause,
  startDate: "2026-12-25",
  endDate: "2026-12-25",
};
assert(
  addCalendarPauseSchema.safeParse(singleDayPause).success,
  "Test 6b: Accepts single-day pause where endDate == startDate",
);

const invalidPauseOrder = {
  ...validPause,
  startDate: "2026-12-27",
  endDate: "2026-12-20",
};
assert(
  !addCalendarPauseSchema.safeParse(invalidPauseOrder).success,
  "Test 6c: Rejects pause where endDate is earlier than startDate",
);

// ---------------------------------------------------------------------------
// 4. Track Capacity Schema
// ---------------------------------------------------------------------------

const validTrackCapacity = {
  cohortTrackId: "30000000-0000-4000-8000-000000000001",
  cohortId: "20000000-0000-4000-8000-000000000001",
  capacity: 35,
  status: "open" as const,
};
assert(
  updateCohortTrackCapacitySchema.safeParse(validTrackCapacity).success,
  "Test 7a: Accepts valid track capacity update",
);

const invalidCapacityNegative = {
  ...validTrackCapacity,
  capacity: -5,
};
assert(
  !updateCohortTrackCapacitySchema.safeParse(invalidCapacityNegative).success,
  "Test 7b: Rejects negative capacity",
);

const nullCapacityAllowed = {
  ...validTrackCapacity,
  capacity: null,
};
assert(
  updateCohortTrackCapacitySchema.safeParse(nullCapacityAllowed).success,
  "Test 7c: Allows null capacity for uncapped tracks",
);

const invalidTrackStatus = {
  ...validTrackCapacity,
  status: "unknown_status",
};
assert(
  !updateCohortTrackCapacitySchema.safeParse(invalidTrackStatus).success,
  "Test 7d: Rejects unsupported cohort track status",
);

// ---------------------------------------------------------------------------
// 5. Cohort Status Transition Schema
// ---------------------------------------------------------------------------

const validTransition = {
  cohortId: "20000000-0000-4000-8000-000000000001",
  targetStatus: "paused" as const,
  reason: "Scheduled break pause",
};
assert(
  transitionCohortStatusSchema.safeParse(validTransition).success,
  "Test 8a: Accepts valid status transition to 'paused'",
);

const invalidTargetStatus = {
  ...validTransition,
  targetStatus: "deleted",
};
assert(
  !transitionCohortStatusSchema.safeParse(invalidTargetStatus).success,
  "Test 8b: Rejects unsupported cohort status",
);

// ---------------------------------------------------------------------------
// 6. Validator Wrappers
// ---------------------------------------------------------------------------

const outcome1 = validateCreateCohortInput(validIntake1);
assert(
  outcome1.valid && outcome1.data?.code === "C01",
  "Test 9a: validateCreateCohortInput wrapper returns valid",
);

const outcome2 = validateCreateCohortInput(invalidIntake2);
assert(
  !outcome2.valid && Boolean(outcome2.fieldErrors?.eligibleAcademicYears),
  "Test 9b: validateCreateCohortInput returns field errors on invalid intake years",
);

const outcome3 = validateDraftCalendarVersionInput(validCalendarDraft);
assert(
  outcome3.valid && outcome3.data?.startDate === "2026-12-01",
  "Test 9c: validateDraftCalendarVersionInput wrapper returns valid",
);

const outcome4 = validateAddCalendarPauseInput(invalidPauseOrder);
assert(
  !outcome4.valid && Boolean(outcome4.fieldErrors?.endDate),
  "Test 9d: validateAddCalendarPauseInput returns field errors on reversed dates",
);

const outcome5 = validateApproveCohortCalendarInput({
  calendarVersionId: "not-a-uuid",
});
assert(
  !outcome5.valid && Boolean(outcome5.fieldErrors?.calendarVersionId),
  "Test 9e: validateApproveCohortCalendarInput rejects non-UUID",
);

const outcome6 = validateUpdateCohortTrackCapacityInput(validTrackCapacity);
assert(
  outcome6.valid && outcome6.data?.status === "open",
  "Test 9f: validateUpdateCohortTrackCapacityInput wrapper returns valid",
);

const outcome7 = validateTransitionCohortStatusInput(validTransition);
assert(
  outcome7.valid && outcome7.data?.targetStatus === "paused",
  "Test 9g: validateTransitionCohortStatusInput wrapper returns valid",
);

// ---------------------------------------------------------------------------
// 7. Separation of Duties & Launch Gate Logic Simulation
// ---------------------------------------------------------------------------

function simulateCalendarApprovalRules({
  isGovernance,
  isD03Resolved,
  draftedBy,
  actorId,
  daysCount,
  plannedDays,
}: {
  isGovernance: boolean;
  isD03Resolved: boolean;
  draftedBy: string;
  actorId: string;
  daysCount: number;
  plannedDays: number;
}): { allowed: boolean; reason?: string } {
  if (!isGovernance) {
    return { allowed: false, reason: "Unauthorized: governance role required" };
  }
  if (draftedBy === actorId) {
    return {
      allowed: false,
      reason: "Separation of duties: drafter cannot approve own calendar",
    };
  }
  if (!isD03Resolved) {
    return {
      allowed: false,
      reason: "Launch blocked: decision D03 unresolved",
    };
  }
  if (daysCount !== plannedDays) {
    return {
      allowed: false,
      reason: `Schedule incomplete: ${daysCount}/${plannedDays} days configured`,
    };
  }
  return { allowed: true };
}

const drafterActorId = "00000000-0000-0000-0000-000000000001";
const otherGovActorId = "00000000-0000-0000-0000-000000000002";

// Rule A: Drafter cannot approve
const sim1 = simulateCalendarApprovalRules({
  isGovernance: true,
  isD03Resolved: true,
  draftedBy: drafterActorId,
  actorId: drafterActorId,
  daysCount: 180,
  plannedDays: 180,
});
assert(
  Boolean(!sim1.allowed && sim1.reason?.includes("Separation of duties")),
  "Test 10a: Drafter attempting to approve is blocked by separation of duties",
);

// Rule B: Unresolved D03 blocks approval
const sim2 = simulateCalendarApprovalRules({
  isGovernance: true,
  isD03Resolved: false,
  draftedBy: drafterActorId,
  actorId: otherGovActorId,
  daysCount: 180,
  plannedDays: 180,
});
assert(
  Boolean(!sim2.allowed && sim2.reason?.includes("D03 unresolved")),
  "Test 10b: Unresolved D03 blocks calendar approval",
);

// Rule C: Incomplete schedule blocks approval
const sim3 = simulateCalendarApprovalRules({
  isGovernance: true,
  isD03Resolved: true,
  draftedBy: drafterActorId,
  actorId: otherGovActorId,
  daysCount: 90,
  plannedDays: 180,
});
assert(
  Boolean(!sim3.allowed && sim3.reason?.includes("Schedule incomplete")),
  "Test 10c: Incomplete schedule (90/180) blocks calendar approval",
);

// Rule D: Valid unconflicted approval succeeds
const sim4 = simulateCalendarApprovalRules({
  isGovernance: true,
  isD03Resolved: true,
  draftedBy: drafterActorId,
  actorId: otherGovActorId,
  daysCount: 180,
  plannedDays: 180,
});
assert(
  sim4.allowed,
  "Test 10d: Unconflicted governance officer can approve when D03 and days are valid",
);

console.log(`\n=== TEST RESULTS: ${passed} PASSED, ${failed} FAILED ===`);
if (failed > 0) {
  process.exit(1);
}
