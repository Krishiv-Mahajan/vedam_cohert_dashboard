import {
  STANDARD_WEEK_BUDGET_MINUTES,
  FINAL_WEEK_BUDGET_MINUTES,
  getWeekNumberFromDay,
  getDayRangeForWeek,
  getMaxBudgetForWeek,
  calculateWeekWorkloadBudget,
  validateMissionPublication,
} from "../utils/curriculum-budget";
import type {
  CurriculumMissionItem,
  CurriculumSessionItem,
} from "../types/curriculum-editor";

function assert(condition: boolean, message: string) {
  if (!condition) {
    throw new Error(`FAIL: ${message}`);
  }
  console.log(`✓ PASS: ${message}`);
}

console.log("=== F06 CURRICULUM WORKLOAD & PUBLICATION VALIDATION TESTS ===");

// 1. Weekly Workload Planning Budget Constants
assert(
  STANDARD_WEEK_BUDGET_MINUTES === 390,
  "Standard week planning budget is strictly 390 minutes (Feature Book F06)",
);

assert(
  FINAL_WEEK_BUDGET_MINUTES === 360,
  "Final 5-day cap (Days 176–180, Week 26) is strictly 360 minutes (Feature Book F06)",
);

// 2. Week Number Calculation
assert(getWeekNumberFromDay(1) === 1, "Day 1 maps to Week 1");
assert(getWeekNumberFromDay(7) === 1, "Day 7 maps to Week 1");
assert(getWeekNumberFromDay(8) === 2, "Day 8 maps to Week 2");
assert(getWeekNumberFromDay(175) === 25, "Day 175 maps to Week 25");
assert(getWeekNumberFromDay(176) === 26, "Day 176 maps to Week 26 (Final cap)");
assert(getWeekNumberFromDay(180) === 26, "Day 180 maps to Week 26 (Final cap)");

// 3. Day Ranges for Weeks
const week1Range = getDayRangeForWeek(1);
assert(
  week1Range.startDay === 1 && week1Range.endDay === 7,
  "Week 1 spans Days 1 to 7",
);

const week25Range = getDayRangeForWeek(25);
assert(
  week25Range.startDay === 169 && week25Range.endDay === 175,
  "Week 25 spans Days 169 to 175",
);

const week26Range = getDayRangeForWeek(26);
assert(
  week26Range.startDay === 176 && week26Range.endDay === 180,
  "Week 26 spans Days 176 to 180 (5 days total)",
);

// 4. Maximum Budgets per Week
assert(getMaxBudgetForWeek(1) === 390, "Week 1 max budget is 390 minutes");
assert(getMaxBudgetForWeek(25) === 390, "Week 25 max budget is 390 minutes");
assert(getMaxBudgetForWeek(26) === 360, "Week 26 max budget is 360 minutes");

// 5. Workload Budget Calculation with Sessions and Missions
const mockMissions: CurriculumMissionItem[] = [
  {
    id: "m-1",
    cohort_id: "c-1",
    code: "DAY-01-CLI",
    day_number: 1,
    track_id: null,
    session_id: null,
    kind: "required",
    created_by: "u-1",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    versions: [],
    activeVersion: {
      id: "v-1",
      mission_id: "m-1",
      version_number: 1,
      status: "published",
      title: "CLI Fundamentals",
      objective: "Build a CLI",
      build_target: null,
      failure_case: null,
      evidence_requirements: "Repo link",
      starter_url: null,
      difficulty: "foundation",
      estimated_minutes: 120,
      due_day_number: null,
      change_reason: null,
      drafted_by: "u-1",
      published_by: "u-1",
      published_at: new Date().toISOString(),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
    publishedVersion: null,
    prerequisiteIds: [],
    submissionCount: 0,
  },
  {
    id: "m-2",
    cohort_id: "c-1",
    code: "DAY-03-GIT",
    day_number: 3,
    track_id: null,
    session_id: null,
    kind: "required",
    created_by: "u-1",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    versions: [],
    activeVersion: {
      id: "v-2",
      mission_id: "m-2",
      version_number: 1,
      status: "published",
      title: "Git Workflows",
      objective: "Create PR",
      build_target: null,
      failure_case: null,
      evidence_requirements: "PR link",
      starter_url: null,
      difficulty: "standard",
      estimated_minutes: 120,
      due_day_number: null,
      change_reason: null,
      drafted_by: "u-1",
      published_by: "u-1",
      published_at: new Date().toISOString(),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
    publishedVersion: null,
    prerequisiteIds: [],
    submissionCount: 0,
  },
];

const mockSessions: CurriculumSessionItem[] = [
  {
    id: "s-1",
    title: "Workshop: Git Mastery",
    day_number: 2,
    expected_duration_minutes: 90,
    track_id: null,
  },
];

// Week 1 has 120m + 120m missions + 90m session = 330m total (under 390m budget)
const week1Budget = calculateWeekWorkloadBudget(1, mockMissions, mockSessions);
assert(
  week1Budget.totalPlannedMinutes === 330,
  "Week 1 total planned minutes correctly sums missions (240m) and sessions (90m)",
);
assert(
  week1Budget.budgetStatus === "within_budget" && !week1Budget.isOverBudget,
  "Week 1 is within budget with 60 minutes remaining",
);
assert(
  week1Budget.remainingMinutes === 60,
  "Week 1 has exactly 60 minutes remaining of 390m cap",
);

// Over-budget test: Add extra 90 min session to Week 1 -> total 420m > 390m
const overBudgetSessions: CurriculumSessionItem[] = [
  ...mockSessions,
  {
    id: "s-2",
    title: "Second Workshop",
    day_number: 4,
    expected_duration_minutes: 90,
    track_id: null,
  },
];
const week1OverBudget = calculateWeekWorkloadBudget(
  1,
  mockMissions,
  overBudgetSessions,
);
assert(
  week1OverBudget.totalPlannedMinutes === 420,
  "Week 1 correctly sums 420 planned minutes",
);
assert(
  week1OverBudget.isOverBudget &&
    week1OverBudget.budgetStatus === "over_budget",
  "Week 1 correctly flagged as over_budget when exceeding 390m standard cap",
);
assert(
  week1OverBudget.remainingMinutes === -30,
  "Week 1 remainingMinutes is -30 (30 minutes over cap)",
);

// Final Week 26 (360 min cap test)
const week26Missions: CurriculumMissionItem[] = [
  {
    id: "m-26",
    cohort_id: "c-1",
    code: "DAY-178-CAPSTONE",
    day_number: 178,
    track_id: null,
    session_id: null,
    kind: "required",
    created_by: "u-1",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    versions: [],
    activeVersion: {
      id: "v-26",
      mission_id: "m-26",
      version_number: 1,
      status: "published",
      title: "Capstone Defense",
      objective: "Deliver final presentation",
      build_target: null,
      failure_case: null,
      evidence_requirements: "Slide deck and repo",
      starter_url: null,
      difficulty: "stretch",
      estimated_minutes: 360,
      due_day_number: null,
      change_reason: null,
      drafted_by: "u-1",
      published_by: "u-1",
      published_at: new Date().toISOString(),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
    publishedVersion: null,
    prerequisiteIds: [],
    submissionCount: 0,
  },
];

const week26Budget = calculateWeekWorkloadBudget(26, week26Missions, []);
assert(
  week26Budget.maxBudgetMinutes === 360,
  "Week 26 max budget is strictly 360 minutes",
);
assert(
  week26Budget.totalPlannedMinutes === 360,
  "Week 26 exactly matches 360 minute cap",
);
assert(
  week26Budget.budgetStatus === "at_capacity" && !week26Budget.isOverBudget,
  "Week 26 is at_capacity without exceeding the cap",
);

// 6. Elective Tasks Replacement Rule
// An elective task on the same day as a required task replaces it rather than stacking extra minutes
const mockDayWithElective: CurriculumMissionItem[] = [
  {
    id: "m-req",
    cohort_id: "c-1",
    code: "DAY-10-REQ",
    day_number: 10,
    track_id: null,
    session_id: null,
    kind: "required",
    created_by: "u-1",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    versions: [],
    activeVersion: {
      id: "v-req",
      mission_id: "m-req",
      version_number: 1,
      status: "published",
      title: "Standard Architecture",
      objective: "Build arch",
      build_target: null,
      failure_case: null,
      evidence_requirements: "Diagram",
      starter_url: null,
      difficulty: "standard",
      estimated_minutes: 90,
      due_day_number: null,
      change_reason: null,
      drafted_by: "u-1",
      published_by: "u-1",
      published_at: new Date().toISOString(),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
    publishedVersion: null,
    prerequisiteIds: [],
    submissionCount: 0,
  },
  {
    id: "m-elec",
    cohort_id: "c-1",
    code: "DAY-10-ELEC",
    day_number: 10,
    track_id: null,
    session_id: null,
    kind: "elective",
    created_by: "u-1",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    versions: [],
    activeVersion: {
      id: "v-elec",
      mission_id: "m-elec",
      version_number: 1,
      status: "published",
      title: "Alternative Rust Architecture",
      objective: "Build in Rust",
      build_target: null,
      failure_case: null,
      evidence_requirements: "Rust repo",
      starter_url: null,
      difficulty: "stretch",
      estimated_minutes: 120,
      due_day_number: null,
      change_reason: null,
      drafted_by: "u-1",
      published_by: "u-1",
      published_at: new Date().toISOString(),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
    publishedVersion: null,
    prerequisiteIds: [],
    submissionCount: 0,
  },
];

const week2BudgetWithElective = calculateWeekWorkloadBudget(
  2,
  mockDayWithElective,
  [],
);
assert(
  week2BudgetWithElective.missionMinutes === 90,
  "Elective mission does not stack onto required mission on the same day for standard weekly curriculum budget",
);

// 7. Publication Validation Rule
const validDraft = {
  title: "Valid Mission",
  objective: "Comprehensive understanding of Docker",
  evidenceRequirements: "Dockerfile and GitHub Actions run link",
  estimatedMinutes: 90,
};
const validResult = validateMissionPublication(validDraft);
assert(validResult.valid, "Valid mission draft passes publication validation");

const invalidDraft = {
  title: "",
  objective: "",
  evidenceRequirements: "",
  estimatedMinutes: 0,
};
const invalidResult = validateMissionPublication(invalidDraft);
assert(!invalidResult.valid, "Empty mission draft is rejected for publication");
assert(
  invalidResult.errors.length === 4,
  "Validation catches missing title, objective, evidenceRequirements, and 0 estimatedMinutes",
);

console.log("=== ALL CURRICULUM WORKLOAD & PUBLICATION TESTS PASSED ===");
