import type { Database } from "@/types/database";

export type MetricCategory =
  | "cohort_overview"
  | "learner_progress"
  | "milestone_health"
  | "review_queues"
  | "mentor_load"
  | "blocker_health";

export type MetricCalculationType =
  "exact" | "estimated" | "provisional" | "unavailable";

export type SourceAvailabilityStatus =
  "available" | "empty" | "error" | "unavailable";

export type SourceDomain =
  | "cohort"
  | "learning"
  | "contributions"
  | "mentorship"
  | "blockers"
  | "calendar";

/**
 * Authoritative definition of an F29 reporting metric.
 */
export interface ReportingMetricDefinition {
  id: string;
  label: string;
  category: MetricCategory;
  definition: string;
  numerator?: string;
  denominator?: string;
  formula: string;
  calculationType: MetricCalculationType;
  sourceTables: string[];
  applicableFilters: string[];
  timeWindow?: string;
  privacyConsiderations: string;
  policyAssumptions?: string;
  unavailabilityReason?: string;
}

/**
 * Filter parameters for querying programme health.
 */
export interface ProgrammeHealthFilter {
  cohortId: string;
  trackId?: string;
  windowDays?: number;
}

/**
 * Lifecycle metrics for enrolled learners in a cohort.
 */
export interface CohortOverviewMetrics {
  cohortId: string;
  cohortCode: string;
  cohortName: string;
  cohortStatus: Database["public"]["Enums"]["cohort_status"];
  intakeNumber: number;
  totalLearners: number | null;
  activeLearners: number | null;
  pausedLearners: number | null;
  graduatedLearners: number | null;
  withdrawnLearners: number | null;
  exitedLearners: number | null;
  retentionRate: number | null; // (active + graduated) / total * 100 [Provisional policy metric]; null when source unavailable/error
}

/**
 * Progress distribution bucket.
 */
export interface ProgressBucket {
  range: "0-25%" | "26-50%" | "51-75%" | "76-99%" | "100%";
  count: number;
  percentage: number;
}

/**
 * Aggregate learner progress metrics for required curriculum missions.
 * Evaluated strictly against each learner's canonical track eligibility.
 */
export interface LearnerProgressMetrics {
  overallCompletionRate: number | null; // Total accepted eligible / Total eligible required across active learners * 100; null when learning source unavailable/error
  totalEligibleRequiredSubmissions: number; // Canonical denominator
  acceptedSubmissionsCount: number | null; // Canonical numerator; null when learning source unavailable/error
  expectedTotalSubmissions: number; // Alias for backward compatibility
  totalRequiredMissions?: number; // Optional alias for backward compatibility
  progressDistribution: ProgressBucket[] | null; // null when learning source unavailable/error
  fallingBehindCount: number | null; // null when learning source or calendar unavailable/error
  fallingBehindCriteria: string;
  unassignedLearnersCount: number | null; // null when suppressed for privacy or mentorship unavailable
  isUnassignedLearnersSuppressed?: boolean;
}

/**
 * Single milestone/mission health summary item.
 */
export interface MilestoneSummaryItem {
  missionId: string;
  code: string;
  title: string;
  dayNumber: number;
  dueDayNumber: number;
  kind: Database["public"]["Enums"]["mission_kind"];
  trackId: string | null;
  trackCode?: string | null;
  sequenceScope: "common" | "track";
  precedingMissionCode: string | null;
  eligibleLearnersCount: number;
  submittedCount: number | null; // null when learning source unavailable/error
  acceptedCount: number | null; // null when learning source unavailable/error
  completionRate: number | null; // (acceptedCount / eligibleLearnersCount) * 100; null when learning source unavailable/error
  dropOffFromPrevious: number | null; // Drop in completed learners from preceding milestone in SAME sequence; null when learning source unavailable/error
  dropOffRate: number | null; // Completion rate drop percentage; null when learning source unavailable/error
}

/**
 * Milestone and mission completion breakdown.
 */
export interface MilestoneHealthMetrics {
  totalMissions: number;
  requiredMissionsCount: number;
  optionalMissionsCount: number;
  milestones: MilestoneSummaryItem[];
  submissionsByStatus: {
    draft: number;
    submitted: number;
    changesRequested: number;
    accepted: number;
    withdrawn: number;
  } | null; // null when learning source unavailable/error
}

/**
 * Aging breakdown for review queues and blockers.
 */
export interface QueueAgingBreakdown {
  under24h: number;
  between24hAnd48h: number;
  between48hAnd72h: number;
  over72h: number;
  oldestPendingHours: number;
}

/**
 * Combined review queue metrics separating learning missions from contribution claims.
 */
export interface ReviewQueueMetrics {
  totalPendingReviews: number | null; // null when either learning or contributions queue is unavailable/error
  learningQueue: {
    pendingCount: number | null; // null when unavailable/error; 0 when genuinely 0
    aging: QueueAgingBreakdown | null; // null when unavailable/error; 0s when genuinely 0
    status: SourceAvailabilityStatus;
  };
  contributionQueue: {
    pendingCount: number | null; // null when unavailable/error; 0 when genuinely 0
    breakdownByStatus: {
      submitted: number;
      evidenceChecks: number;
      inReview: number;
      awaitingSignoff: number;
    } | null; // null when suppressed for privacy or unavailable/error; counts when unsuppressed (0 when genuinely 0)
    aging: QueueAgingBreakdown | null; // null when suppressed for privacy or unavailable/error
    status: SourceAvailabilityStatus;
    isBreakdownSuppressed?: boolean;
  };
}

/**
 * Mentor workload item. Suppressed or aggregated if small-group privacy rules apply.
 */
export interface MentorWorkloadItem {
  mentorId: string;
  mentorName: string;
  assignedPodsCount: number;
  activeLearnersCount: number;
}

/**
 * Mentorship capacity and workload distribution metrics.
 */
export interface MentorLoadMetrics {
  activeMentorsCount: number | null; // null when unavailable/error; 0 when genuinely 0
  totalPodsCount: number | null; // null when unavailable/error; 0 when genuinely 0
  averageLearnersPerMentor: number | null; // null when suppressed for privacy or unavailable/error
  minLearnersPerMentor: number | null; // null when suppressed for privacy or unavailable/error
  maxLearnersPerMentor: number | null; // null when suppressed for privacy or unavailable/error
  unassignedLearnersCount: number | null; // null when suppressed for privacy or unavailable/error
  workloadDistribution: MentorWorkloadItem[] | null; // null when suppressed or unavailable/error; [] when genuinely 0 mentors
  isPrivacySuppressed: boolean;
  status: SourceAvailabilityStatus;
}

/**
 * Blocker health and operational friction metrics.
 */
export interface BlockerHealthMetrics {
  totalBlockers: number | null; // null when unavailable/error; 0 when genuinely 0
  activeBlockersCount: number | null; // null when unavailable/error; 0 when genuinely 0
  statusBreakdown: {
    open: number;
    inProgress: number;
    escalated: number;
    resolved: number;
    closed: number;
  } | null; // null when suppressed for small-group privacy or unavailable/error
  agingUnresolved: QueueAgingBreakdown | null; // null when suppressed for small-group privacy or unavailable/error
  averageResolutionTimeHours: number | null;
  overdueBlockersCount: number | null; // null when suppressed for small-group privacy or unavailable/error
  status: SourceAvailabilityStatus;
  isBreakdownSuppressed?: boolean;
}

/**
 * Reporting provenance, timestamps, and compliance metadata.
 */
export interface ReportingMetadata {
  generatedAt: string;
  cohortId: string;
  cohortName: string;
  trackId: string | null;
  programmeDay: number | null;
  calendarStatus: "active" | "unstarted" | "no_calendar";
  dataFreshnessTimestamp: string;
  sourceAvailability: Record<SourceDomain, SourceAvailabilityStatus>;
  sourceFreshness: Record<SourceDomain, string | null>;
  metricDefinitionsVersion: string;
  knownLimitations: string[];
  privacyNotice: string;
  isSmallGroupSuppressed: boolean;
  isDifferencingProtected: boolean;
  scopedPopulation: number;
  suppressedFields?: string[];
  windowDays?: number | null;
}

/**
 * Unified Programme Health Report.
 */
export interface ProgrammeHealthReport {
  overview: CohortOverviewMetrics;
  progress: LearnerProgressMetrics;
  milestones: MilestoneHealthMetrics;
  reviewQueues: ReviewQueueMetrics;
  mentorLoad: MentorLoadMetrics;
  blockers: BlockerHealthMetrics;
  metadata: ReportingMetadata;
}

/**
 * Structured result returned by getProgrammeHealth.
 */
export interface ProgrammeHealthResult {
  success: boolean;
  error?: string;
  report?: ProgrammeHealthReport;
}

/**
 * Complete, authoritative metric catalog for F29 Programme Health Reporting.
 */
export const F29_METRIC_CATALOG: ReportingMetricDefinition[] = [
  // 1. Cohort Overview
  {
    id: "M-COHORT-LEARNERS-TOTAL",
    label: "Total Enrolled Learners",
    category: "cohort_overview",
    definition:
      "Total number of student memberships created for the cohort across all lifecycle states.",
    formula: "COUNT(cohort_memberships.id)",
    calculationType: "exact",
    sourceTables: ["cohort_memberships"],
    applicableFilters: ["cohortId"],
    privacyConsiderations: "Aggregate count; safe for staff viewing.",
  },
  {
    id: "M-COHORT-LEARNERS-ACTIVE",
    label: "Active Learners",
    category: "cohort_overview",
    definition: "Count of learners currently in active participation status.",
    numerator: "COUNT(cohort_memberships.id WHERE status = 'active')",
    denominator: "Total Enrolled Learners",
    formula: "COUNT(cohort_memberships.id) FILTER (WHERE status = 'active')",
    calculationType: "exact",
    sourceTables: ["cohort_memberships"],
    applicableFilters: ["cohortId"],
    privacyConsiderations:
      "Aggregate count; baseline denominator for completion metrics.",
  },
  {
    id: "M-COHORT-LEARNERS-PAUSED",
    label: "Paused Learners",
    category: "cohort_overview",
    definition: "Count of learners whose participation is temporarily paused.",
    formula: "COUNT(cohort_memberships.id) FILTER (WHERE status = 'paused')",
    calculationType: "exact",
    sourceTables: ["cohort_memberships"],
    applicableFilters: ["cohortId"],
    privacyConsiderations:
      "Aggregate count. Specific pause medical/personal reasons are excluded.",
  },
  {
    id: "M-COHORT-LEARNERS-GRADUATED",
    label: "Graduated Learners",
    category: "cohort_overview",
    definition:
      "Count of learners who have formally completed the programme requirements and graduated.",
    formula: "COUNT(cohort_memberships.id) FILTER (WHERE status = 'graduated')",
    calculationType: "exact",
    sourceTables: ["cohort_memberships"],
    applicableFilters: ["cohortId"],
    privacyConsiderations: "Aggregate count.",
  },
  {
    id: "M-COHORT-RETENTION-RATE",
    label: "Cohort Retention Rate",
    category: "cohort_overview",
    definition:
      "Provisional percentage of enrolled learners remaining active or graduated. Note: Paused learners are currently treated as non-retained pending governance policy ratification.",
    numerator: "active_learners + graduated_learners",
    denominator: "total_learners",
    formula: "(active + graduated) / total * 100",
    calculationType: "provisional",
    sourceTables: ["cohort_memberships"],
    applicableFilters: ["cohortId"],
    privacyConsiderations: "Suppressed if total_learners = 0.",
    policyAssumptions:
      "Unresolved policy decision: Whether approved paused learners should count as retained.",
  },

  // 2. Learner Progress
  {
    id: "M-PROGRESS-DISTRIBUTION",
    label: "Learner Progress Distribution",
    category: "learner_progress",
    definition:
      "Distribution of active learners grouped into completion percentage tiers (0-25%, 26-50%, 51-75%, 76-99%, 100%) for eligible required published missions (Common + Learner Track).",
    numerator: "Accepted eligible required missions per learner",
    denominator:
      "Total eligible required published missions for learner's track",
    formula:
      "BUCKET(accepted_eligible_missions / total_eligible_required_missions * 100)",
    calculationType: "exact",
    sourceTables: [
      "learning_submissions",
      "cohort_memberships",
      "missions",
      "track_placements",
    ],
    applicableFilters: ["cohortId", "trackId"],
    privacyConsiderations:
      "Excludes learner identity; returns bucket counts and percentages only. Suppressed if scoped population < 5.",
  },
  {
    id: "M-PROGRESS-COMPLETION-RATE",
    label: "Overall Mission Completion Rate",
    category: "learner_progress",
    definition:
      "Aggregate ratio of accepted required submissions across active learners relative to the sum of eligible required missions across all active learners.",
    numerator:
      "SUM(accepted eligible required submissions across active learners)",
    denominator: "SUM(eligible required missions across active learners)",
    formula: "SUM(accepted_eligible) / SUM(eligible_required) * 100",
    calculationType: "exact",
    sourceTables: [
      "learning_submissions",
      "cohort_memberships",
      "missions",
      "track_placements",
    ],
    applicableFilters: ["cohortId", "trackId"],
    privacyConsiderations:
      "Returns 0% when active learners or required missions is 0. Does not inflate denominator with unassigned track missions.",
  },
  {
    id: "M-PROGRESS-FALLING-BEHIND",
    label: "Learners Falling Behind",
    category: "learner_progress",
    definition:
      "Count of active learners who have completed less than 50% of their eligible required milestones due by the current programme day (due_day_number <= currentProgrammeDay). Zero/inactive if programme calendar has not started.",
    numerator: "Count of active learners with completed_due / total_due < 0.5",
    denominator: "Active learners with milestones due",
    formula:
      "COUNT(learners WHERE completed_due_milestones / total_due_milestones < 0.5)",
    calculationType: "exact",
    sourceTables: [
      "learning_submissions",
      "missions",
      "cohort_memberships",
      "cohort_days",
      "cohort_calendar_versions",
    ],
    applicableFilters: ["cohortId", "trackId"],
    privacyConsiderations:
      "Only aggregate count is surfaced. Evaluated strictly against work currently due per approved calendar.",
  },

  // 3. Milestone Health
  {
    id: "M-MILESTONE-COMPLETION-RATE",
    label: "Milestone Completion Rate",
    category: "milestone_health",
    definition:
      "Completion rate per individual mission/milestone evaluated strictly against eligible active learners (track placed active learners for track missions; all active learners for common missions).",
    numerator: "Accepted submissions for mission by eligible active learners",
    denominator: "Eligible active learners for mission",
    formula: "accepted_submissions / eligible_learners * 100",
    calculationType: "exact",
    sourceTables: [
      "missions",
      "learning_submissions",
      "cohort_memberships",
      "track_placements",
    ],
    applicableFilters: ["cohortId", "trackId"],
    privacyConsiderations:
      "Tracks eligible learners per mission track; returns 0% if eligible learners is 0.",
  },
  {
    id: "M-MILESTONE-DROP-OFF",
    label: "Milestone Drop-Off",
    category: "milestone_health",
    definition:
      "Drop in completion rate from the preceding sequential milestone in the same sequence (Common or Track journey). Never compares disjoint parallel tracks.",
    formula:
      "MAX(0, previous_sequence_milestone.completion_rate - current_milestone.completion_rate)",
    calculationType: "exact",
    sourceTables: ["missions", "learning_submissions", "track_placements"],
    applicableFilters: ["cohortId", "trackId"],
    privacyConsiderations:
      "Calculated strictly within the same sequential track journey.",
  },
  {
    id: "M-MILESTONE-STATUS-DISTRIBUTION",
    label: "Learning Submission Lifecycle Distribution",
    category: "milestone_health",
    definition:
      "Breakdown of all submission versions by status (draft, submitted, changes_requested, accepted, withdrawn).",
    formula: "GROUP_BY(learning_submissions.status)",
    calculationType: "exact",
    sourceTables: ["learning_submissions"],
    applicableFilters: ["cohortId", "trackId"],
    privacyConsiderations: "Aggregate count across submissions.",
  },

  // 4. Review Queues
  {
    id: "M-QUEUE-LEARNING-PENDING",
    label: "Pending Learning Reviews",
    category: "review_queues",
    definition:
      "Count of submitted learning submissions awaiting reviewer decision.",
    formula: "COUNT(learning_submissions.id WHERE status = 'submitted')",
    calculationType: "exact",
    sourceTables: ["learning_submissions"],
    applicableFilters: ["cohortId", "trackId"],
    privacyConsiderations: "Operational volume metric.",
  },
  {
    id: "M-QUEUE-LEARNING-AGING",
    label: "Aging of Pending Learning Reviews",
    category: "review_queues",
    definition:
      "Age distribution of pending learning submissions (< 24h, 24-48h, 48-72h, > 72h) based on submission timestamp.",
    formula: "BUCKET(NOW() - submitted_at)",
    calculationType: "exact",
    sourceTables: ["learning_submissions", "learning_submission_versions"],
    applicableFilters: ["cohortId", "trackId"],
    privacyConsiderations:
      "Operational latency metric; no student names exposed.",
  },
  {
    id: "M-QUEUE-CONTRIBUTION-PENDING",
    label: "Pending Contribution Claims",
    category: "review_queues",
    definition:
      "Count of GitHub contribution claims currently awaiting evidence checks or reviewer signoff. Sourced via secure database aggregation RPC.",
    formula:
      "COUNT(contribution_claims.id WHERE status IN ('submitted', 'evidence_checks', 'in_review', 'awaiting_signoff'))",
    calculationType: "exact",
    sourceTables: ["contribution_claims"],
    applicableFilters: ["cohortId"],
    privacyConsiderations:
      "Separated from learning reviews to maintain Feature Book boundary.",
  },
  {
    id: "M-QUEUE-CONTRIBUTION-AGING",
    label: "Aging of Pending Contribution Claims",
    category: "review_queues",
    definition:
      "Age distribution of pending contribution claims (< 24h, 24-48h, 48-72h, > 72h) from submission timestamp.",
    formula: "BUCKET(NOW() - submitted_at)",
    calculationType: "exact",
    sourceTables: ["contribution_claims"],
    applicableFilters: ["cohortId"],
    privacyConsiderations: "Operational queue health metric.",
  },

  // 5. Mentor Load
  {
    id: "M-MENTOR-ACTIVE-COUNT",
    label: "Active Assigned Mentors",
    category: "mentor_load",
    definition:
      "Count of distinct mentors with active role grants scoped to the cohort or pods within the cohort. Sourced via secure aggregation RPC.",
    formula:
      "COUNT(DISTINCT role_grants.user_id WHERE role = 'mentor' AND status = 'active')",
    calculationType: "exact",
    sourceTables: ["role_grants", "pods"],
    applicableFilters: ["cohortId"],
    privacyConsiderations: "Staff volume metric.",
  },
  {
    id: "M-MENTOR-WORKLOAD-DISTRIBUTION",
    label: "Mentor Workload Distribution",
    category: "mentor_load",
    definition: "Number of pods and active learners assigned to each mentor.",
    formula:
      "COUNT(pod_memberships.id WHERE status = 'active') GROUP BY mentor_id",
    calculationType: "exact",
    sourceTables: ["role_grants", "pods", "pod_memberships"],
    applicableFilters: ["cohortId"],
    privacyConsiderations:
      "Small-group suppression applied: mentor details suppressed if scoped population < 5.",
  },
  {
    id: "M-MENTOR-UNASSIGNED-LEARNERS",
    label: "Unassigned Learners",
    category: "mentor_load",
    definition:
      "Count of active learners in the cohort who are not currently assigned to any active pod.",
    formula:
      "COUNT(cohort_memberships.id WHERE status = 'active' AND id NOT IN (SELECT membership_id FROM pod_memberships WHERE status = 'active'))",
    calculationType: "exact",
    sourceTables: ["cohort_memberships", "pod_memberships"],
    applicableFilters: ["cohortId"],
    privacyConsiderations: "Critical operational gap indicator.",
  },

  // 6. Blocker Health
  {
    id: "M-BLOCKER-ACTIVE-COUNT",
    label: "Active Student Blockers",
    category: "blocker_health",
    definition:
      "Count of unresolved blockers raised in cohort pods (open, in_progress, escalated).",
    formula:
      "COUNT(blockers.id WHERE status IN ('open', 'in_progress', 'escalated'))",
    calculationType: "exact",
    sourceTables: ["blockers", "cohort_memberships"],
    applicableFilters: ["cohortId"],
    privacyConsiderations:
      "Confidential blocker descriptions and private support case notes are strictly excluded.",
  },
  {
    id: "M-BLOCKER-AGING",
    label: "Aging of Unresolved Blockers",
    category: "blocker_health",
    definition:
      "Age breakdown of unresolved blockers (< 24h, 24-48h, 48-72h, > 72h).",
    formula:
      "BUCKET(NOW() - blockers.created_at WHERE status IN ('open', 'in_progress', 'escalated'))",
    calculationType: "exact",
    sourceTables: ["blockers", "cohort_memberships"],
    applicableFilters: ["cohortId"],
    privacyConsiderations:
      "Flags friction without revealing student identity or text.",
  },
  {
    id: "M-BLOCKER-RESOLUTION-TIME",
    label: "Average Blocker Resolution Time",
    category: "blocker_health",
    definition:
      "Average elapsed time in hours between blocker creation and resolution/closure.",
    formula:
      "AVG(EXTRACT(EPOCH FROM (closed_at - created_at))/3600) FILTER (WHERE status IN ('resolved', 'closed'))",
    calculationType: "exact",
    sourceTables: ["blockers"],
    applicableFilters: ["cohortId"],
    privacyConsiderations:
      "Aggregate time in hours. Null if no blockers resolved.",
  },

  // 7. Explicitly Documented Unavailable Metrics
  {
    id: "M-GITHUB-CI-VELOCITY",
    label: "External GitHub CI Execution Latency",
    category: "review_queues",
    definition:
      "CI runtime and test-suite failure rates for student contribution PRs.",
    formula: "N/A",
    calculationType: "unavailable",
    sourceTables: [],
    applicableFilters: [],
    privacyConsiderations: "N/A",
    unavailabilityReason:
      "External GitHub check-suite webhooks and execution latencies are not persisted within the cohort database boundary.",
  },
  {
    id: "M-SUPPORT-CASE-NARRATIVES",
    label: "Support Case Sentiment & Narrative Analysis",
    category: "blocker_health",
    definition:
      "Text and sentiment analysis of student pastoral/support cases.",
    formula: "N/A",
    calculationType: "unavailable",
    sourceTables: [],
    applicableFilters: [],
    privacyConsiderations: "Excluded by design.",
    unavailabilityReason:
      "Strictly excluded by PRD and Feature Book security rules: confidential support case notes must never be surfaced in programme health reports.",
  },
  {
    id: "M-REALTIME-ATTENDANCE-ENGAGEMENT",
    label: "Realtime In-Session Video Engagement",
    category: "learner_progress",
    definition: "Live video engagement minutes during lectures.",
    formula: "N/A",
    calculationType: "unavailable",
    sourceTables: [],
    applicableFilters: [],
    privacyConsiderations: "N/A",
    unavailabilityReason:
      "Session attendance is recorded as post-hoc status (present, absent, excused, async_completed); live stream telemetry is not tracked.",
  },
];
