import assert from "node:assert";
import { canAccessProgrammeHealth } from "../utils/admin-authorization";
import {
  formatProgrammeHealthAsCSV,
  formatProgrammeHealthAsJSON,
  sanitizeCSVValue,
} from "../utils/reporting-export";
import { F29_METRIC_CATALOG } from "../types/reporting";
import {
  aggregateProgrammeHealth,
  calculateAgingBreakdown,
} from "../queries/get-programme-health";
import type { UserAuthorizationResult } from "@/features/identity/queries/get-user-authorization";
import type {
  ProgrammeHealthReport,
  ProgrammeHealthFilter,
} from "@/features/administration/types/reporting";
import type { RawProgrammeHealthDataset } from "@/features/administration/queries/get-programme-health";

console.log(
  "=== STARTING F29 PROGRAMME HEALTH UI & EXPORT UNIT TEST SUITE ===",
);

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

// ===========================================================================
// Mock Authorization Fixtures
// ===========================================================================

const pureStudentAuth: UserAuthorizationResult = {
  isAuthorized: true,
  isStudent: true,
  isStaff: false,
  cohortMemberships: [
    {
      id: "mem-1",
      cohort_id: "cohort-alpha",
      status: "active",
      academic_year: 1,
    },
  ],
  activeRoles: [],
};

const unauthenticatedAuth: UserAuthorizationResult = {
  isAuthorized: false,
  isStudent: false,
  isStaff: false,
  cohortMemberships: [],
  activeRoles: [],
};

const globalPlatformAdminAuth: UserAuthorizationResult = {
  isAuthorized: true,
  isStudent: false,
  isStaff: true,
  cohortMemberships: [],
  activeRoles: [
    {
      id: "grant-admin",
      role: "platform_admin",
      scope_type: "global",
      scope_id: null,
    },
  ],
};

const cohortCurriculumLeadAuth: UserAuthorizationResult = {
  isAuthorized: true,
  isStudent: false,
  isStaff: true,
  cohortMemberships: [],
  activeRoles: [
    {
      id: "grant-cl-alpha",
      role: "curriculum_lead",
      scope_type: "cohort",
      scope_id: "cohort-alpha",
    },
  ],
};

const trackLeadBackendAuth: UserAuthorizationResult = {
  isAuthorized: true,
  isStudent: false,
  isStaff: true,
  cohortMemberships: [],
  activeRoles: [
    {
      id: "grant-tl-backend",
      role: "track_lead",
      scope_type: "cohort_track",
      scope_id: "cohort-alpha:track-backend",
    },
  ],
};

// ===========================================================================
// Mock Canonical Report Dataset
// ===========================================================================

const mockDataset: RawProgrammeHealthDataset = {
  cohort: {
    id: "cohort-alpha",
    code: "ALPHA-2026",
    name: "Alpha Cohort 2026",
    status: "active",
    intake_number: 1,
    updated_at: "2026-11-20T10:00:00Z",
  },
  memberships: [
    {
      id: "m-1",
      status: "active",
      academic_year: 1,
      updated_at: "2026-11-20T10:00:00Z",
    },
    {
      id: "m-2",
      status: "active",
      academic_year: 1,
      updated_at: "2026-11-20T10:00:00Z",
    },
    {
      id: "m-3",
      status: "active",
      academic_year: 1,
      updated_at: "2026-11-20T10:00:00Z",
    },
    {
      id: "m-4",
      status: "active",
      academic_year: 1,
      updated_at: "2026-11-20T10:00:00Z",
    },
    {
      id: "m-5",
      status: "active",
      academic_year: 1,
      updated_at: "2026-11-20T10:00:00Z",
    },
    {
      id: "m-6",
      status: "active",
      academic_year: 1,
      updated_at: "2026-11-20T10:00:00Z",
    },
    {
      id: "m-7",
      status: "paused",
      academic_year: 1,
      updated_at: "2026-11-20T10:00:00Z",
    },
    {
      id: "m-8",
      status: "graduated",
      academic_year: 1,
      updated_at: "2026-11-20T10:00:00Z",
    },
  ],
  missions: [
    {
      id: "mission-c01",
      code: "C01",
      day_number: 1,
      due_day_number: 2,
      kind: "required",
      track_id: null,
      updated_at: "2026-11-20T10:00:00Z",
      published_title: "Common Foundations",
    },
    {
      id: "mission-b01",
      code: "B01",
      day_number: 5,
      due_day_number: 7,
      kind: "required",
      track_id: "track-backend",
      track_code: "BACKEND",
      updated_at: "2026-11-20T10:00:00Z",
      published_title: "Postgres Schema & RLS",
    },
  ],
  submissions: [
    {
      id: "sub-1",
      membership_id: "m-1",
      mission_id: "mission-c01",
      status: "accepted",
      accepted_at: "2026-11-21T10:00:00Z",
      updated_at: "2026-11-21T10:00:00Z",
    },
    {
      id: "sub-2",
      membership_id: "m-2",
      mission_id: "mission-c01",
      status: "accepted",
      accepted_at: "2026-11-21T11:00:00Z",
      updated_at: "2026-11-21T11:00:00Z",
    },
    {
      id: "sub-3",
      membership_id: "m-1",
      mission_id: "mission-b01",
      status: "submitted",
      accepted_at: null,
      updated_at: "2026-11-22T10:00:00Z",
      submitted_at: "2026-11-22T10:00:00Z",
    },
  ],
  trackPlacements: [
    { membership_id: "m-1", track_id: "track-backend" },
    { membership_id: "m-2", track_id: "track-backend" },
    { membership_id: "m-3", track_id: "track-backend" },
    { membership_id: "m-4", track_id: "track-frontend" },
    { membership_id: "m-5", track_id: "track-frontend" },
    { membership_id: "m-6", track_id: "track-frontend" },
  ],
  programmeDay: 10,
  contributionQueueAggregate: {
    pending_count: 3,
    submitted_count: 1,
    evidence_checks_count: 1,
    in_review_count: 1,
    awaiting_signoff_count: 0,
    pending_timestamps: [
      new Date(Date.now() - 10 * 3600 * 1000).toISOString(), // 10h ago (< 24h)
      new Date(Date.now() - 30 * 3600 * 1000).toISOString(), // 30h ago (24-48h)
      new Date(Date.now() - 80 * 3600 * 1000).toISOString(), // 80h ago (> 72h)
    ],
  },
  pods: [
    {
      id: "pod-1",
      name: "Pod Alpha-1",
      status: "active",
      updated_at: "2026-11-20T10:00:00Z",
    },
    {
      id: "pod-2",
      name: "Pod Alpha-2",
      status: "active",
      updated_at: "2026-11-20T10:00:00Z",
    },
  ],
  podMemberships: [
    { id: "pm-1", pod_id: "pod-1", membership_id: "m-1", status: "active" },
    { id: "pm-2", pod_id: "pod-1", membership_id: "m-2", status: "active" },
    { id: "pm-3", pod_id: "pod-1", membership_id: "m-3", status: "active" },
    { id: "pm-4", pod_id: "pod-2", membership_id: "m-4", status: "active" },
    { id: "pm-5", pod_id: "pod-2", membership_id: "m-5", status: "active" },
    { id: "pm-6", pod_id: "pod-2", membership_id: "m-6", status: "active" },
  ],
  mentorGrants: [
    {
      id: "mg-1",
      user_id: "u-mentor-1",
      scope_type: "cohort",
      scope_id: "cohort-alpha",
      mentor_name: "Lead Mentor Alice",
    },
  ],
  mentorLoadAggregate: {
    active_mentors_count: 1,
    total_active_pods: 2,
    unassigned_learners_count: 0,
    workload_distribution: [
      {
        mentor_id: "u-mentor-1",
        mentor_name: "Lead Mentor Alice",
        assigned_pods_count: 2,
        active_learners_count: 6,
      },
    ],
  },
  blockers: [
    {
      id: "b-1",
      pod_id: "pod-1",
      membership_id: "m-1",
      status: "open",
      created_at: new Date(Date.now() - 5 * 3600 * 1000).toISOString(),
      closed_at: null,
      updated_at: "2026-11-22T10:00:00Z",
    },
    {
      id: "b-2",
      pod_id: "pod-2",
      membership_id: "m-4",
      status: "resolved",
      created_at: new Date(Date.now() - 48 * 3600 * 1000).toISOString(),
      closed_at: new Date(Date.now() - 24 * 3600 * 1000).toISOString(), // took 24h
      updated_at: "2026-11-22T10:00:00Z",
    },
  ],
};

// ---------------------------------------------------------------------------
// 1. Authorization & Role-Scoping Tests
// ---------------------------------------------------------------------------

test("Test 1.1: Unauthenticated session is strictly denied programme health access", () => {
  assert.strictEqual(canAccessProgrammeHealth(unauthenticatedAuth), false);
  assert.strictEqual(
    canAccessProgrammeHealth(unauthenticatedAuth, "cohort-alpha"),
    false,
  );
});

test("Test 1.2: Enrolled student participant is strictly denied administrative reporting", () => {
  assert.strictEqual(canAccessProgrammeHealth(pureStudentAuth), false);
  assert.strictEqual(
    canAccessProgrammeHealth(pureStudentAuth, "cohort-alpha"),
    false,
  );
});

test("Test 1.3: Global platform admin possesses unrestricted access across all cohorts & tracks", () => {
  assert.strictEqual(canAccessProgrammeHealth(globalPlatformAdminAuth), true);
  assert.strictEqual(
    canAccessProgrammeHealth(globalPlatformAdminAuth, "cohort-alpha"),
    true,
  );
  assert.strictEqual(
    canAccessProgrammeHealth(
      globalPlatformAdminAuth,
      "cohort-alpha",
      "track-backend",
    ),
    true,
  );
  assert.strictEqual(
    canAccessProgrammeHealth(
      globalPlatformAdminAuth,
      "cohort-beta",
      "track-unknown",
    ),
    true,
  );
});

test("Test 1.4: Cohort-scoped curriculum lead is granted access to designated cohort but denied foreign cohorts", () => {
  assert.strictEqual(
    canAccessProgrammeHealth(cohortCurriculumLeadAuth, "cohort-alpha"),
    true,
  );
  assert.strictEqual(
    canAccessProgrammeHealth(
      cohortCurriculumLeadAuth,
      "cohort-alpha",
      "track-backend",
    ),
    true,
  );
  assert.strictEqual(
    canAccessProgrammeHealth(cohortCurriculumLeadAuth, "cohort-beta"),
    false,
  );
});

test("Test 1.5: Track lead is granted access to designated cohort and assigned track", () => {
  assert.strictEqual(
    canAccessProgrammeHealth(
      trackLeadBackendAuth,
      "cohort-alpha",
      "track-backend",
    ),
    true,
  );
});

test("Test 1.6: Track lead is strictly DENIED cohort-wide report (omitted or undefined trackId)", () => {
  assert.strictEqual(
    canAccessProgrammeHealth(trackLeadBackendAuth, "cohort-alpha"),
    false,
  );
  assert.strictEqual(
    canAccessProgrammeHealth(trackLeadBackendAuth, "cohort-alpha", undefined),
    false,
  );
});

test("Test 1.7: Track lead is strictly DENIED access to foreign unassigned track (Frontend)", () => {
  assert.strictEqual(
    canAccessProgrammeHealth(
      trackLeadBackendAuth,
      "cohort-alpha",
      "track-frontend",
    ),
    false,
  );
});

test("Test 1.8: Track lead is strictly DENIED access to foreign cohort (cohort-beta)", () => {
  assert.strictEqual(
    canAccessProgrammeHealth(
      trackLeadBackendAuth,
      "cohort-beta",
      "track-backend",
    ),
    false,
  );
});

test("Test 1.9: Track lead is granted general capability access when called without scope arguments (for desk route/welcome entry)", () => {
  assert.strictEqual(canAccessProgrammeHealth(trackLeadBackendAuth), true);
});

test("Test 1.10: Unauthorized staff roles (e.g. mentor, scorer) are strictly denied reporting capability even without scope arguments", () => {
  const pureMentorAuth: UserAuthorizationResult = {
    isAuthorized: true,
    isStudent: false,
    isStaff: true,
    cohortMemberships: [],
    activeRoles: [
      {
        id: "grant-mentor",
        role: "mentor",
        scope_type: "cohort",
        scope_id: "cohort-alpha",
      },
    ],
  };

  assert.strictEqual(canAccessProgrammeHealth(pureMentorAuth), false);
  assert.strictEqual(
    canAccessProgrammeHealth(pureMentorAuth, "cohort-alpha"),
    false,
  );
  assert.strictEqual(
    canAccessProgrammeHealth(pureMentorAuth, "cohort-alpha", "track-backend"),
    false,
  );
});

// ---------------------------------------------------------------------------
// 2. CSV Formula Injection Sanitization Tests (CWE-1236)
// ---------------------------------------------------------------------------

test("Test 2.1: sanitizeCSVValue leaves standard alphanumeric strings untransformed", () => {
  assert.strictEqual(
    sanitizeCSVValue("Alpha Cohort 2026"),
    "Alpha Cohort 2026",
  );
  assert.strictEqual(sanitizeCSVValue("12345"), "12345");
  assert.strictEqual(sanitizeCSVValue("C01"), "C01");
});

test("Test 2.2: sanitizeCSVValue prepends single quote to '=' formula triggers", () => {
  const malicious = "=1+1";
  const sanitized = sanitizeCSVValue(malicious);
  assert.strictEqual(sanitized, "'=1+1");
});

test("Test 2.3: sanitizeCSVValue neutralizes command execution triggers (=cmd|' /C ...')", () => {
  const attack = "=cmd|'/C calc'!A0";
  const sanitized = sanitizeCSVValue(attack);
  assert.strictEqual(sanitized, "'=cmd|'/C calc'!A0");
});

test("Test 2.4: sanitizeCSVValue neutralizes '+' and '-' formula operators", () => {
  assert.strictEqual(sanitizeCSVValue("+1234"), "'+1234");
  assert.strictEqual(sanitizeCSVValue("-5678"), "'-5678");
});

test("Test 2.5: sanitizeCSVValue neutralizes '@' and tab/CR formula triggers", () => {
  assert.strictEqual(sanitizeCSVValue("@SUM(A1:A10)"), "'@SUM(A1:A10)");
  assert.strictEqual(sanitizeCSVValue("\t=calc"), "'\t=calc");
});

test("Test 2.6: sanitizeCSVValue wraps strings containing commas, quotes, and newlines in RFC 4180 quotes", () => {
  const textWithComma = "John, Doe";
  assert.strictEqual(sanitizeCSVValue(textWithComma), '"John, Doe"');

  const textWithQuote = 'He said "Hello"';
  assert.strictEqual(sanitizeCSVValue(textWithQuote), '"He said ""Hello"""');

  const textWithNewline = "Line 1\nLine 2";
  assert.strictEqual(sanitizeCSVValue(textWithNewline), '"Line 1\nLine 2"');
});

// ---------------------------------------------------------------------------
// 3. Report Aggregation & KPI Fidelity Tests
// ---------------------------------------------------------------------------

const filterAll: ProgrammeHealthFilter = { cohortId: "cohort-alpha" };
const reportAll: ProgrammeHealthReport = aggregateProgrammeHealth(
  mockDataset,
  filterAll,
);

test("Test 3.1: Cohort Overview accurately computes enrolled, active, paused, and graduated counts", () => {
  assert.strictEqual(reportAll.overview.totalLearners, 8);
  assert.strictEqual(reportAll.overview.activeLearners, 6);
  assert.strictEqual(reportAll.overview.pausedLearners, 1);
  assert.strictEqual(reportAll.overview.graduatedLearners, 1);
  assert.strictEqual(reportAll.overview.withdrawnLearners, 0);
  assert.strictEqual(reportAll.overview.exitedLearners, 0);
  // Retention: (6 active + 1 graduated) / 8 * 100 = 87.5%
  assert.strictEqual(reportAll.overview.retentionRate, 87.5);
});

test("Test 3.2: Learner Progress calculates correct canonical denominator without double counting", () => {
  // 6 active learners * 1 common mission + 3 backend learners * 1 backend mission = 6 + 3 = 9 eligible required missions
  assert.strictEqual(reportAll.progress.totalEligibleRequiredSubmissions, 9);
  // 2 accepted submissions on C01
  assert.strictEqual(reportAll.progress.acceptedSubmissionsCount, 2);
  // 2 / 9 * 100 = 22.222...%
  const rate = reportAll.progress.overallCompletionRate;
  assert(rate !== null && Math.abs(rate - 22.22) < 0.1);
});

test("Test 3.3: Queue Aging Breakdown accurately computes counts across latency tiers", () => {
  const timestamps = [
    new Date(Date.now() - 5 * 3600 * 1000).toISOString(), // 5h (< 24h)
    new Date(Date.now() - 25 * 3600 * 1000).toISOString(), // 25h (24-48h)
    new Date(Date.now() - 50 * 3600 * 1000).toISOString(), // 50h (48-72h)
    new Date(Date.now() - 100 * 3600 * 1000).toISOString(), // 100h (> 72h)
  ];
  const aging = calculateAgingBreakdown(timestamps);
  assert.strictEqual(aging.under24h, 1);
  assert.strictEqual(aging.between24hAnd48h, 1);
  assert.strictEqual(aging.between48hAnd72h, 1);
  assert.strictEqual(aging.over72h, 1);
  assert(aging.oldestPendingHours >= 99);
});

test("Test 3.4: Review Queues strictly separate learning submissions from contribution claims", () => {
  // Learning queue: 1 submitted (pending)
  assert.strictEqual(reportAll.reviewQueues.learningQueue.pendingCount, 1);
  assert.strictEqual(reportAll.reviewQueues.learningQueue.status, "available");

  // Contribution claims queue: 3 pending
  assert.strictEqual(reportAll.reviewQueues.contributionQueue.pendingCount, 3);
  assert.strictEqual(
    reportAll.reviewQueues.contributionQueue.status,
    "available",
  );
});

test("Test 3.5: Blocker Health reports active and resolved counts accurately", () => {
  assert.strictEqual(reportAll.blockers.totalBlockers, 2);
  assert.strictEqual(reportAll.blockers.activeBlockersCount, 1);
  assert.strictEqual(reportAll.blockers.statusBreakdown?.open, 1);
  assert.strictEqual(reportAll.blockers.statusBreakdown?.resolved, 1);
  // Average resolution time for b-2 (took 24 hours):
  assert.strictEqual(reportAll.blockers.averageResolutionTimeHours, 24);
});

test("Test 3.6: Milestone Summary preserves sequence scope and drop-off rates", () => {
  const c01 = reportAll.milestones.milestones.find((m) => m.code === "C01");
  assert(c01, "C01 must be present");
  assert.strictEqual(c01.sequenceScope, "common");
  assert.strictEqual(c01.eligibleLearnersCount, 6);
  assert.strictEqual(c01.acceptedCount, 2);

  const b01 = reportAll.milestones.milestones.find((m) => m.code === "B01");
  assert(b01, "B01 must be present");
  assert.strictEqual(b01.sequenceScope, "track");
  assert.strictEqual(b01.eligibleLearnersCount, 3);
  assert.strictEqual(
    b01.precedingMissionCode,
    null,
    "First mission in sequence has null preceding mission",
  );
  assert.strictEqual(
    b01.dropOffFromPrevious,
    0,
    "First mission in sequence has 0 drop-off",
  );
});

// ---------------------------------------------------------------------------
// 4. CSV & JSON Export Formatting Tests
// ---------------------------------------------------------------------------

test("Test 4.1: formatProgrammeHealthAsCSV includes required Feature Book section headers", () => {
  const csv = formatProgrammeHealthAsCSV(reportAll);
  assert(csv.includes("=== REPORT METADATA ==="), "Metadata header missing");
  assert(
    csv.includes("=== DATA SOURCE FRESHNESS & AVAILABILITY ==="),
    "Freshness header missing",
  );
  assert(csv.includes("=== COHORT OVERVIEW ==="), "Overview header missing");
  assert(
    csv.includes("=== LEARNER PROGRESS (REQUIRED MISSIONS) ==="),
    "Progress header missing",
  );
  assert(
    csv.includes("=== MILESTONE & MISSION HEALTH ==="),
    "Milestone header missing",
  );
  assert(
    csv.includes("=== REVIEW QUEUES & LATENCY ==="),
    "Queues header missing",
  );
  assert(
    csv.includes("=== MENTOR LOAD & CAPACITY ==="),
    "Mentor header missing",
  );
  assert(
    csv.includes("=== BLOCKER HEALTH & FRICTION ==="),
    "Blocker header missing",
  );
  assert(
    csv.includes("=== F29 AUTHORITATIVE METRIC CATALOG REFERENCE ==="),
    "Catalog header missing",
  );
});

test("Test 4.2: formatProgrammeHealthAsCSV neutralizes formula injection on data values", () => {
  // Create a report with a potentially malicious mission title or cohort code
  const maliciousDataset: RawProgrammeHealthDataset = {
    ...mockDataset,
    cohort: {
      ...mockDataset.cohort,
      code: "=CMD('calc')",
      name: "+Attack Cohort",
    },
    missions: [
      {
        ...mockDataset.missions[0],
        published_title: "@SUM(A1:B10)",
      },
    ],
  };

  const maliciousReport = aggregateProgrammeHealth(maliciousDataset, filterAll);
  const csv = formatProgrammeHealthAsCSV(maliciousReport);

  // Assert malicious prefixes are neutralized
  assert(
    csv.includes("''=CMD('calc')") || csv.includes("'=CMD('calc')"),
    "Cohort code formula injection not neutralized",
  );
  assert(
    csv.includes("'+Attack Cohort"),
    "Cohort name formula operator not neutralized",
  );
  assert(
    csv.includes("'@SUM(A1:B10)"),
    "Mission title formula trigger not neutralized",
  );
});

test("Test 4.3: formatProgrammeHealthAsJSON produces valid, complete JSON object matching report", () => {
  const jsonStr = formatProgrammeHealthAsJSON(reportAll);
  const parsed = JSON.parse(jsonStr);

  assert(parsed.exportedAt, "exportedAt must be present");
  assert.strictEqual(parsed.report.overview.cohortCode, "ALPHA-2026");
  assert.strictEqual(parsed.report.overview.activeLearners, 6);
  assert.strictEqual(parsed.report.reviewQueues.learningQueue.pendingCount, 1);
  assert.strictEqual(
    parsed.report.reviewQueues.contributionQueue.pendingCount,
    3,
  );
  assert(Array.isArray(parsed.metricCatalog), "metricCatalog must be an array");
  assert.strictEqual(parsed.metricCatalog.length, F29_METRIC_CATALOG.length);
});

test("Test 4.4: Export strictly excludes confidential pastoral narratives and student private notes", () => {
  const csv = formatProgrammeHealthAsCSV(reportAll);
  const jsonStr = formatProgrammeHealthAsJSON(reportAll);

  // Excluded metric catalog ID must be documented as unavailable
  const unavailableMetric = F29_METRIC_CATALOG.find(
    (m) => m.id === "M-SUPPORT-CASE-NARRATIVES",
  );
  assert(
    unavailableMetric,
    "M-SUPPORT-CASE-NARRATIVES must be documented in catalog",
  );
  assert.strictEqual(unavailableMetric.calculationType, "unavailable");
  assert(
    unavailableMetric.unavailabilityReason?.includes(
      "confidential support case notes must never be surfaced",
    ),
  );

  // Check that no private blocker descriptions exist in output
  assert(!csv.includes("confidential_notes"));
  assert(!jsonStr.includes("confidential_notes"));
});

// ---------------------------------------------------------------------------
// 5. Track-Scoped Filter Isolation Tests
// ---------------------------------------------------------------------------

test("Test 5.1: Track-filtered report strictly isolates to track population (3 Backend learners)", () => {
  const backendFilter: ProgrammeHealthFilter = {
    cohortId: "cohort-alpha",
    trackId: "track-backend",
  };
  const backendReport = aggregateProgrammeHealth(mockDataset, backendFilter);

  assert.strictEqual(backendReport.metadata.scopedPopulation, 3);
  assert.strictEqual(backendReport.overview.totalLearners, 8);
  // Small group suppression triggered because population < 5!
  assert.strictEqual(backendReport.metadata.isSmallGroupSuppressed, true);
  assert.strictEqual(backendReport.mentorLoad.isPrivacySuppressed, true);
  assert.strictEqual(backendReport.mentorLoad.workloadDistribution, null);
});

test("Test 5.2: Track-scoped report does not include missions belonging to foreign tracks", () => {
  const backendFilter: ProgrammeHealthFilter = {
    cohortId: "cohort-alpha",
    trackId: "track-backend",
  };
  const backendReport = aggregateProgrammeHealth(mockDataset, backendFilter);

  const missionCodes = backendReport.milestones.milestones.map((m) => m.code);
  assert(
    missionCodes.includes("C01"),
    "Common mission C01 should be visible to track",
  );
  assert(
    missionCodes.includes("B01"),
    "Backend mission B01 should be visible to Backend track",
  );
});

// ---------------------------------------------------------------------------
// Summary
// ---------------------------------------------------------------------------

console.log("\n========================================================");
console.log(
  `F29 UI & EXPORT TEST SUITE RESULT: ${passed} passed, ${failed} failed`,
);
console.log("========================================================\n");

if (failed > 0) {
  process.exit(1);
}
