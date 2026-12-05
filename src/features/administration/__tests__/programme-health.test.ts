import { F29_METRIC_CATALOG } from "../types/reporting";
import {
  aggregateProgrammeHealth,
  calculateAgingBreakdown,
  type RawProgrammeHealthDataset,
} from "../queries/get-programme-health";
import { canAccessProgrammeHealth } from "../utils/admin-authorization";
import type { UserAuthorizationResult } from "@/features/identity/queries/get-user-authorization";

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
  "=== STARTING F29 PROGRAMME HEALTH REPORTING REMEDIATION TEST SUITE (ROUND 2) ===",
);

// ---------------------------------------------------------------------------
// 1. Metric Catalog Completeness and Integrity
// ---------------------------------------------------------------------------

assert(
  F29_METRIC_CATALOG.length >= 15,
  "Test 1.1: F29 metric catalog contains comprehensive metrics",
);

const categories = new Set(F29_METRIC_CATALOG.map((m) => m.category));
assert(
  categories.has("cohort_overview") &&
    categories.has("learner_progress") &&
    categories.has("milestone_health") &&
    categories.has("review_queues") &&
    categories.has("mentor_load") &&
    categories.has("blocker_health"),
  "Test 1.2: All required Feature Book reporting categories are present in catalog",
);

const unavailableMetrics = F29_METRIC_CATALOG.filter(
  (m) => m.calculationType === "unavailable",
);
assert(
  unavailableMetrics.length >= 2,
  "Test 1.3: Documented unavailable metrics (CI latency, support narratives) are explicitly cataloged",
);

for (const um of unavailableMetrics) {
  assert(
    Boolean(um.unavailabilityReason && um.unavailabilityReason.length > 10),
    `Test 1.4: Unavailable metric ${um.id} has documented rationale`,
  );
}

// ---------------------------------------------------------------------------
// 2. Server-side Authorization Rules & Track Lead Scoping Invariants
// ---------------------------------------------------------------------------

const baseUnauth: UserAuthorizationResult = {
  isAuthorized: false,
  isStaff: false,
  isStudent: false,
  activeRoles: [],
  cohortMemberships: [],
};

assert(
  !canAccessProgrammeHealth(baseUnauth, "cohort-1"),
  "Test 2.1: Unauthenticated user is denied programme health reporting",
);

const studentUser: UserAuthorizationResult = {
  isAuthorized: true,
  isStaff: false,
  isStudent: true,
  activeRoles: [],
  cohortMemberships: [
    {
      id: "mem-1",
      cohort_id: "cohort-1",
      status: "active",
      academic_year: 2,
    },
  ],
};

assert(
  !canAccessProgrammeHealth(studentUser, "cohort-1"),
  "Test 2.2: Student participant is denied administrative programme health reporting",
);

const scopedCurriculumLead: UserAuthorizationResult = {
  isAuthorized: true,
  isStaff: true,
  isStudent: false,
  activeRoles: [
    {
      id: "rg-cl-1",
      role: "curriculum_lead",
      scope_type: "cohort",
      scope_id: "cohort-alpha",
    },
  ],
  cohortMemberships: [],
};

assert(
  canAccessProgrammeHealth(scopedCurriculumLead, "cohort-alpha"),
  "Test 2.3: Scoped curriculum lead is granted access to designated cohort (cohort-wide)",
);

assert(
  !canAccessProgrammeHealth(scopedCurriculumLead, "cohort-beta"),
  "Test 2.4: Scoped curriculum lead is DENIED cross-cohort reporting access",
);

const globalAdmin: UserAuthorizationResult = {
  isAuthorized: true,
  isStaff: true,
  isStudent: false,
  activeRoles: [
    {
      id: "rg-admin-1",
      role: "platform_admin",
      scope_type: "global",
      scope_id: null,
    },
  ],
  cohortMemberships: [],
};

assert(
  canAccessProgrammeHealth(globalAdmin, "cohort-any"),
  "Test 2.5: Global platform admin is granted access across any cohort",
);

const scopedTrackLead: UserAuthorizationResult = {
  isAuthorized: true,
  isStaff: true,
  isStudent: false,
  activeRoles: [
    {
      id: "rg-tl-1",
      role: "track_lead",
      scope_type: "track",
      scope_id: "track-backend",
    },
  ],
  cohortMemberships: [],
};

assert(
  canAccessProgrammeHealth(scopedTrackLead, "cohort-alpha", "track-backend"),
  "Test 2.6: Scoped track lead is granted access to assigned cohort and track",
);

assert(
  !canAccessProgrammeHealth(scopedTrackLead, "cohort-alpha", "track-frontend"),
  "Test 2.7: Scoped track lead is DENIED access to unassigned track",
);

// P0 Invariant: Track leads are NEVER permitted cohort-wide reporting!
assert(
  !canAccessProgrammeHealth(scopedTrackLead, "cohort-alpha"),
  "Test 2.8: Track lead is strictly DENIED cohort-wide report when trackId is omitted",
);

assert(
  !canAccessProgrammeHealth(scopedTrackLead, "cohort-alpha", undefined),
  "Test 2.9: Track lead is strictly DENIED cohort-wide report with undefined trackId",
);

const cohortTrackLead: UserAuthorizationResult = {
  isAuthorized: true,
  isStaff: true,
  isStudent: false,
  activeRoles: [
    {
      id: "rg-ctl-1",
      role: "track_lead",
      scope_type: "cohort_track",
      scope_id: "cohort-alpha:track-backend",
    },
  ],
  cohortMemberships: [],
};

assert(
  canAccessProgrammeHealth(cohortTrackLead, "cohort-alpha", "track-backend"),
  "Test 2.10a: Cohort-track lead is granted access to assigned cohort and track",
);

assert(
  !canAccessProgrammeHealth(cohortTrackLead, "cohort-beta", "track-backend"),
  "Test 2.10: Cohort-track lead is DENIED reporting access in unassigned cohort",
);

const expiredTrackLead: UserAuthorizationResult = {
  isAuthorized: false,
  isStaff: false,
  isStudent: false,
  activeRoles: [],
  cohortMemberships: [],
};

assert(
  !canAccessProgrammeHealth(expiredTrackLead, "cohort-alpha", "track-backend"),
  "Test 2.11: Expired/revoked track lead grant is strictly denied reporting access",
);

// ---------------------------------------------------------------------------
// 3. Aging Breakdown Calculation
// ---------------------------------------------------------------------------

const now = new Date("2026-11-21T12:00:00Z");
const sampleTimestamps = [
  new Date("2026-11-21T06:00:00Z").toISOString(), // 6h ago -> under24h
  new Date("2026-11-20T08:00:00Z").toISOString(), // 28h ago -> between24hAnd48h
  new Date("2026-11-19T06:00:00Z").toISOString(), // 54h ago -> between48hAnd72h
  new Date("2026-11-17T12:00:00Z").toISOString(), // 96h ago -> over72h
];

const aging = calculateAgingBreakdown(sampleTimestamps, now);
assert(
  aging.under24h === 1 &&
    aging.between24hAnd48h === 1 &&
    aging.between48hAnd72h === 1 &&
    aging.over72h === 1,
  "Test 3.1: calculateAgingBreakdown distributes timestamps into correct 24h buckets",
);
assert(
  aging.oldestPendingHours === 96,
  "Test 3.2: oldestPendingHours accurately computes max age in hours",
);

// ---------------------------------------------------------------------------
// 4. Zero-Denominator Safety on Empty Cohorts
// ---------------------------------------------------------------------------

const emptyDataset: RawProgrammeHealthDataset = {
  cohort: {
    id: "cohort-empty",
    code: "C-EMPTY",
    name: "Empty Cohort",
    status: "draft",
    intake_number: 99,
    updated_at: now.toISOString(),
  },
  memberships: [],
  missions: [],
  submissions: [],
  contributionClaims: [],
  pods: [],
  podMemberships: [],
  mentorGrants: [],
  blockers: [],
};

const emptyReport = aggregateProgrammeHealth(
  emptyDataset,
  { cohortId: "cohort-empty" },
  now,
);
assert(
  emptyReport.overview.totalLearners === 0 &&
    emptyReport.overview.retentionRate === 0,
  "Test 4.1: Empty cohort yields 0 learners and 0% retention without crashing",
);
assert(
  emptyReport.progress.overallCompletionRate === 0 &&
    Boolean(
      emptyReport.progress.progressDistribution?.every((b) => b.count === 0),
    ),
  "Test 4.2: Empty cohort yields 0% completion rate and empty distribution without NaN",
);
assert(
  emptyReport.mentorLoad.averageLearnersPerMentor === 0 &&
    emptyReport.mentorLoad.minLearnersPerMentor === 0 &&
    emptyReport.mentorLoad.maxLearnersPerMentor === 0,
  "Test 4.3: Empty mentor load safely reports 0 without division by zero",
);
assert(
  emptyReport.blockers.averageResolutionTimeHours === null &&
    emptyReport.blockers.overdueBlockersCount === 0,
  "Test 4.4: Empty blockers safely reports null resolution time",
);

// ---------------------------------------------------------------------------
// 5. Multi-Track Denominator Deflation & 100% Attainability Test
// ---------------------------------------------------------------------------

const trackBackend = "track-backend";
const trackFrontend = "track-frontend";

const multiTrackDataset: RawProgrammeHealthDataset = {
  cohort: {
    id: "cohort-multitrack",
    code: "C-MULTI",
    name: "Multi-Track Cohort",
    status: "active",
    intake_number: 1,
    updated_at: "2026-11-20T10:00:00Z",
  },
  memberships: [
    // 3 Backend learners
    {
      id: "mem-b1",
      status: "active",
      academic_year: 2,
      updated_at: "2026-11-20T10:00:00Z",
    },
    {
      id: "mem-b2",
      status: "active",
      academic_year: 2,
      updated_at: "2026-11-20T10:00:00Z",
    },
    {
      id: "mem-b3",
      status: "active",
      academic_year: 2,
      updated_at: "2026-11-20T10:00:00Z",
    },
    // 3 Frontend learners
    {
      id: "mem-f1",
      status: "active",
      academic_year: 3,
      updated_at: "2026-11-20T10:00:00Z",
    },
    {
      id: "mem-f2",
      status: "active",
      academic_year: 3,
      updated_at: "2026-11-20T10:00:00Z",
    },
    {
      id: "mem-f3",
      status: "active",
      academic_year: 3,
      updated_at: "2026-11-20T10:00:00Z",
    },
  ],
  trackPlacements: [
    { membership_id: "mem-b1", track_id: trackBackend },
    { membership_id: "mem-b2", track_id: trackBackend },
    { membership_id: "mem-b3", track_id: trackBackend },
    { membership_id: "mem-f1", track_id: trackFrontend },
    { membership_id: "mem-f2", track_id: trackFrontend },
    { membership_id: "mem-f3", track_id: trackFrontend },
  ],
  programmeDay: 45,
  missions: [
    // 2 Common required missions (due Day 10, Day 20)
    {
      id: "mis-c1",
      code: "C01",
      day_number: 10,
      due_day_number: 10,
      kind: "required",
      track_id: null,
      updated_at: "2026-11-20T10:00:00Z",
      published_title: "Git",
    },
    {
      id: "mis-c2",
      code: "C02",
      day_number: 20,
      due_day_number: 20,
      kind: "required",
      track_id: null,
      updated_at: "2026-11-20T10:00:00Z",
      published_title: "Linux",
    },
    // 2 Backend required missions (due Day 30, Day 40)
    {
      id: "mis-b1",
      code: "B01",
      day_number: 30,
      due_day_number: 30,
      kind: "required",
      track_id: trackBackend,
      updated_at: "2026-11-20T10:00:00Z",
      published_title: "APIs",
    },
    {
      id: "mis-b2",
      code: "B02",
      day_number: 40,
      due_day_number: 40,
      kind: "required",
      track_id: trackBackend,
      updated_at: "2026-11-20T10:00:00Z",
      published_title: "SQL",
    },
    // 2 Frontend required missions (due Day 30, Day 40)
    {
      id: "mis-f1",
      code: "F01",
      day_number: 30,
      due_day_number: 30,
      kind: "required",
      track_id: trackFrontend,
      updated_at: "2026-11-20T10:00:00Z",
      published_title: "React",
    },
    {
      id: "mis-f2",
      code: "F02",
      day_number: 40,
      due_day_number: 40,
      kind: "required",
      track_id: trackFrontend,
      updated_at: "2026-11-20T10:00:00Z",
      published_title: "Tailwind",
    },
  ],
  submissions: [
    // All 3 Backend learners have completed ALL their eligible required missions (C01, C02, B01, B02)
    {
      id: "s-b1-1",
      membership_id: "mem-b1",
      mission_id: "mis-c1",
      status: "accepted",
      accepted_at: "2026-11-10T00:00:00Z",
      updated_at: "2026-11-10T00:00:00Z",
    },
    {
      id: "s-b1-2",
      membership_id: "mem-b1",
      mission_id: "mis-c2",
      status: "accepted",
      accepted_at: "2026-11-15T00:00:00Z",
      updated_at: "2026-11-15T00:00:00Z",
    },
    {
      id: "s-b1-3",
      membership_id: "mem-b1",
      mission_id: "mis-b1",
      status: "accepted",
      accepted_at: "2026-11-20T00:00:00Z",
      updated_at: "2026-11-20T00:00:00Z",
    },
    {
      id: "s-b1-4",
      membership_id: "mem-b1",
      mission_id: "mis-b2",
      status: "accepted",
      accepted_at: "2026-11-20T00:00:00Z",
      updated_at: "2026-11-20T00:00:00Z",
    },

    {
      id: "s-b2-1",
      membership_id: "mem-b2",
      mission_id: "mis-c1",
      status: "accepted",
      accepted_at: "2026-11-10T00:00:00Z",
      updated_at: "2026-11-10T00:00:00Z",
    },
    {
      id: "s-b2-2",
      membership_id: "mem-b2",
      mission_id: "mis-c2",
      status: "accepted",
      accepted_at: "2026-11-15T00:00:00Z",
      updated_at: "2026-11-15T00:00:00Z",
    },
    {
      id: "s-b2-3",
      membership_id: "mem-b2",
      mission_id: "mis-b1",
      status: "accepted",
      accepted_at: "2026-11-20T00:00:00Z",
      updated_at: "2026-11-20T00:00:00Z",
    },
    {
      id: "s-b2-4",
      membership_id: "mem-b2",
      mission_id: "mis-b2",
      status: "accepted",
      accepted_at: "2026-11-20T00:00:00Z",
      updated_at: "2026-11-20T00:00:00Z",
    },

    {
      id: "s-b3-1",
      membership_id: "mem-b3",
      mission_id: "mis-c1",
      status: "accepted",
      accepted_at: "2026-11-10T00:00:00Z",
      updated_at: "2026-11-10T00:00:00Z",
    },
    {
      id: "s-b3-2",
      membership_id: "mem-b3",
      mission_id: "mis-c2",
      status: "accepted",
      accepted_at: "2026-11-15T00:00:00Z",
      updated_at: "2026-11-15T00:00:00Z",
    },
    {
      id: "s-b3-3",
      membership_id: "mem-b3",
      mission_id: "mis-b1",
      status: "accepted",
      accepted_at: "2026-11-20T00:00:00Z",
      updated_at: "2026-11-20T00:00:00Z",
    },
    {
      id: "s-b3-4",
      membership_id: "mem-b3",
      mission_id: "mis-b2",
      status: "accepted",
      accepted_at: "2026-11-20T00:00:00Z",
      updated_at: "2026-11-20T00:00:00Z",
    },

    // All 3 Frontend learners have completed ALL their eligible required missions (C01, C02, F01, F02)
    {
      id: "s-f1-1",
      membership_id: "mem-f1",
      mission_id: "mis-c1",
      status: "accepted",
      accepted_at: "2026-11-10T00:00:00Z",
      updated_at: "2026-11-10T00:00:00Z",
    },
    {
      id: "s-f1-2",
      membership_id: "mem-f1",
      mission_id: "mis-c2",
      status: "accepted",
      accepted_at: "2026-11-15T00:00:00Z",
      updated_at: "2026-11-15T00:00:00Z",
    },
    {
      id: "s-f1-3",
      membership_id: "mem-f1",
      mission_id: "mis-f1",
      status: "accepted",
      accepted_at: "2026-11-20T00:00:00Z",
      updated_at: "2026-11-20T00:00:00Z",
    },
    {
      id: "s-f1-4",
      membership_id: "mem-f1",
      mission_id: "mis-f2",
      status: "accepted",
      accepted_at: "2026-11-20T00:00:00Z",
      updated_at: "2026-11-20T00:00:00Z",
    },

    {
      id: "s-f2-1",
      membership_id: "mem-f2",
      mission_id: "mis-c1",
      status: "accepted",
      accepted_at: "2026-11-10T00:00:00Z",
      updated_at: "2026-11-10T00:00:00Z",
    },
    {
      id: "s-f2-2",
      membership_id: "mem-f2",
      mission_id: "mis-c2",
      status: "accepted",
      accepted_at: "2026-11-15T00:00:00Z",
      updated_at: "2026-11-15T00:00:00Z",
    },
    {
      id: "s-f2-3",
      membership_id: "mem-f2",
      mission_id: "mis-f1",
      status: "accepted",
      accepted_at: "2026-11-20T00:00:00Z",
      updated_at: "2026-11-20T00:00:00Z",
    },
    {
      id: "s-f2-4",
      membership_id: "mem-f2",
      mission_id: "mis-f2",
      status: "accepted",
      accepted_at: "2026-11-20T00:00:00Z",
      updated_at: "2026-11-20T00:00:00Z",
    },

    {
      id: "s-f3-1",
      membership_id: "mem-f3",
      mission_id: "mis-c1",
      status: "accepted",
      accepted_at: "2026-11-10T00:00:00Z",
      updated_at: "2026-11-10T00:00:00Z",
    },
    {
      id: "s-f3-2",
      membership_id: "mem-f3",
      mission_id: "mis-c2",
      status: "accepted",
      accepted_at: "2026-11-15T00:00:00Z",
      updated_at: "2026-11-15T00:00:00Z",
    },
    {
      id: "s-f3-3",
      membership_id: "mem-f3",
      mission_id: "mis-f1",
      status: "accepted",
      accepted_at: "2026-11-20T00:00:00Z",
      updated_at: "2026-11-20T00:00:00Z",
    },
    {
      id: "s-f3-4",
      membership_id: "mem-f3",
      mission_id: "mis-f2",
      status: "accepted",
      accepted_at: "2026-11-20T00:00:00Z",
      updated_at: "2026-11-20T00:00:00Z",
    },
  ],
  contributionClaims: [],
  pods: [],
  podMemberships: [],
  mentorGrants: [],
  blockers: [],
};

const multiTrackReport = aggregateProgrammeHealth(
  multiTrackDataset,
  { cohortId: "cohort-multitrack" },
  now,
);

assert(
  multiTrackReport.progress.totalEligibleRequiredSubmissions === 24,
  "Test 5.1: Multi-track totalEligibleRequiredSubmissions is 24 (6 learners * 4 eligible missions), NOT 36 (inflated)",
);

assert(
  multiTrackReport.progress.acceptedSubmissionsCount === 24,
  "Test 5.2: Multi-track acceptedSubmissionsCount is 24",
);

assert(
  multiTrackReport.progress.overallCompletionRate === 100.0,
  "Test 5.3: Overall completion rate reaches 100.0% when all learners complete their track journeys (NO 50-60% artificial cap!)",
);

const b100 = multiTrackReport.progress.progressDistribution?.find(
  (b) => b.range === "100%",
);
assert(
  b100?.count === 6 && b100?.percentage === 100.0,
  "Test 5.4: All 6 learners are placed in 100% progress bucket, eliminating tier compression",
);

// ---------------------------------------------------------------------------
// 6. Milestone Denominators & Sequential Drop-Off in Multi-Track Cohort
// ---------------------------------------------------------------------------

const misC1 = multiTrackReport.milestones.milestones.find(
  (m) => m.code === "C01",
);
const misC2 = multiTrackReport.milestones.milestones.find(
  (m) => m.code === "C02",
);
const misB1 = multiTrackReport.milestones.milestones.find(
  (m) => m.code === "B01",
);
const misB2 = multiTrackReport.milestones.milestones.find(
  (m) => m.code === "B02",
);
const misF1 = multiTrackReport.milestones.milestones.find(
  (m) => m.code === "F01",
);

assert(
  misC1?.eligibleLearnersCount === 6 && misC1?.completionRate === 100.0,
  "Test 6.1: Common milestone C01 denominator is all 6 active cohort learners (100% rate)",
);

assert(
  misC2?.eligibleLearnersCount === 6 && misC2?.completionRate === 100.0,
  "Test 6.1b: Common milestone C02 denominator is all 6 active cohort learners (100% rate)",
);

assert(
  misB1?.eligibleLearnersCount === 3 && misB1?.completionRate === 100.0,
  "Test 6.2: Backend milestone B01 denominator is strictly 3 Backend learners (100% rate, NOT 50%)",
);

assert(
  misF1?.eligibleLearnersCount === 3 && misF1?.completionRate === 100.0,
  "Test 6.3: Frontend milestone F01 denominator is strictly 3 Frontend learners (100% rate, NOT 50%)",
);

assert(
  misB1?.sequenceScope === "track" &&
    misB1?.precedingMissionCode === null &&
    misB1?.dropOffFromPrevious === 0,
  "Test 6.4: First milestone in track sequence (B01) does NOT compare against common or parallel track milestones",
);

assert(
  misB2?.precedingMissionCode === "B01" &&
    misB2?.dropOffFromPrevious === 0 &&
    misB2?.dropOffRate === 0,
  "Test 6.5: Subsequent milestone B02 correctly chains to B01 in same sequence with 0 drop-off",
);

assert(
  misF1?.precedingMissionCode === null && misF1?.dropOffFromPrevious === 0,
  "Test 6.6: First milestone in Frontend track sequence (F01) does NOT compare against Backend milestone B02",
);

// ---------------------------------------------------------------------------
// 7. Track-Filtered Scope Isolation & Differencing Protection Test
// ---------------------------------------------------------------------------

const trackFilteredReport = aggregateProgrammeHealth(
  multiTrackDataset,
  { cohortId: "cohort-multitrack", trackId: trackBackend },
  now,
);

assert(
  trackFilteredReport.metadata.scopedPopulation === 3,
  "Test 7.1: Track-filtered report identifies scoped population as 3 active learners",
);

assert(
  trackFilteredReport.metadata.isSmallGroupSuppressed === true &&
    trackFilteredReport.mentorLoad.isPrivacySuppressed === true,
  "Test 7.2: Track-filtered small group (< 5 in track) triggers privacy suppression even when cohort has 6 total students",
);

assert(
  multiTrackReport.metadata.isDifferencingProtected === true,
  "Test 7.3: Differencing protection flag is enabled on cohort report when cohort contains complementary small tracks",
);

assert(
  multiTrackReport.metadata.isDifferencingProtected === true &&
    multiTrackReport.mentorLoad.isPrivacySuppressed === true &&
    multiTrackReport.mentorLoad.workloadDistribution === null,
  "Test 7.4: Differencing protection enforces complementary suppression of mentor workloads in cohort report (null, not false empty array)",
);

// ---------------------------------------------------------------------------
// 8. Calendar-Aware Falling Behind Logic
// ---------------------------------------------------------------------------

const unstartedDataset: RawProgrammeHealthDataset = {
  ...multiTrackDataset,
  programmeDay: null,
  submissions: [],
};

const unstartedReport = aggregateProgrammeHealth(
  unstartedDataset,
  { cohortId: "cohort-multitrack" },
  now,
);

assert(
  unstartedReport.progress.fallingBehindCount === 0 &&
    unstartedReport.metadata.calendarStatus === "no_calendar",
  "Test 8.1: Cohort with no approved calendar reports 0 falling behind learners and status 'no_calendar'",
);

const day15Dataset: RawProgrammeHealthDataset = {
  ...multiTrackDataset,
  programmeDay: 15,
  submissions: [
    {
      id: "s-1",
      membership_id: "mem-b1",
      mission_id: "mis-c1",
      status: "accepted",
      accepted_at: "2026-11-10T00:00:00Z",
      updated_at: "2026-11-10T00:00:00Z",
    },
    {
      id: "s-2",
      membership_id: "mem-b2",
      mission_id: "mis-c1",
      status: "accepted",
      accepted_at: "2026-11-10T00:00:00Z",
      updated_at: "2026-11-10T00:00:00Z",
    },
  ],
};

const day15Report = aggregateProgrammeHealth(
  day15Dataset,
  { cohortId: "cohort-multitrack" },
  now,
);

assert(
  day15Report.progress.fallingBehindCount === 4 &&
    day15Report.progress.fallingBehindCriteria.includes("due by Day 15"),
  "Test 8.2: Calendar Day 15 evaluates only milestones due by Day 15; exactly 4 learners falling behind",
);

// ---------------------------------------------------------------------------
// 9. Aggregation RPC Dataset & Scoped Isolation
// ---------------------------------------------------------------------------

const rpcMockDataset: RawProgrammeHealthDataset = {
  cohort: multiTrackDataset.cohort,
  memberships: multiTrackDataset.memberships,
  missions: multiTrackDataset.missions,
  submissions: multiTrackDataset.submissions,
  trackPlacements: [
    { membership_id: "mem-b1", track_id: trackBackend },
    { membership_id: "mem-b2", track_id: trackBackend },
    { membership_id: "mem-b3", track_id: trackBackend },
  ],
  programmeDay: 30,
  contributionQueueAggregate: {
    pending_count: 5,
    submitted_count: 2,
    evidence_checks_count: 1,
    in_review_count: 1,
    awaiting_signoff_count: 1,
    pending_timestamps: [
      new Date("2026-11-21T08:00:00Z").toISOString(),
      new Date("2026-11-20T08:00:00Z").toISOString(),
    ],
  },
  mentorLoadAggregate: {
    active_mentors_count: 2,
    total_active_pods: 2,
    unassigned_learners_count: 0,
    workload_distribution: [
      {
        mentor_id: "m-1",
        mentor_name: "Mentor A",
        assigned_pods_count: 1,
        active_learners_count: 2,
      },
      {
        mentor_id: "m-2",
        mentor_name: "Mentor B",
        assigned_pods_count: 1,
        active_learners_count: 1,
      },
    ],
    is_privacy_suppressed: true,
  },
  blockers: [],
};

const rpcReport = aggregateProgrammeHealth(
  rpcMockDataset,
  { cohortId: "cohort-multitrack", trackId: trackBackend },
  now,
);

assert(
  rpcReport.reviewQueues.contributionQueue.pendingCount === 5 &&
    rpcReport.reviewQueues.contributionQueue.status === "available",
  "Test 9.1: Aggregation RPC contribution queue data is consumed seamlessly",
);

assert(
  rpcReport.mentorLoad.activeMentorsCount === 2 &&
    rpcReport.mentorLoad.status === "available" &&
    rpcReport.mentorLoad.workloadDistribution === null &&
    rpcReport.mentorLoad.isPrivacySuppressed === true,
  "Test 9.2: Aggregation RPC mentor load enforces database-level privacy suppression (workload distribution null, not empty array)",
);

assert(
  rpcReport.metadata.sourceAvailability.contributions === "available" &&
    rpcReport.metadata.sourceAvailability.mentorship === "available" &&
    rpcReport.metadata.sourceAvailability.calendar === "available",
  "Test 9.3: Metadata sourceAvailability records all active domains as available",
);

// ---------------------------------------------------------------------------
// 10. Privacy Boundary: Absence of Confidential Records
// ---------------------------------------------------------------------------

const fullReportJson = JSON.stringify(rpcReport);
assert(
  !fullReportJson.includes("email") &&
    !fullReportJson.includes("@vedam.test") &&
    !fullReportJson.includes("support_case") &&
    !fullReportJson.includes("pastoral"),
  "Test 10.1: Report payload strictly excludes email addresses, user contact details, and confidential support narratives",
);

// ---------------------------------------------------------------------------
// 11. Differencing Attack Vectors (Round 4 Privacy Review)
// ---------------------------------------------------------------------------

function createTrackCohortDataset(
  trackDist: Array<{ trackId: string; count: number }>,
): RawProgrammeHealthDataset {
  const memberships: RawProgrammeHealthDataset["memberships"] = [];
  const trackPlacements: NonNullable<
    RawProgrammeHealthDataset["trackPlacements"]
  > = [];
  const pods: NonNullable<RawProgrammeHealthDataset["pods"]> = [];
  const podMemberships: NonNullable<
    RawProgrammeHealthDataset["podMemberships"]
  > = [];
  const mentorGrants: NonNullable<RawProgrammeHealthDataset["mentorGrants"]> =
    [];

  let memberIdx = 1;
  let podIdx = 1;

  for (const { trackId, count } of trackDist) {
    const podId = `pod-${trackId}-${podIdx++}`;
    pods.push({
      id: podId,
      name: `Pod ${trackId}`,
      status: "active",
      updated_at: now.toISOString(),
    });
    mentorGrants.push({
      id: `rg-mentor-${trackId}`,
      user_id: `mentor-${trackId}`,
      scope_type: "pod",
      scope_id: podId,
      mentor_name: `Mentor for ${trackId}`,
    });

    for (let i = 0; i < count; i++) {
      const mId = `mem-${trackId}-${memberIdx++}`;
      memberships.push({
        id: mId,
        status: "active",
        academic_year: 2026,
        updated_at: now.toISOString(),
      });
      trackPlacements.push({ membership_id: mId, track_id: trackId });
      podMemberships.push({
        id: `pm-${mId}`,
        pod_id: podId,
        membership_id: mId,
        status: "active",
      });
    }
  }

  return {
    cohort: {
      id: "cohort-diff-test",
      code: "C-DIFF",
      name: "Differencing Cohort",
      status: "active",
      intake_number: 1,
      updated_at: now.toISOString(),
    },
    memberships,
    missions: [
      {
        id: "m-c1",
        code: "C01",
        day_number: 1,
        due_day_number: 5,
        kind: "required",
        track_id: null,
        updated_at: now.toISOString(),
      },
    ],
    submissions: [],
    trackPlacements,
    pods,
    podMemberships,
    mentorGrants,
    blockers: [],
  };
}

// Vector 1: Cohort of 23 with Track A (20) and Track B (3)
const ds23 = createTrackCohortDataset([
  { trackId: "track-A", count: 20 },
  { trackId: "track-B", count: 3 },
]);
const rTrackA = aggregateProgrammeHealth(
  ds23,
  { cohortId: "cohort-diff-test", trackId: "track-A" },
  now,
);
const rTrackB = aggregateProgrammeHealth(
  ds23,
  { cohortId: "cohort-diff-test", trackId: "track-B" },
  now,
);
const rCohort23 = aggregateProgrammeHealth(
  ds23,
  { cohortId: "cohort-diff-test" },
  now,
);

assert(
  rTrackB.metadata.isSmallGroupSuppressed === true,
  "Vector 1.1: Track B (3) is recognized as small group",
);
assert(
  rTrackB.mentorLoad.workloadDistribution === null,
  "Vector 1.2: Track B workload distribution is suppressed (null, not false 0)",
);
assert(
  rTrackA.metadata.isSmallGroupSuppressed === false,
  "Vector 1.3: Track A (20) is not a small group",
);
assert(
  rTrackA.mentorLoad.workloadDistribution !== null &&
    rTrackA.mentorLoad.workloadDistribution.length === 1,
  "Vector 1.4: Track A workload distribution is visible",
);
assert(
  rCohort23.metadata.isDifferencingProtected === true,
  "Vector 1.5: Cohort report enables differencing protection",
);
assert(
  rCohort23.mentorLoad.workloadDistribution === null,
  "Vector 1.6: Cohort report enforces complementary suppression of workloads (null)",
);
assert(
  rCohort23.mentorLoad.workloadDistribution === null &&
    rTrackA.mentorLoad.workloadDistribution !== null,
  "Vector 1.7: Subtraction attack fails (cannot subtract when cohort returns null)",
);

// Vector 2: Cohort of 12 with Track A (7) and Track B (5)
const ds12 = createTrackCohortDataset([
  { trackId: "track-A", count: 7 },
  { trackId: "track-B", count: 5 },
]);
const r12TrackA = aggregateProgrammeHealth(
  ds12,
  { cohortId: "cohort-diff-test", trackId: "track-A" },
  now,
);
const r12TrackB = aggregateProgrammeHealth(
  ds12,
  { cohortId: "cohort-diff-test", trackId: "track-B" },
  now,
);
const r12Cohort = aggregateProgrammeHealth(
  ds12,
  { cohortId: "cohort-diff-test" },
  now,
);

assert(
  r12TrackA.metadata.isSmallGroupSuppressed === false &&
    r12TrackA.mentorLoad.workloadDistribution !== null &&
    r12TrackA.mentorLoad.workloadDistribution.length === 1,
  "Vector 2.1: Track A (7) unsuppressed",
);
assert(
  r12TrackB.metadata.isSmallGroupSuppressed === false &&
    r12TrackB.mentorLoad.workloadDistribution !== null &&
    r12TrackB.mentorLoad.workloadDistribution.length === 1,
  "Vector 2.2: Track B (5) unsuppressed",
);
assert(
  r12Cohort.metadata.isDifferencingProtected === false &&
    r12Cohort.mentorLoad.workloadDistribution !== null &&
    r12Cohort.mentorLoad.workloadDistribution.length === 2,
  "Vector 2.3: Cohort (12) unsuppressed when no small track exists",
);

// Vector 3: Cohort of 8 with Track A (5) and Track B (3)
const ds8 = createTrackCohortDataset([
  { trackId: "track-A", count: 5 },
  { trackId: "track-B", count: 3 },
]);
const r8TrackB = aggregateProgrammeHealth(
  ds8,
  { cohortId: "cohort-diff-test", trackId: "track-B" },
  now,
);
const r8Cohort = aggregateProgrammeHealth(
  ds8,
  { cohortId: "cohort-diff-test" },
  now,
);

assert(
  r8TrackB.metadata.isSmallGroupSuppressed === true &&
    r8TrackB.mentorLoad.workloadDistribution === null,
  "Vector 3.1: Track B (3) suppressed (null)",
);
assert(
  r8Cohort.metadata.isDifferencingProtected === true &&
    r8Cohort.mentorLoad.workloadDistribution === null,
  "Vector 3.2: Cohort (8) complementary suppression enforced (null)",
);

// Vector 4: Three-track cohort with small complementary group (20, 15, 2)
const ds37 = createTrackCohortDataset([
  { trackId: "track-A", count: 20 },
  { trackId: "track-B", count: 15 },
  { trackId: "track-C", count: 2 },
]);
const r37TrackC = aggregateProgrammeHealth(
  ds37,
  { cohortId: "cohort-diff-test", trackId: "track-C" },
  now,
);
const r37Cohort = aggregateProgrammeHealth(
  ds37,
  { cohortId: "cohort-diff-test" },
  now,
);

assert(
  r37TrackC.metadata.isSmallGroupSuppressed === true &&
    r37TrackC.mentorLoad.workloadDistribution === null,
  "Vector 4.1: Track C (2) suppressed (null)",
);
assert(
  r37Cohort.metadata.isDifferencingProtected === true &&
    r37Cohort.mentorLoad.workloadDistribution === null,
  "Vector 4.2: 3-track cohort with small track C enforces complementary suppression (null)",
);

// Vector 5: Cohort where all tracks are below threshold (3 and 3)
const ds6 = createTrackCohortDataset([
  { trackId: "track-A", count: 3 },
  { trackId: "track-B", count: 3 },
]);
const r6TrackA = aggregateProgrammeHealth(
  ds6,
  { cohortId: "cohort-diff-test", trackId: "track-A" },
  now,
);
const r6TrackB = aggregateProgrammeHealth(
  ds6,
  { cohortId: "cohort-diff-test", trackId: "track-B" },
  now,
);
const r6Cohort = aggregateProgrammeHealth(
  ds6,
  { cohortId: "cohort-diff-test" },
  now,
);

assert(
  r6TrackA.mentorLoad.workloadDistribution === null,
  "Vector 5.1: Track A (3) suppressed (null)",
);
assert(
  r6TrackB.mentorLoad.workloadDistribution === null,
  "Vector 5.2: Track B (3) suppressed (null)",
);
assert(
  r6Cohort.mentorLoad.workloadDistribution === null,
  "Vector 5.3: Cohort report suppressed due to all small tracks (null)",
);

// Vector 6: Single-track cohort (20 learners)
const dsSingle = createTrackCohortDataset([{ trackId: "track-A", count: 20 }]);
const rSingle = aggregateProgrammeHealth(
  dsSingle,
  { cohortId: "cohort-diff-test" },
  now,
);
assert(
  rSingle.metadata.isDifferencingProtected === false &&
    rSingle.mentorLoad.workloadDistribution !== null &&
    rSingle.mentorLoad.workloadDistribution.length === 1,
  "Vector 6.1: Single large track cohort has no differencing risk",
);

// Vector 7: Cohort-track scoped report
const rScoped = aggregateProgrammeHealth(
  ds23,
  { cohortId: "cohort-diff-test", trackId: "track-B" },
  now,
);
assert(
  rScoped.metadata.trackId === "track-B" &&
    rScoped.metadata.scopedPopulation === 3 &&
    rScoped.mentorLoad.workloadDistribution === null,
  "Vector 7.1: Cohort-track scoped report strictly isolates population and suppresses small group (null)",
);

// Vector 8: Repeated overlapping queries
const rRep1 = aggregateProgrammeHealth(
  ds23,
  { cohortId: "cohort-diff-test" },
  now,
);
const rRep2 = aggregateProgrammeHealth(
  ds23,
  { cohortId: "cohort-diff-test", trackId: "track-A" },
  now,
);
const rRep3 = aggregateProgrammeHealth(
  ds23,
  { cohortId: "cohort-diff-test", trackId: "track-B" },
  now,
);
const rRep4 = aggregateProgrammeHealth(
  ds23,
  { cohortId: "cohort-diff-test" },
  now,
);
assert(
  rRep1.mentorLoad.workloadDistribution === null &&
    rRep2.mentorLoad.workloadDistribution !== null &&
    rRep2.mentorLoad.workloadDistribution.length === 1 &&
    rRep3.mentorLoad.workloadDistribution === null &&
    rRep4.mentorLoad.workloadDistribution === null,
  "Vector 8.1: Repeated queries are deterministic and never leak across cache/invocations",
);

// ---------------------------------------------------------------------------
// 12. Failure Handling Regression Tests
// ---------------------------------------------------------------------------

// 12.1: Successful query with zero submissions
const zeroSubmissionsDataset: RawProgrammeHealthDataset = {
  ...dsSingle,
  submissions: [],
};
const rZeroSubs = aggregateProgrammeHealth(
  zeroSubmissionsDataset,
  { cohortId: "cohort-diff-test" },
  now,
);
assert(
  rZeroSubs.progress.acceptedSubmissionsCount === 0 &&
    rZeroSubs.progress.overallCompletionRate === 0.0,
  "Test 12.1: Zero submissions computes 0% completion without error",
);
const b0_25 = rZeroSubs.progress.progressDistribution?.find(
  (b) => b.range === "0-25%",
);
assert(
  b0_25?.count === 20 &&
    Boolean(
      rZeroSubs.progress.progressDistribution
        ?.filter((b) => b.range !== "0-25%")
        .every((b) => b.count === 0),
    ),
  "Test 12.2: Zero submissions places all 20 learners in 0-25% progress bucket",
);

// 12.2: Populated submissions query
const populatedSubmissionsDataset: RawProgrammeHealthDataset = {
  ...dsSingle,
  submissions: dsSingle.memberships.map((m) => ({
    id: `sub-${m.id}`,
    membership_id: m.id,
    mission_id: "m-c1",
    status: "accepted" as const,
    accepted_at: now.toISOString(),
    updated_at: now.toISOString(),
  })),
};
const rPopSubs = aggregateProgrammeHealth(
  populatedSubmissionsDataset,
  { cohortId: "cohort-diff-test" },
  now,
);
assert(
  rPopSubs.progress.acceptedSubmissionsCount === 20 &&
    rPopSubs.progress.overallCompletionRate === 100.0,
  "Test 12.3: Populated submissions computes 100% completion",
);

// 12.3: Successful query with zero blockers
const zeroBlockersDataset: RawProgrammeHealthDataset = {
  ...dsSingle,
  blockers: [],
};
const rZeroBlockers = aggregateProgrammeHealth(
  zeroBlockersDataset,
  { cohortId: "cohort-diff-test" },
  now,
);
assert(
  rZeroBlockers.blockers.totalBlockers === 0 &&
    rZeroBlockers.blockers.activeBlockersCount === 0 &&
    rZeroBlockers.blockers.status === "empty",
  "Test 12.4: Zero blockers computes status empty without false data",
);

// ---------------------------------------------------------------------------
// 13. Mathematical Differencing Reconstruction Attacks & Boundary Tests (Round 5)
// ---------------------------------------------------------------------------

// 13.1: Vector 23 (20 + 3) Mathematical Reconstructability Test
const ds23Math = createTrackCohortDataset([
  { trackId: "track-A", count: 20 },
  { trackId: "track-B", count: 3 },
]);
const rCohort23Math = aggregateProgrammeHealth(
  ds23Math,
  { cohortId: "cohort-diff-test" },
  now,
);
const rTrackA20Math = aggregateProgrammeHealth(
  ds23Math,
  { cohortId: "cohort-diff-test", trackId: "track-A" },
  now,
);
const rTrackB3Math = aggregateProgrammeHealth(
  ds23Math,
  { cohortId: "cohort-diff-test", trackId: "track-B" },
  now,
);

// Test 13.1a: Mathematical subtraction of workload distributions
// Attacker observes: rCohort23Math.mentorLoad.workloadDistribution = []
// Attacker observes: rTrackA20Math.mentorLoad.workloadDistribution = [{ mentorId: "m-track-A", activeLearnersCount: 20 }]
// Attacker attempts: [] - [{ activeLearnersCount: 20 }] -> Mathematical subtraction fails
assert(
  rCohort23Math.mentorLoad.workloadDistribution === null &&
    rTrackB3Math.mentorLoad.workloadDistribution === null &&
    rTrackA20Math.mentorLoad.workloadDistribution !== null &&
    rTrackA20Math.mentorLoad.workloadDistribution.length === 1,
  "Test 13.1a: Cohort 23 (20+3) mentor workload subtraction is mathematically blocked by null return payload",
);

// Test 13.1b: Unassigned learners differencing suppression
assert(
  rCohort23Math.mentorLoad.unassignedLearnersCount === null &&
    rTrackB3Math.mentorLoad.unassignedLearnersCount === null &&
    rCohort23Math.progress.unassignedLearnersCount === null,
  "Test 13.1b: Unassigned learners count is null on differencing risk and small group to prevent subtraction",
);

// 13.2: Vector 37 (20 + 15 + 2) Multi-Track Subtraction Test
const ds37Math = createTrackCohortDataset([
  { trackId: "track-A", count: 20 },
  { trackId: "track-B", count: 15 },
  { trackId: "track-C", count: 2 },
]);
const rCohort37Math = aggregateProgrammeHealth(
  ds37Math,
  { cohortId: "cohort-diff-test" },
  now,
);
const rTrackA37Math = aggregateProgrammeHealth(
  ds37Math,
  { cohortId: "cohort-diff-test", trackId: "track-A" },
  now,
);
const rTrackB37Math = aggregateProgrammeHealth(
  ds37Math,
  { cohortId: "cohort-diff-test", trackId: "track-B" },
  now,
);
const rTrackC37Math = aggregateProgrammeHealth(
  ds37Math,
  { cohortId: "cohort-diff-test", trackId: "track-C" },
  now,
);

// Both Track A (20) and Track B (15) are unsuppressed
assert(
  rTrackA37Math.mentorLoad.workloadDistribution !== null &&
    rTrackA37Math.mentorLoad.workloadDistribution.length === 1 &&
    rTrackB37Math.mentorLoad.workloadDistribution !== null &&
    rTrackB37Math.mentorLoad.workloadDistribution.length === 1,
  "Test 13.2a: Both large tracks (20 and 15) return unsuppressed workloads",
);
// But Cohort is complementary-suppressed because Track C has 2 (< 5)
assert(
  rCohort37Math.mentorLoad.workloadDistribution === null &&
    rTrackC37Math.mentorLoad.workloadDistribution === null,
  "Test 13.2b: Cohort 37 suppresses workload to prevent subtraction (Cohort - Track A - Track B != Track C)",
);

// 13.3: Vector 12 (7 + 5) Safe Two-Track Test
const ds12Math = createTrackCohortDataset([
  { trackId: "track-A", count: 7 },
  { trackId: "track-B", count: 5 },
]);
const rCohort12Math = aggregateProgrammeHealth(
  ds12Math,
  { cohortId: "cohort-diff-test" },
  now,
);
const rTrackA12Math = aggregateProgrammeHealth(
  ds12Math,
  { cohortId: "cohort-diff-test", trackId: "track-A" },
  now,
);
const rTrackB12Math = aggregateProgrammeHealth(
  ds12Math,
  { cohortId: "cohort-diff-test", trackId: "track-B" },
  now,
);
assert(
  rCohort12Math.mentorLoad.workloadDistribution !== null &&
    rCohort12Math.mentorLoad.workloadDistribution.length === 2 &&
    rTrackA12Math.mentorLoad.workloadDistribution !== null &&
    rTrackA12Math.mentorLoad.workloadDistribution.length === 1 &&
    rTrackB12Math.mentorLoad.workloadDistribution !== null &&
    rTrackB12Math.mentorLoad.workloadDistribution.length === 1 &&
    rCohort12Math.metadata.isDifferencingProtected === false,
  "Test 13.3: Cohort 12 (7+5) where both groups >= 5 preserves full visibility without false suppression",
);

// 13.4: Vector with Unplaced Active Learners (10 in Track A + 2 Unplaced = 12 total)
const dsUnplacedMath = createTrackCohortDataset([
  { trackId: "track-A", count: 10 },
]);
// Add 2 unplaced active memberships (no track placement)
dsUnplacedMath.memberships.push(
  {
    id: "mem-unplaced-1",
    status: "active",
    academic_year: 2,
    updated_at: now.toISOString(),
  },
  {
    id: "mem-unplaced-2",
    status: "active",
    academic_year: 2,
    updated_at: now.toISOString(),
  },
);
const rUnplacedCohort = aggregateProgrammeHealth(
  dsUnplacedMath,
  { cohortId: "cohort-diff-test" },
  now,
);
assert(
  rUnplacedCohort.metadata.isDifferencingProtected === true &&
    rUnplacedCohort.mentorLoad.workloadDistribution === null,
  "Test 13.4: Unplaced active learners (< 5) trigger differencing protection to prevent Cohort - Track A reconstruction",
);

// 13.5: Blocker Small-Group Attribution Protection
const dsSmallBlocker: RawProgrammeHealthDataset = {
  ...ds23Math,
  blockers: [
    {
      id: "b-1",
      pod_id: "pod-track-B",
      membership_id: "mem-track-B-1",
      status: "escalated",
      created_at: now.toISOString(),
      closed_at: null,
      updated_at: now.toISOString(),
    },
  ],
};
const rTrackBSmallBlocker = aggregateProgrammeHealth(
  dsSmallBlocker,
  { cohortId: "cohort-diff-test", trackId: "track-B" },
  now,
);
assert(
  rTrackBSmallBlocker.blockers.statusBreakdown === null &&
    rTrackBSmallBlocker.blockers.agingUnresolved === null &&
    rTrackBSmallBlocker.blockers.isBreakdownSuppressed === true,
  "Test 13.5: Small track (< 5) suppresses blocker status breakdown and aging (null, not false zero counts)",
);

// 13.6: Contribution Queue Granular Breakdown Suppression
const dsDiffQueue: RawProgrammeHealthDataset = {
  ...ds23Math,
  contributionClaims: [
    {
      id: "c-1",
      status: "in_review",
      submitted_at: now.toISOString(),
      created_at: now.toISOString(),
      updated_at: now.toISOString(),
    },
  ],
};
const rCohortDiffQueue = aggregateProgrammeHealth(
  dsDiffQueue,
  { cohortId: "cohort-diff-test" },
  now,
);
assert(
  rCohortDiffQueue.reviewQueues.contributionQueue.breakdownByStatus === null &&
    rCohortDiffQueue.reviewQueues.contributionQueue.aging === null &&
    rCohortDiffQueue.reviewQueues.contributionQueue.isBreakdownSuppressed ===
      true,
  "Test 13.6: Cohort with differencing risk suppresses granular contribution queue breakdown and timestamps (null)",
);

// ---------------------------------------------------------------------------
// 14. Semantic Privacy Closure & Contract Verification (Round 6)
// ---------------------------------------------------------------------------

// 14.1: Genuine Zero vs Suppressed vs Unavailable States for Workloads
// Case A: Genuine 0 mentors in an unsuppressed cohort (10 learners, 0 mentors)
const dsZeroMentors = createTrackCohortDataset([
  { trackId: "track-A", count: 10 },
]);
dsZeroMentors.mentorGrants = []; // No mentors assigned
const rZeroMentors = aggregateProgrammeHealth(
  dsZeroMentors,
  { cohortId: "cohort-diff-test", trackId: "track-A" },
  now,
);
assert(
  Array.isArray(rZeroMentors.mentorLoad.workloadDistribution) &&
    rZeroMentors.mentorLoad.workloadDistribution.length === 0 &&
    rZeroMentors.mentorLoad.isPrivacySuppressed === false &&
    rZeroMentors.mentorLoad.unassignedLearnersCount === 0,
  "Test 14.1a: Genuine zero mentors returns empty array [] with isPrivacySuppressed=false (not null)",
);

// Case B: Suppressed mentor workloads in small group (3 learners)
const rSuppressedMentors = aggregateProgrammeHealth(
  ds23Math,
  { cohortId: "cohort-diff-test", trackId: "track-B" },
  now,
);
assert(
  rSuppressedMentors.mentorLoad.workloadDistribution === null &&
    rSuppressedMentors.mentorLoad.isPrivacySuppressed === true &&
    rSuppressedMentors.mentorLoad.unassignedLearnersCount === null,
  "Test 14.1b: Privacy-suppressed mentor workloads returns null with isPrivacySuppressed=true (not empty array [])",
);

// Case C: Unavailable mentorship source
const dsUnavailableMentors: RawProgrammeHealthDataset = {
  ...dsZeroMentors,
  sourceStatusOverrides: { mentorship: "unavailable" },
};
const rUnavailableMentors = aggregateProgrammeHealth(
  dsUnavailableMentors,
  { cohortId: "cohort-diff-test", trackId: "track-A" },
  now,
);
assert(
  rUnavailableMentors.mentorLoad.status === "unavailable" &&
    rUnavailableMentors.mentorLoad.activeMentorsCount === null &&
    rUnavailableMentors.mentorLoad.totalPodsCount === null &&
    rUnavailableMentors.mentorLoad.workloadDistribution === null &&
    rUnavailableMentors.mentorLoad.unassignedLearnersCount === null &&
    rUnavailableMentors.mentorLoad.averageLearnersPerMentor === null &&
    rUnavailableMentors.mentorLoad.minLearnersPerMentor === null &&
    rUnavailableMentors.mentorLoad.maxLearnersPerMentor === null &&
    rUnavailableMentors.mentorLoad.isPrivacySuppressed === false &&
    rUnavailableMentors.progress.unassignedLearnersCount === null &&
    rUnavailableMentors.progress.isUnassignedLearnersSuppressed === false &&
    rUnavailableMentors.metadata.sourceAvailability.mentorship ===
      "unavailable" &&
    rUnavailableMentors.metadata.sourceFreshness.mentorship === null &&
    !rUnavailableMentors.metadata.suppressedFields?.includes(
      "mentorLoad.workloadDistribution",
    ),
  "Test 14.1c: Unavailable data source sets explicit status 'unavailable' without conflating with genuine zero or privacy suppression",
);

// 14.2: Genuine Zero vs Suppressed for Contribution Queue
// Genuine zero claims on unsuppressed cohort:
const rZeroClaims = aggregateProgrammeHealth(
  dsSingle,
  { cohortId: "cohort-diff-test", trackId: "track-A" },
  now,
);
assert(
  rZeroClaims.reviewQueues.contributionQueue.breakdownByStatus !== null &&
    rZeroClaims.reviewQueues.contributionQueue.breakdownByStatus.submitted ===
      0 &&
    rZeroClaims.reviewQueues.contributionQueue.breakdownByStatus.inReview ===
      0 &&
    rZeroClaims.reviewQueues.contributionQueue.isBreakdownSuppressed === false,
  "Test 14.2a: Genuine zero contribution claims returns 0 counts with isBreakdownSuppressed=false",
);
// Suppressed claims on differencing cohort:
assert(
  rCohortDiffQueue.reviewQueues.contributionQueue.breakdownByStatus === null &&
    rCohortDiffQueue.reviewQueues.contributionQueue.isBreakdownSuppressed ===
      true,
  "Test 14.2b: Privacy-suppressed contribution queue returns null breakdown with isBreakdownSuppressed=true",
);

// 14.3: Genuine Zero vs Suppressed for Student Blockers
// Genuine zero blockers on unsuppressed scope:
assert(
  rZeroBlockers.blockers.statusBreakdown !== null &&
    rZeroBlockers.blockers.statusBreakdown.open === 0 &&
    rZeroBlockers.blockers.statusBreakdown.escalated === 0 &&
    rZeroBlockers.blockers.isBreakdownSuppressed === false,
  "Test 14.3a: Genuine zero blockers returns 0 counts with isBreakdownSuppressed=false",
);
// Suppressed blockers on small group scope:
assert(
  rTrackBSmallBlocker.blockers.statusBreakdown === null &&
    rTrackBSmallBlocker.blockers.isBreakdownSuppressed === true,
  "Test 14.3b: Privacy-suppressed blockers returns null statusBreakdown with isBreakdownSuppressed=true",
);

// 14.4: Metadata suppressedFields Contract Enumeration
assert(
  Array.isArray(rCohort23Math.metadata.suppressedFields) &&
    rCohort23Math.metadata.suppressedFields.includes(
      "mentorLoad.workloadDistribution",
    ) &&
    rCohort23Math.metadata.suppressedFields.includes(
      "mentorLoad.unassignedLearnersCount",
    ) &&
    rCohort23Math.metadata.suppressedFields.includes(
      "reviewQueues.contributionQueue.breakdownByStatus",
    ),
  "Test 14.4: ReportingMetadata explicitly enumerates all suppressed fields in suppressedFields array",
);

// 14.5: Mentor Load Co-Suppression Invariant
assert(
  rCohort23Math.mentorLoad.averageLearnersPerMentor === null &&
    rCohort23Math.mentorLoad.minLearnersPerMentor === null &&
    rCohort23Math.mentorLoad.maxLearnersPerMentor === null &&
    rCohort23Math.mentorLoad.unassignedLearnersCount === null,
  "Test 14.5: All metrics that could algebraically reconstruct pod sizes (min, max, avg, unassigned) are co-suppressed to null",
);

// 14.6: Global-Role Privileged Residual Risk Mathematical Audit
// Verifies that macro integer counts for cohort (23) minus track A (20) mathematically equals track B (3)
const reconstructedTrackBPopulation =
  rCohort23Math.metadata.scopedPopulation -
  rTrackA20Math.metadata.scopedPopulation;
assert(
  reconstructedTrackBPopulation === 3,
  "Test 14.6a: Active learner roster counts are macro administrative facts (reconstructable by privileged roles with multi-track access)",
);
// But individual mentor assignments are strictly protected (null)
assert(
  rCohort23Math.mentorLoad.workloadDistribution === null &&
    rTrackB3Math.mentorLoad.workloadDistribution === null,
  "Test 14.6b: Granular mentor allocations cannot be algebraically reconstructed because cohort returns null",
);

// ---------------------------------------------------------------------------
// 15. Source Failure Semantics: Genuine Zero vs Suppressed vs Unavailable vs Error
// ---------------------------------------------------------------------------

// 15.1: Unavailable Learning Source
const dsUnavailableLearning: RawProgrammeHealthDataset = {
  ...dsSingle,
  sourceStatusOverrides: { learning: "unavailable" },
};
const rUnavailableLearning = aggregateProgrammeHealth(
  dsUnavailableLearning,
  { cohortId: "cohort-diff-test", trackId: "track-A" },
  now,
);
assert(
  rUnavailableLearning.progress.overallCompletionRate === null &&
    rUnavailableLearning.progress.acceptedSubmissionsCount === null &&
    rUnavailableLearning.progress.progressDistribution === null &&
    rUnavailableLearning.progress.fallingBehindCount === null &&
    rUnavailableLearning.reviewQueues.learningQueue.pendingCount === null &&
    rUnavailableLearning.reviewQueues.learningQueue.aging === null &&
    rUnavailableLearning.reviewQueues.learningQueue.status === "unavailable" &&
    rUnavailableLearning.reviewQueues.totalPendingReviews === null &&
    rUnavailableLearning.milestones.submissionsByStatus === null &&
    rUnavailableLearning.milestones.milestones[0].submittedCount === null &&
    rUnavailableLearning.milestones.milestones[0].acceptedCount === null &&
    rUnavailableLearning.milestones.milestones[0].completionRate === null &&
    rUnavailableLearning.milestones.milestones[0].dropOffFromPrevious ===
      null &&
    rUnavailableLearning.metadata.sourceAvailability.learning ===
      "unavailable" &&
    rUnavailableLearning.metadata.sourceFreshness.learning === null &&
    !rUnavailableLearning.metadata.suppressedFields?.includes(
      "progress.overallCompletionRate",
    ),
  "Test 15.1: Unavailable learning source sets completion, distribution, queues, and milestones to null (not zero)",
);

// 15.2: Unavailable Contributions Source
const dsUnavailableContributions: RawProgrammeHealthDataset = {
  ...dsSingle,
  sourceStatusOverrides: { contributions: "unavailable" },
};
const rUnavailableContributions = aggregateProgrammeHealth(
  dsUnavailableContributions,
  { cohortId: "cohort-diff-test", trackId: "track-A" },
  now,
);
assert(
  rUnavailableContributions.reviewQueues.contributionQueue.pendingCount ===
    null &&
    rUnavailableContributions.reviewQueues.contributionQueue
      .breakdownByStatus === null &&
    rUnavailableContributions.reviewQueues.contributionQueue.aging === null &&
    rUnavailableContributions.reviewQueues.contributionQueue.status ===
      "unavailable" &&
    rUnavailableContributions.reviewQueues.contributionQueue
      .isBreakdownSuppressed === false &&
    rUnavailableContributions.reviewQueues.totalPendingReviews === null &&
    rUnavailableContributions.metadata.sourceAvailability.contributions ===
      "unavailable" &&
    rUnavailableContributions.metadata.sourceFreshness.contributions === null &&
    !rUnavailableContributions.metadata.suppressedFields?.includes(
      "reviewQueues.contributionQueue.breakdownByStatus",
    ),
  "Test 15.2: Unavailable contribution source sets queue metrics to null without masquerading as zero or privacy suppression",
);

// 15.3: Unavailable Student Blockers Source
const dsUnavailableBlockers: RawProgrammeHealthDataset = {
  ...dsSingle,
  sourceStatusOverrides: { blockers: "unavailable" },
};
const rUnavailableBlockers = aggregateProgrammeHealth(
  dsUnavailableBlockers,
  { cohortId: "cohort-diff-test", trackId: "track-A" },
  now,
);
assert(
  rUnavailableBlockers.blockers.totalBlockers === null &&
    rUnavailableBlockers.blockers.activeBlockersCount === null &&
    rUnavailableBlockers.blockers.statusBreakdown === null &&
    rUnavailableBlockers.blockers.agingUnresolved === null &&
    rUnavailableBlockers.blockers.averageResolutionTimeHours === null &&
    rUnavailableBlockers.blockers.overdueBlockersCount === null &&
    rUnavailableBlockers.blockers.status === "unavailable" &&
    rUnavailableBlockers.blockers.isBreakdownSuppressed === false &&
    rUnavailableBlockers.metadata.sourceAvailability.blockers ===
      "unavailable" &&
    rUnavailableBlockers.metadata.sourceFreshness.blockers === null &&
    !rUnavailableBlockers.metadata.suppressedFields?.includes(
      "blockers.statusBreakdown",
    ),
  "Test 15.3: Unavailable blockers source returns null metrics and does not claim zero blockers",
);

// 15.4: Error State Across Sources
const dsErrorState: RawProgrammeHealthDataset = {
  ...dsSingle,
  sourceStatusOverrides: {
    learning: "error",
    contributions: "error",
    mentorship: "error",
    blockers: "error",
  },
};
const rErrorState = aggregateProgrammeHealth(
  dsErrorState,
  { cohortId: "cohort-diff-test", trackId: "track-A" },
  now,
);
assert(
  rErrorState.reviewQueues.learningQueue.status === "error" &&
    rErrorState.reviewQueues.learningQueue.pendingCount === null &&
    rErrorState.reviewQueues.contributionQueue.status === "error" &&
    rErrorState.reviewQueues.contributionQueue.pendingCount === null &&
    rErrorState.reviewQueues.totalPendingReviews === null &&
    rErrorState.mentorLoad.status === "error" &&
    rErrorState.mentorLoad.activeMentorsCount === null &&
    rErrorState.mentorLoad.workloadDistribution === null &&
    rErrorState.blockers.status === "error" &&
    rErrorState.blockers.totalBlockers === null &&
    rErrorState.metadata.sourceAvailability.learning === "error" &&
    rErrorState.metadata.sourceAvailability.contributions === "error" &&
    rErrorState.metadata.sourceAvailability.mentorship === "error" &&
    rErrorState.metadata.sourceAvailability.blockers === "error",
  "Test 15.4: Error state across all sources yields null metrics with explicit error status",
);

// 15.5: Quad-State Distinguishability Matrix (Genuine Zero vs Privacy-Suppressed vs Unavailable vs Error)
// Domain: Contribution Queue Breakdown & Aging
// State 1: Genuine Zero
assert(
  rZeroClaims.reviewQueues.contributionQueue.status === "empty" &&
    rZeroClaims.reviewQueues.contributionQueue.pendingCount === 0 &&
    rZeroClaims.reviewQueues.contributionQueue.breakdownByStatus?.submitted ===
      0 &&
    rZeroClaims.reviewQueues.contributionQueue.aging?.oldestPendingHours ===
      0 &&
    rZeroClaims.reviewQueues.contributionQueue.isBreakdownSuppressed ===
      false &&
    !rZeroClaims.metadata.suppressedFields?.includes(
      "reviewQueues.contributionQueue.breakdownByStatus",
    ),
  "Test 15.5a: Quad-state matrix: Genuine zero provides measured 0s and unsuppressed status",
);

// State 2: Privacy Suppressed
assert(
  rCohortDiffQueue.reviewQueues.contributionQueue.status === "available" &&
    rCohortDiffQueue.reviewQueues.contributionQueue.pendingCount === 1 &&
    rCohortDiffQueue.reviewQueues.contributionQueue.breakdownByStatus ===
      null &&
    rCohortDiffQueue.reviewQueues.contributionQueue.aging === null &&
    rCohortDiffQueue.reviewQueues.contributionQueue.isBreakdownSuppressed ===
      true &&
    Boolean(
      rCohortDiffQueue.metadata.suppressedFields?.includes(
        "reviewQueues.contributionQueue.breakdownByStatus",
      ),
    ),
  "Test 15.5b: Quad-state matrix: Privacy suppression provides macro count, null breakdown, and true suppression flag",
);

// State 3: Unavailable
assert(
  rUnavailableContributions.reviewQueues.contributionQueue.status ===
    "unavailable" &&
    rUnavailableContributions.reviewQueues.contributionQueue.pendingCount ===
      null &&
    rUnavailableContributions.reviewQueues.contributionQueue
      .breakdownByStatus === null &&
    rUnavailableContributions.reviewQueues.contributionQueue.aging === null &&
    rUnavailableContributions.reviewQueues.contributionQueue
      .isBreakdownSuppressed === false &&
    !rUnavailableContributions.metadata.suppressedFields?.includes(
      "reviewQueues.contributionQueue.breakdownByStatus",
    ),
  "Test 15.5c: Quad-state matrix: Unavailable source provides null count and breakdown with isBreakdownSuppressed=false",
);

// State 4: Error
assert(
  rErrorState.reviewQueues.contributionQueue.status === "error" &&
    rErrorState.reviewQueues.contributionQueue.pendingCount === null &&
    rErrorState.reviewQueues.contributionQueue.breakdownByStatus === null &&
    rErrorState.reviewQueues.contributionQueue.aging === null &&
    rErrorState.reviewQueues.contributionQueue.isBreakdownSuppressed ===
      false &&
    !rErrorState.metadata.suppressedFields?.includes(
      "reviewQueues.contributionQueue.breakdownByStatus",
    ),
  "Test 15.5d: Quad-state matrix: Error source provides null metrics with error status and no false suppression",
);

console.log(
  `\n========================================================\n` +
    `F29 PROGRAMME HEALTH REMEDIATION TEST SUITE (ROUND 2) RESULT: ${passed} passed, ${failed} failed\n` +
    `========================================================\n`,
);

if (failed > 0) {
  process.exit(1);
}
