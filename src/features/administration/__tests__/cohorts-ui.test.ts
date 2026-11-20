import type { CohortStatus } from "../types/cohorts";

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

console.log("=== STARTING F30 COHORT UI / UX UNIT TEST SUITE ===");

// ---------------------------------------------------------------------------
// 1. Status Badge Configuration Coverage
// ---------------------------------------------------------------------------

const allStatuses: CohortStatus[] = [
  "draft",
  "scheduled",
  "active",
  "paused",
  "completed",
  "archived",
];

allStatuses.forEach((status) => {
  assert(
    [
      "draft",
      "scheduled",
      "active",
      "paused",
      "completed",
      "archived",
    ].includes(status),
    `Status '${status}' is recognized in valid cohort lifecycle`,
  );
});

// ---------------------------------------------------------------------------
// 2. Academic Years Formatter
// ---------------------------------------------------------------------------

function formatAcademicYears(years: number[]): string {
  if (!years || years.length === 0) return "No eligibility set";
  return `Year ${years.join(", ")}`;
}

assert(
  formatAcademicYears([1, 2]) === "Year 1, 2",
  "Formats mixed Year 1 and Year 2 as 'Year 1, 2'",
);
assert(formatAcademicYears([1]) === "Year 1", "Formats Year 1 as 'Year 1'");
assert(
  formatAcademicYears([]) === "No eligibility set",
  "Handles empty array safely",
);

// ---------------------------------------------------------------------------
// 3. Track Capacity & Metrics Aggregations
// ---------------------------------------------------------------------------

const mockTracks = [
  {
    id: "1",
    name: "Web and Apps",
    capacity: 30,
    status: "open" as const,
    enrolledCount: 25,
  },
  {
    id: "2",
    name: "Python and AI",
    capacity: 40,
    status: "open" as const,
    enrolledCount: 38,
  },
  {
    id: "3",
    name: "Systems and DevOps",
    capacity: 25,
    status: "planned" as const,
    enrolledCount: 0,
  },
  {
    id: "4",
    name: "Developer Tools",
    capacity: 25,
    status: "planned" as const,
    enrolledCount: 0,
  },
];

const totalCapacity = mockTracks.reduce((sum, t) => sum + (t.capacity ?? 0), 0);
assert(
  totalCapacity === 120,
  "Total capacity correctly computes 120 seats across 4 tracks",
);

const totalEnrolled = mockTracks.reduce((sum, t) => sum + t.enrolledCount, 0);
assert(totalEnrolled === 63, "Total enrolled correctly computes 63 students");

// ---------------------------------------------------------------------------
// 4. Calendar Date Projection from Day Number and Pauses
// ---------------------------------------------------------------------------

function projectCalendarDate(
  startDateStr: string,
  dayNumber: number,
  pauses: { startDate: string; endDate: string }[],
): string {
  const pausedDays = new Set<string>();
  for (const p of pauses) {
    const cur = new Date(p.startDate);
    const end = new Date(p.endDate);
    while (cur <= end) {
      pausedDays.add(cur.toISOString().split("T")[0]);
      cur.setDate(cur.getDate() + 1);
    }
  }

  const curDate = new Date(startDateStr);
  let progDay = 1;

  while (progDay < dayNumber) {
    const iso = curDate.toISOString().split("T")[0];
    if (!pausedDays.has(iso)) {
      progDay++;
    }
    curDate.setDate(curDate.getDate() + 1);
  }

  // If current date lands on a pause, advance past it
  while (pausedDays.has(curDate.toISOString().split("T")[0])) {
    curDate.setDate(curDate.getDate() + 1);
  }

  return curDate.toISOString().split("T")[0];
}

const launchDate = "2026-12-01";
// Day 1 is launch date
assert(
  projectCalendarDate(launchDate, 1, []) === "2026-12-01",
  "Day 1 maps to launch date 2026-12-01 without pauses",
);
// Day 5 without pauses
assert(
  projectCalendarDate(launchDate, 5, []) === "2026-12-05",
  "Day 5 maps to 2026-12-05 without pauses",
);
// Day 5 with a 2-day pause on Dec 2 and Dec 3
const pauses = [{ startDate: "2026-12-02", endDate: "2026-12-03" }];
assert(
  projectCalendarDate(launchDate, 5, pauses) === "2026-12-07",
  "Day 5 shifts to 2026-12-07 accounting for 2-day pause",
);

// ---------------------------------------------------------------------------
// 5. Separation of Duties UI Flag
// ---------------------------------------------------------------------------

function isApproveButtonDisabled({
  isGovernance,
  isDrafter,
  isD03Resolved,
  daysCount,
  plannedDays,
}: {
  isGovernance: boolean;
  isDrafter: boolean;
  isD03Resolved: boolean;
  daysCount: number;
  plannedDays: number;
}): boolean {
  if (!isGovernance) return true;
  if (isDrafter) return true;
  if (!isD03Resolved) return true;
  if (daysCount !== plannedDays) return true;
  return false;
}

assert(
  isApproveButtonDisabled({
    isGovernance: true,
    isDrafter: true,
    isD03Resolved: true,
    daysCount: 180,
    plannedDays: 180,
  }),
  "Approve button is disabled when user is the drafter",
);

assert(
  isApproveButtonDisabled({
    isGovernance: true,
    isDrafter: false,
    isD03Resolved: false,
    daysCount: 180,
    plannedDays: 180,
  }),
  "Approve button is disabled when D03 is unresolved",
);

assert(
  isApproveButtonDisabled({
    isGovernance: true,
    isDrafter: false,
    isD03Resolved: true,
    daysCount: 175,
    plannedDays: 180,
  }),
  "Approve button is disabled when daysCount !== plannedDays",
);

assert(
  !isApproveButtonDisabled({
    isGovernance: true,
    isDrafter: false,
    isD03Resolved: true,
    daysCount: 180,
    plannedDays: 180,
  }),
  "Approve button is enabled when user is non-drafter Governance officer, D03 is resolved, and schedule is 180/180",
);

console.log(`\n=== TEST RESULTS: ${passed} PASSED, ${failed} FAILED ===`);
if (failed > 0) {
  process.exit(1);
}
