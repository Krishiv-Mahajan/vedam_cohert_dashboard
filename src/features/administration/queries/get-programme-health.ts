import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity/queries/get-user-authorization";
import { canAccessProgrammeHealth } from "../utils/admin-authorization";
import type {
  ProgrammeHealthFilter,
  ProgrammeHealthResult,
  ProgrammeHealthReport,
  CohortOverviewMetrics,
  LearnerProgressMetrics,
  MilestoneHealthMetrics,
  MilestoneSummaryItem,
  ProgressBucket,
  ReviewQueueMetrics,
  MentorLoadMetrics,
  MentorWorkloadItem,
  BlockerHealthMetrics,
  QueueAgingBreakdown,
  ReportingMetadata,
  SourceDomain,
  SourceAvailabilityStatus,
} from "../types/reporting";
import type { Database } from "@/types/database";

/**
 * Raw data payload structure for pure aggregation computation.
 */
export interface RawProgrammeHealthDataset {
  cohort: {
    id: string;
    code: string;
    name: string;
    status: Database["public"]["Enums"]["cohort_status"];
    intake_number: number;
    updated_at: string;
  };
  memberships: Array<{
    id: string;
    status: Database["public"]["Enums"]["membership_status"];
    academic_year: number;
    updated_at: string;
  }>;
  missions: Array<{
    id: string;
    code: string;
    day_number: number;
    due_day_number?: number;
    kind: Database["public"]["Enums"]["mission_kind"];
    track_id: string | null;
    track_code?: string | null;
    updated_at: string;
    published_title?: string;
  }>;
  submissions: Array<{
    id: string;
    membership_id: string;
    mission_id: string;
    status: Database["public"]["Enums"]["learning_submission_status"];
    accepted_at: string | null;
    updated_at: string;
    submitted_at?: string | null;
  }>;
  trackPlacements?: Array<{
    membership_id: string;
    track_id: string;
  }>;
  cohortOverviewAggregate?: {
    total_learners: number;
    active_learners: number;
    paused_learners: number;
    graduated_learners: number;
    withdrawn_learners: number;
    exited_learners: number;
  };
  programmeDay?: number | null;
  calendarStatusOverride?: "active" | "unstarted" | "no_calendar";
  contributionClaims?: Array<{
    id: string;
    status: Database["public"]["Enums"]["contribution_claim_status"];
    submitted_at: string | null;
    created_at: string;
    updated_at: string;
  }>;
  contributionQueueAggregate?: {
    pending_count: number;
    submitted_count: number | null;
    evidence_checks_count: number | null;
    in_review_count: number | null;
    awaiting_signoff_count: number | null;
    pending_timestamps: string[] | null;
    updated_at?: string;
  };
  pods?: Array<{
    id: string;
    name: string;
    status: Database["public"]["Enums"]["pod_status"];
    updated_at: string;
  }>;
  podMemberships?: Array<{
    id: string;
    pod_id: string;
    membership_id: string;
    status: Database["public"]["Enums"]["placement_status"];
  }>;
  mentorGrants?: Array<{
    id: string;
    user_id: string;
    scope_type: Database["public"]["Enums"]["grant_scope_type"];
    scope_id: string | null;
    mentor_name: string;
  }>;
  mentorLoadAggregate?: {
    active_mentors_count: number;
    total_active_pods: number;
    unassigned_learners_count: number | null;
    workload_distribution: Array<{
      mentor_id: string;
      mentor_name: string;
      assigned_pods_count: number;
      active_learners_count: number;
    }> | null;
    is_privacy_suppressed?: boolean;
  };
  blockers: Array<{
    id: string;
    pod_id: string;
    membership_id: string;
    status: Database["public"]["Enums"]["blocker_status"];
    created_at: string;
    closed_at: string | null;
    updated_at: string;
  }>;
  sourceStatusOverrides?: Partial<
    Record<SourceDomain, SourceAvailabilityStatus>
  >;
  sourceFreshnessOverrides?: Partial<Record<SourceDomain, string | null>>;
}

/**
 * Pure helper to calculate aging breakdown from an array of timestamps.
 */
export function calculateAgingBreakdown(
  timestamps: Array<string | Date | null | undefined>,
  now: Date = new Date(),
): QueueAgingBreakdown {
  let under24h = 0;
  let between24hAnd48h = 0;
  let between48hAnd72h = 0;
  let over72h = 0;
  let oldestPendingHours = 0;

  for (const ts of timestamps) {
    if (!ts) continue;
    const date = typeof ts === "string" ? new Date(ts) : ts;
    const ageMs = now.getTime() - date.getTime();
    if (ageMs < 0) continue; // Future timestamp edge case

    const ageHours = ageMs / (1000 * 60 * 60);
    if (ageHours > oldestPendingHours) {
      oldestPendingHours = Math.round(ageHours * 10) / 10;
    }

    if (ageHours < 24) {
      under24h++;
    } else if (ageHours < 48) {
      between24hAnd48h++;
    } else if (ageHours < 72) {
      between48hAnd72h++;
    } else {
      over72h++;
    }
  }

  return {
    under24h,
    between24hAnd48h,
    between48hAnd72h,
    over72h,
    oldestPendingHours,
  };
}

/**
 * Pure aggregation engine for F29 Programme Health.
 * Computes all metrics, enforces multi-track eligibility, calendar-aware pacing,
 * track-scoped milestone sequences, database/application privacy suppression,
 * and differencing attack protection.
 */
export function aggregateProgrammeHealth(
  dataset: RawProgrammeHealthDataset,
  filter: ProgrammeHealthFilter,
  referenceNow: Date = new Date(),
): ProgrammeHealthReport {
  const {
    cohort,
    memberships,
    missions,
    submissions,
    trackPlacements = [],
    cohortOverviewAggregate,
    programmeDay = null,
    calendarStatusOverride,
    contributionClaims = [],
    contributionQueueAggregate,
    pods = [],
    podMemberships = [],
    mentorGrants = [],
    mentorLoadAggregate,
    blockers,
    sourceStatusOverrides = {},
    sourceFreshnessOverrides = {},
  } = dataset;

  // -------------------------------------------------------------------------
  // 1. Cohort Overview Metrics
  // -------------------------------------------------------------------------
  const isCohortUnavailable =
    sourceStatusOverrides.cohort === "unavailable" ||
    sourceStatusOverrides.cohort === "error";

  let activeLearnersCount = 0;
  let pausedLearnersCount = 0;
  let graduatedLearnersCount = 0;
  let withdrawnLearnersCount = 0;
  let exitedLearnersCount = 0;

  const activeMemberships: typeof memberships = [];
  const activeMembershipIds = new Set<string>();

  for (const m of memberships) {
    switch (m.status) {
      case "active":
        activeLearnersCount++;
        activeMemberships.push(m);
        activeMembershipIds.add(m.id);
        break;
      case "paused":
        pausedLearnersCount++;
        break;
      case "graduated":
        graduatedLearnersCount++;
        break;
      case "withdrawn":
        withdrawnLearnersCount++;
        break;
      case "exited":
        exitedLearnersCount++;
        break;
    }
  }

  if (memberships.length === 0 && cohortOverviewAggregate) {
    activeLearnersCount = cohortOverviewAggregate.active_learners ?? 0;
    pausedLearnersCount = cohortOverviewAggregate.paused_learners ?? 0;
    graduatedLearnersCount = cohortOverviewAggregate.graduated_learners ?? 0;
    withdrawnLearnersCount = cohortOverviewAggregate.withdrawn_learners ?? 0;
    exitedLearnersCount = cohortOverviewAggregate.exited_learners ?? 0;
  }

  const rawTotalLearners =
    memberships.length === 0 && cohortOverviewAggregate
      ? (cohortOverviewAggregate.total_learners ?? 0)
      : memberships.length;
  const retentionRate =
    isCohortUnavailable || rawTotalLearners === 0
      ? isCohortUnavailable
        ? null
        : 0
      : Math.round(
          ((activeLearnersCount + graduatedLearnersCount) / rawTotalLearners) *
            1000,
        ) / 10;

  const overview: CohortOverviewMetrics = {
    cohortId: cohort.id,
    cohortCode: cohort.code,
    cohortName: cohort.name,
    cohortStatus: cohort.status,
    intakeNumber: cohort.intake_number,
    totalLearners: isCohortUnavailable ? null : rawTotalLearners,
    activeLearners: isCohortUnavailable ? null : activeLearnersCount,
    pausedLearners: isCohortUnavailable ? null : pausedLearnersCount,
    graduatedLearners: isCohortUnavailable ? null : graduatedLearnersCount,
    withdrawnLearners: isCohortUnavailable ? null : withdrawnLearnersCount,
    exitedLearners: isCohortUnavailable ? null : exitedLearnersCount,
    retentionRate,
  };

  // -------------------------------------------------------------------------
  // 2. Track Placements, Population Scoping & Differencing Protection
  // -------------------------------------------------------------------------
  const memberTrackMap = new Map<string, string>();
  for (const tp of trackPlacements) {
    memberTrackMap.set(tp.membership_id, tp.track_id);
  }

  // Scoped active learners: if filter.trackId is set, restrict to active learners in that track
  const scopedActiveLearners = filter.trackId
    ? activeMemberships.filter(
        (m) => memberTrackMap.get(m.id) === filter.trackId,
      )
    : activeMemberships;

  const scopedActiveLearnerIds = new Set(scopedActiveLearners.map((m) => m.id));
  const scopedPopulation = scopedActiveLearners.length;
  const isSmallGroup = scopedPopulation > 0 && scopedPopulation < 5;

  // Differencing Attack Protection:
  // Detect if any placed track in the cohort has active count between 1 and 4,
  // or if there is an unplaced active group in the cohort between 1 and 4.
  const trackActiveCounts = new Map<string, number>();
  let unplacedActiveCount = 0;
  for (const m of activeMemberships) {
    const tId = memberTrackMap.get(m.id);
    if (tId) {
      trackActiveCounts.set(tId, (trackActiveCounts.get(tId) ?? 0) + 1);
    } else {
      unplacedActiveCount++;
    }
  }
  const hasSmallComplementaryTrack =
    Array.from(trackActiveCounts.values()).some(
      (count) => count > 0 && count < 5,
    ) ||
    (unplacedActiveCount > 0 && unplacedActiveCount < 5);

  const isDifferencingProtected = Boolean(
    !filter.trackId && hasSmallComplementaryTrack,
  );

  const isPrivacySuppressed = Boolean(isSmallGroup || isDifferencingProtected);

  // -------------------------------------------------------------------------
  // 3. Relevant Missions & Per-Learner Eligibility
  // -------------------------------------------------------------------------
  const relevantMissions = filter.trackId
    ? missions.filter(
        (m) => m.track_id === null || m.track_id === filter.trackId,
      )
    : missions;

  const normalizedMissions = relevantMissions.map((m) => ({
    ...m,
    dueDayNumber: m.due_day_number ?? m.day_number,
  }));

  const submissionsByMission = new Map<string, typeof submissions>();
  const submissionsByMember = new Map<string, typeof submissions>();
  const acceptedMissionIdsByMember = new Map<string, Set<string>>();

  const submissionStatusCounts = {
    draft: 0,
    submitted: 0,
    changesRequested: 0,
    accepted: 0,
    withdrawn: 0,
  };

  const relevantMissionIds = new Set(normalizedMissions.map((m) => m.id));

  for (const sub of submissions) {
    if (!relevantMissionIds.has(sub.mission_id)) continue;

    const listForMission = submissionsByMission.get(sub.mission_id) ?? [];
    listForMission.push(sub);
    submissionsByMission.set(sub.mission_id, listForMission);

    const listForMember = submissionsByMember.get(sub.membership_id) ?? [];
    listForMember.push(sub);
    submissionsByMember.set(sub.membership_id, listForMember);

    if (sub.status === "accepted") {
      let acceptedSet = acceptedMissionIdsByMember.get(sub.membership_id);
      if (!acceptedSet) {
        acceptedSet = new Set<string>();
        acceptedMissionIdsByMember.set(sub.membership_id, acceptedSet);
      }
      acceptedSet.add(sub.mission_id);
    }

    switch (sub.status) {
      case "draft":
        submissionStatusCounts.draft++;
        break;
      case "submitted":
        submissionStatusCounts.submitted++;
        break;
      case "changes_requested":
        submissionStatusCounts.changesRequested++;
        break;
      case "accepted":
        submissionStatusCounts.accepted++;
        break;
      case "withdrawn":
        submissionStatusCounts.withdrawn++;
        break;
    }
  }

  const getLearnerEligibleMissions = (learnerMembershipId: string) => {
    const learnerTrackId = memberTrackMap.get(learnerMembershipId);
    return normalizedMissions.filter(
      (m) =>
        m.track_id === null ||
        (learnerTrackId && m.track_id === learnerTrackId),
    );
  };

  // -------------------------------------------------------------------------
  // 4. Learner Progress Distribution & Overall Completion Rate
  // -------------------------------------------------------------------------
  const bucketCounts = {
    b0_25: 0,
    b26_50: 0,
    b51_75: 0,
    b76_99: 0,
    b100: 0,
  };

  let totalEligibleRequiredSubmissions = 0;
  let totalAcceptedRequiredSubmissions = 0;
  let fallingBehindCount = 0;

  const calendarStatus: "active" | "unstarted" | "no_calendar" =
    calendarStatusOverride ??
    (programmeDay === null
      ? "no_calendar"
      : programmeDay <= 0
        ? "unstarted"
        : "active");

  for (const learner of scopedActiveLearners) {
    const eligibleMissions = getLearnerEligibleMissions(learner.id);
    const eligibleRequired = eligibleMissions.filter(
      (m) => m.kind === "required",
    );
    const acceptedMissionIds =
      acceptedMissionIdsByMember.get(learner.id) ?? new Set<string>();

    const acceptedRequiredCount = eligibleRequired.filter((m) =>
      acceptedMissionIds.has(m.id),
    ).length;

    totalEligibleRequiredSubmissions += eligibleRequired.length;
    totalAcceptedRequiredSubmissions += acceptedRequiredCount;

    const progressPct =
      eligibleRequired.length > 0
        ? (acceptedRequiredCount / eligibleRequired.length) * 100
        : 0;

    if (progressPct <= 25) {
      bucketCounts.b0_25++;
    } else if (progressPct <= 50) {
      bucketCounts.b26_50++;
    } else if (progressPct <= 75) {
      bucketCounts.b51_75++;
    } else if (progressPct < 100) {
      bucketCounts.b76_99++;
    } else {
      bucketCounts.b100++;
    }

    if (
      calendarStatus === "active" &&
      programmeDay !== null &&
      programmeDay > 0
    ) {
      const dueRequired = eligibleRequired.filter(
        (m) => m.dueDayNumber <= programmeDay,
      );
      if (dueRequired.length > 0) {
        const acceptedDueCount = dueRequired.filter((m) =>
          acceptedMissionIds.has(m.id),
        ).length;
        if (acceptedDueCount / dueRequired.length < 0.5) {
          fallingBehindCount++;
        }
      }
    }
  }

  const progressDistribution: ProgressBucket[] = [
    {
      range: "0-25%",
      count: bucketCounts.b0_25,
      percentage:
        scopedPopulation > 0
          ? Math.round((bucketCounts.b0_25 / scopedPopulation) * 1000) / 10
          : 0,
    },
    {
      range: "26-50%",
      count: bucketCounts.b26_50,
      percentage:
        scopedPopulation > 0
          ? Math.round((bucketCounts.b26_50 / scopedPopulation) * 1000) / 10
          : 0,
    },
    {
      range: "51-75%",
      count: bucketCounts.b51_75,
      percentage:
        scopedPopulation > 0
          ? Math.round((bucketCounts.b51_75 / scopedPopulation) * 1000) / 10
          : 0,
    },
    {
      range: "76-99%",
      count: bucketCounts.b76_99,
      percentage:
        scopedPopulation > 0
          ? Math.round((bucketCounts.b76_99 / scopedPopulation) * 1000) / 10
          : 0,
    },
    {
      range: "100%",
      count: bucketCounts.b100,
      percentage:
        scopedPopulation > 0
          ? Math.round((bucketCounts.b100 / scopedPopulation) * 1000) / 10
          : 0,
    },
  ];

  const isLearningUnavailable =
    sourceStatusOverrides.learning === "unavailable" ||
    sourceStatusOverrides.learning === "error";

  const overallCompletionRate = isLearningUnavailable
    ? null
    : totalEligibleRequiredSubmissions > 0
      ? Math.round(
          (totalAcceptedRequiredSubmissions /
            totalEligibleRequiredSubmissions) *
            1000,
        ) / 10
      : 0;

  const fallingBehindCriteria = isLearningUnavailable
    ? "Unavailable: Learning submissions could not be retrieved."
    : calendarStatus === "no_calendar"
      ? "Inactive: Cohort has no approved calendar schedule."
      : calendarStatus === "unstarted"
        ? `Inactive: Programme calendar has not reached Day 1 (current day: ${programmeDay}).`
        : `Active learners with < 50% completion of eligible required missions due by Day ${programmeDay}.`;

  const progress: LearnerProgressMetrics = {
    overallCompletionRate,
    totalEligibleRequiredSubmissions,
    acceptedSubmissionsCount: isLearningUnavailable
      ? null
      : totalAcceptedRequiredSubmissions,
    expectedTotalSubmissions: totalEligibleRequiredSubmissions,
    totalRequiredMissions: normalizedMissions.filter(
      (m) => m.kind === "required",
    ).length,
    progressDistribution: isLearningUnavailable ? null : progressDistribution,
    fallingBehindCount: isLearningUnavailable ? null : fallingBehindCount,
    fallingBehindCriteria,
    unassignedLearnersCount: null, // Assigned below
  };

  // -------------------------------------------------------------------------
  // 5. Milestone Health & Sequential Track-Scoped Drop-Off
  // -------------------------------------------------------------------------
  const commonMissions = normalizedMissions
    .filter((m) => m.track_id === null)
    .sort(
      (a, b) => a.day_number - b.day_number || a.code.localeCompare(b.code),
    );

  const trackMissionsMap = new Map<string, typeof normalizedMissions>();
  for (const m of normalizedMissions) {
    if (m.track_id !== null) {
      const list = trackMissionsMap.get(m.track_id) ?? [];
      list.push(m);
      trackMissionsMap.set(m.track_id, list);
    }
  }

  for (const list of Array.from(trackMissionsMap.values())) {
    list.sort(
      (a, b) => a.day_number - b.day_number || a.code.localeCompare(b.code),
    );
  }

  const processedMilestonesMap = new Map<string, MilestoneSummaryItem>();

  const processSequence = (
    seqMissions: typeof normalizedMissions,
    sequenceScope: "common" | "track",
  ) => {
    let prevMilestone: MilestoneSummaryItem | null = null;

    for (const mission of seqMissions) {
      const isCommon = mission.track_id === null;

      let eligibleLearnersCount = 0;
      if (isCommon) {
        eligibleLearnersCount = filter.trackId
          ? scopedPopulation
          : activeLearnersCount;
      } else {
        if (filter.trackId) {
          eligibleLearnersCount =
            mission.track_id === filter.trackId ? scopedPopulation : 0;
        } else {
          eligibleLearnersCount = activeMemberships.filter(
            (m) => memberTrackMap.get(m.id) === mission.track_id,
          ).length;
        }
      }

      const subs = submissionsByMission.get(mission.id) ?? [];
      const eligibleSubs = subs.filter((s) => {
        if (!activeMembershipIds.has(s.membership_id)) return false;
        if (filter.trackId && !scopedActiveLearnerIds.has(s.membership_id))
          return false;
        if (
          !isCommon &&
          memberTrackMap.get(s.membership_id) !== mission.track_id
        )
          return false;
        return true;
      });

      const submittedCount = isLearningUnavailable
        ? null
        : eligibleSubs.filter(
            (s) =>
              s.status === "submitted" ||
              s.status === "accepted" ||
              s.status === "changes_requested",
          ).length;
      const acceptedCount = isLearningUnavailable
        ? null
        : eligibleSubs.filter((s) => s.status === "accepted").length;

      const completionRate = isLearningUnavailable
        ? null
        : eligibleLearnersCount > 0
          ? Math.round(((acceptedCount ?? 0) / eligibleLearnersCount) * 1000) /
            10
          : 0;

      let dropOffFromPrevious: number | null = 0;
      let dropOffRate: number | null = 0;
      let precedingMissionCode: string | null = null;

      if (isLearningUnavailable) {
        dropOffFromPrevious = null;
        dropOffRate = null;
        if (mission.kind === "required" && prevMilestone !== null) {
          precedingMissionCode = prevMilestone.code;
        }
      } else if (mission.kind === "required") {
        if (prevMilestone !== null && prevMilestone.acceptedCount !== null) {
          precedingMissionCode = prevMilestone.code;
          dropOffFromPrevious = Math.max(
            0,
            prevMilestone.acceptedCount - (acceptedCount ?? 0),
          );
          dropOffRate = Math.max(
            0,
            Math.round(
              ((prevMilestone.completionRate ?? 0) - (completionRate ?? 0)) *
                10,
            ) / 10,
          );
        }
      }

      const summaryItem: MilestoneSummaryItem = {
        missionId: mission.id,
        code: mission.code,
        title: mission.published_title || mission.code,
        dayNumber: mission.day_number,
        dueDayNumber: mission.dueDayNumber,
        kind: mission.kind,
        trackId: mission.track_id,
        trackCode: mission.track_code ?? null,
        sequenceScope,
        precedingMissionCode,
        eligibleLearnersCount,
        submittedCount,
        acceptedCount,
        completionRate,
        dropOffFromPrevious,
        dropOffRate,
      };

      if (mission.kind === "required") {
        prevMilestone = summaryItem;
      }

      processedMilestonesMap.set(mission.id, summaryItem);
    }
  };

  processSequence(commonMissions, "common");
  for (const trackMissions of Array.from(trackMissionsMap.values())) {
    processSequence(trackMissions, "track");
  }

  const allMilestoneSummaries = normalizedMissions
    .sort((a, b) => a.day_number - b.day_number || a.code.localeCompare(b.code))
    .map((m) => processedMilestonesMap.get(m.id)!)
    .filter(Boolean);

  const requiredMissionsCount = normalizedMissions.filter(
    (m) => m.kind === "required",
  ).length;
  const optionalMissionsCount =
    normalizedMissions.length - requiredMissionsCount;

  const milestones: MilestoneHealthMetrics = {
    totalMissions: normalizedMissions.length,
    requiredMissionsCount,
    optionalMissionsCount,
    milestones: allMilestoneSummaries,
    submissionsByStatus: isLearningUnavailable ? null : submissionStatusCounts,
  };

  // -------------------------------------------------------------------------
  // 6. Review Queues Metrics
  // -------------------------------------------------------------------------
  const pendingLearningSubmissions = submissions.filter(
    (s) => s.status === "submitted" && relevantMissionIds.has(s.mission_id),
  );
  const learningSubmissionTimestamps = pendingLearningSubmissions.map(
    (s) => s.submitted_at || s.updated_at,
  );
  const learningQueueAging = calculateAgingBreakdown(
    learningSubmissionTimestamps,
    referenceNow,
  );

  const learningQueueStatus: SourceAvailabilityStatus =
    sourceStatusOverrides.learning ??
    (pendingLearningSubmissions.length > 0 ? "available" : "empty");

  const isLearningQueueUnavailable =
    learningQueueStatus === "unavailable" || learningQueueStatus === "error";

  let pendingContributionCount = 0;
  let claimStatusCounts = {
    submitted: 0,
    evidenceChecks: 0,
    inReview: 0,
    awaitingSignoff: 0,
  };
  let contributionQueueAging: QueueAgingBreakdown;
  let contributionQueueStatus: SourceAvailabilityStatus =
    sourceStatusOverrides.contributions ?? "empty";

  if (contributionQueueAggregate) {
    pendingContributionCount = contributionQueueAggregate.pending_count ?? 0;
    claimStatusCounts = {
      submitted: contributionQueueAggregate.submitted_count ?? 0,
      evidenceChecks: contributionQueueAggregate.evidence_checks_count ?? 0,
      inReview: contributionQueueAggregate.in_review_count ?? 0,
      awaitingSignoff: contributionQueueAggregate.awaiting_signoff_count ?? 0,
    };
    contributionQueueAging = calculateAgingBreakdown(
      contributionQueueAggregate.pending_timestamps || [],
      referenceNow,
    );
    contributionQueueStatus =
      sourceStatusOverrides.contributions ??
      (pendingContributionCount > 0 ? "available" : "empty");
  } else {
    const pendingClaims = contributionClaims.filter((c) =>
      [
        "submitted",
        "evidence_checks",
        "in_review",
        "awaiting_signoff",
      ].includes(c.status),
    );
    pendingContributionCount = pendingClaims.length;

    for (const c of pendingClaims) {
      if (c.status === "submitted") claimStatusCounts.submitted++;
      else if (c.status === "evidence_checks")
        claimStatusCounts.evidenceChecks++;
      else if (c.status === "in_review") claimStatusCounts.inReview++;
      else if (c.status === "awaiting_signoff")
        claimStatusCounts.awaitingSignoff++;
    }

    const claimTimestamps = pendingClaims.map(
      (c) => c.submitted_at || c.created_at,
    );
    contributionQueueAging = calculateAgingBreakdown(
      claimTimestamps,
      referenceNow,
    );
    contributionQueueStatus =
      sourceStatusOverrides.contributions ??
      (pendingContributionCount > 0 ? "available" : "empty");
  }

  const isContributionsUnavailable =
    contributionQueueStatus === "unavailable" ||
    contributionQueueStatus === "error";

  const totalPendingReviews =
    isLearningQueueUnavailable || isContributionsUnavailable
      ? null
      : pendingLearningSubmissions.length + pendingContributionCount;

  const reviewQueues: ReviewQueueMetrics = {
    totalPendingReviews,
    learningQueue: {
      pendingCount: isLearningQueueUnavailable
        ? null
        : pendingLearningSubmissions.length,
      aging: isLearningQueueUnavailable ? null : learningQueueAging,
      status: learningQueueStatus,
    },
    contributionQueue: {
      pendingCount: isContributionsUnavailable
        ? null
        : pendingContributionCount,
      breakdownByStatus: isContributionsUnavailable
        ? null
        : isPrivacySuppressed
          ? null
          : claimStatusCounts,
      aging: isContributionsUnavailable
        ? null
        : isPrivacySuppressed
          ? null
          : contributionQueueAging,
      status: contributionQueueStatus,
      isBreakdownSuppressed: isContributionsUnavailable
        ? false
        : isPrivacySuppressed,
    },
  };

  // -------------------------------------------------------------------------
  // 7. Mentor Load Metrics & Database Privacy Enforcement
  // -------------------------------------------------------------------------
  let activeMentorsCount = 0;
  let totalPodsCount = 0;
  let unassignedLearnersCount: number | null = 0;
  let workloadDistribution: MentorWorkloadItem[] = [];
  let minLearners = Number.MAX_SAFE_INTEGER;
  let maxLearners = 0;
  let mentorLoadStatus: SourceAvailabilityStatus =
    sourceStatusOverrides.mentorship ?? "empty";

  if (mentorLoadAggregate) {
    activeMentorsCount = mentorLoadAggregate.active_mentors_count;
    totalPodsCount = mentorLoadAggregate.total_active_pods;
    unassignedLearnersCount = mentorLoadAggregate.unassigned_learners_count;

    const isSuppressed = Boolean(
      mentorLoadAggregate.is_privacy_suppressed ||
      isSmallGroup ||
      isDifferencingProtected,
    );

    if (!isSuppressed && mentorLoadAggregate.workload_distribution) {
      workloadDistribution = mentorLoadAggregate.workload_distribution.map(
        (mw) => {
          if (mw.active_learners_count < minLearners)
            minLearners = mw.active_learners_count;
          if (mw.active_learners_count > maxLearners)
            maxLearners = mw.active_learners_count;
          return {
            mentorId: mw.mentor_id,
            mentorName: mw.mentor_name,
            assignedPodsCount: mw.assigned_pods_count,
            activeLearnersCount: mw.active_learners_count,
          };
        },
      );
    }

    mentorLoadStatus =
      sourceStatusOverrides.mentorship ??
      (activeMentorsCount > 0 ? "available" : "empty");
  } else {
    const activePods = pods.filter(
      (p) => p.status === "forming" || p.status === "active",
    );
    const activePodIds = new Set(activePods.map((p) => p.id));
    const targetLearnerIds = filter.trackId
      ? scopedActiveLearnerIds
      : activeMembershipIds;

    const activePodMemberships = podMemberships.filter(
      (pm) =>
        pm.status === "active" &&
        activePodIds.has(pm.pod_id) &&
        targetLearnerIds.has(pm.membership_id),
    );

    const scopedPodIds = filter.trackId
      ? new Set(activePodMemberships.map((pm) => pm.pod_id))
      : activePodIds;

    totalPodsCount = scopedPodIds.size;

    const learnersByPod = new Map<string, number>();
    const assignedLearnerIds = new Set<string>();

    for (const pm of activePodMemberships) {
      learnersByPod.set(pm.pod_id, (learnersByPod.get(pm.pod_id) ?? 0) + 1);
      assignedLearnerIds.add(pm.membership_id);
    }

    unassignedLearnersCount = Math.max(
      0,
      scopedPopulation - assignedLearnerIds.size,
    );

    const mentorMap = new Map<
      string,
      {
        mentorId: string;
        mentorName: string;
        pods: Set<string>;
        learnersCount: number;
      }
    >();

    for (const g of mentorGrants) {
      let entry = mentorMap.get(g.user_id);
      if (!entry) {
        entry = {
          mentorId: g.user_id,
          mentorName: isSmallGroup ? "Mentor (Protected)" : g.mentor_name,
          pods: new Set(),
          learnersCount: 0,
        };
        mentorMap.set(g.user_id, entry);
      }

      if (
        g.scope_type === "pod" &&
        g.scope_id &&
        scopedPodIds.has(g.scope_id)
      ) {
        entry.pods.add(g.scope_id);
      } else if (g.scope_type === "cohort" && g.scope_id === cohort.id) {
        for (const podId of scopedPodIds) {
          entry.pods.add(podId);
        }
      }
    }

    for (const entry of Array.from(mentorMap.values())) {
      if (entry.pods.size === 0) continue;

      let totalLearnersForMentor = 0;
      for (const podId of Array.from(entry.pods)) {
        totalLearnersForMentor += learnersByPod.get(podId) ?? 0;
      }
      entry.learnersCount = totalLearnersForMentor;

      if (totalLearnersForMentor < minLearners)
        minLearners = totalLearnersForMentor;
      if (totalLearnersForMentor > maxLearners)
        maxLearners = totalLearnersForMentor;

      workloadDistribution.push({
        mentorId: isSmallGroup ? "suppressed" : entry.mentorId,
        mentorName: entry.mentorName,
        assignedPodsCount: entry.pods.size,
        activeLearnersCount: totalLearnersForMentor,
      });
    }

    activeMentorsCount = workloadDistribution.length;
    mentorLoadStatus =
      sourceStatusOverrides.mentorship ??
      (activeMentorsCount > 0 ? "available" : "empty");
  }

  const isMentorshipUnavailable =
    mentorLoadStatus === "unavailable" || mentorLoadStatus === "error";

  const isPrivacySuppressedResolved = Boolean(
    !isMentorshipUnavailable &&
    (isPrivacySuppressed || mentorLoadAggregate?.is_privacy_suppressed),
  );

  if (isMentorshipUnavailable) {
    progress.unassignedLearnersCount = null;
    progress.isUnassignedLearnersSuppressed = false;
  } else {
    progress.unassignedLearnersCount = isPrivacySuppressedResolved
      ? null
      : unassignedLearnersCount;
    progress.isUnassignedLearnersSuppressed = isPrivacySuppressedResolved;
  }

  const averageLearnersPerMentor = isMentorshipUnavailable
    ? null
    : isPrivacySuppressedResolved
      ? null
      : (activeMentorsCount ?? 0) > 0
        ? Math.round((scopedPopulation / (activeMentorsCount as number)) * 10) /
          10
        : 0;

  const mentorLoad: MentorLoadMetrics = {
    activeMentorsCount: isMentorshipUnavailable ? null : activeMentorsCount,
    totalPodsCount: isMentorshipUnavailable ? null : totalPodsCount,
    averageLearnersPerMentor,
    minLearnersPerMentor: isMentorshipUnavailable
      ? null
      : isPrivacySuppressedResolved
        ? null
        : (activeMentorsCount ?? 0) > 0
          ? minLearners === Number.MAX_SAFE_INTEGER
            ? 0
            : minLearners
          : 0,
    maxLearnersPerMentor: isMentorshipUnavailable
      ? null
      : isPrivacySuppressedResolved
        ? null
        : (activeMentorsCount ?? 0) > 0
          ? maxLearners
          : 0,
    unassignedLearnersCount: isMentorshipUnavailable
      ? null
      : isPrivacySuppressedResolved
        ? null
        : unassignedLearnersCount,
    workloadDistribution: isMentorshipUnavailable
      ? null
      : isPrivacySuppressedResolved
        ? null
        : workloadDistribution,
    isPrivacySuppressed: isPrivacySuppressedResolved,
    status: mentorLoadStatus,
  };

  // -------------------------------------------------------------------------
  // 8. Blocker Health Metrics
  // -------------------------------------------------------------------------
  let openBlockers = 0;
  let inProgressBlockers = 0;
  let escalatedBlockers = 0;
  let resolvedBlockers = 0;
  let closedBlockers = 0;

  const unresolvedBlockerTimestamps: string[] = [];
  let totalResolutionTimeHours = 0;
  let resolvedWithTimestampsCount = 0;

  const windowCutoff = filter.windowDays
    ? new Date(referenceNow.getTime() - filter.windowDays * 24 * 60 * 60 * 1000)
    : null;

  const effectiveBlockers = windowCutoff
    ? blockers.filter((b) => {
        const createdDate = new Date(b.created_at);
        const updatedDate = b.updated_at ? new Date(b.updated_at) : null;
        const closedDate = b.closed_at ? new Date(b.closed_at) : null;
        return (
          createdDate >= windowCutoff ||
          (updatedDate && updatedDate >= windowCutoff) ||
          (closedDate && closedDate >= windowCutoff)
        );
      })
    : blockers;

  for (const b of effectiveBlockers) {
    switch (b.status) {
      case "open":
        openBlockers++;
        unresolvedBlockerTimestamps.push(b.created_at);
        break;
      case "in_progress":
        inProgressBlockers++;
        unresolvedBlockerTimestamps.push(b.created_at);
        break;
      case "escalated":
        escalatedBlockers++;
        unresolvedBlockerTimestamps.push(b.created_at);
        break;
      case "resolved":
        resolvedBlockers++;
        if (b.closed_at) {
          const resMs =
            new Date(b.closed_at).getTime() - new Date(b.created_at).getTime();
          if (resMs >= 0) {
            totalResolutionTimeHours += resMs / (1000 * 60 * 60);
            resolvedWithTimestampsCount++;
          }
        }
        break;
      case "closed":
        closedBlockers++;
        if (b.closed_at) {
          const resMs =
            new Date(b.closed_at).getTime() - new Date(b.created_at).getTime();
          if (resMs >= 0) {
            totalResolutionTimeHours += resMs / (1000 * 60 * 60);
            resolvedWithTimestampsCount++;
          }
        }
        break;
    }
  }

  const blockerAging = calculateAgingBreakdown(
    unresolvedBlockerTimestamps,
    referenceNow,
  );
  const overdueBlockersCount =
    blockerAging.between48hAnd72h + blockerAging.over72h;
  const averageResolutionTimeHours =
    resolvedWithTimestampsCount > 0
      ? Math.round(
          (totalResolutionTimeHours / resolvedWithTimestampsCount) * 10,
        ) / 10
      : null;

  const blockerStatus =
    sourceStatusOverrides.blockers ??
    (blockers.length > 0 ? "available" : "empty");

  const isBlockersUnavailable =
    blockerStatus === "unavailable" || blockerStatus === "error";

  const blockerHealth: BlockerHealthMetrics = {
    totalBlockers: isBlockersUnavailable ? null : blockers.length,
    activeBlockersCount: isBlockersUnavailable
      ? null
      : openBlockers + inProgressBlockers + escalatedBlockers,
    statusBreakdown: isBlockersUnavailable
      ? null
      : isSmallGroup
        ? null
        : {
            open: openBlockers,
            inProgress: inProgressBlockers,
            escalated: escalatedBlockers,
            resolved: resolvedBlockers,
            closed: closedBlockers,
          },
    agingUnresolved: isBlockersUnavailable
      ? null
      : isSmallGroup
        ? null
        : blockerAging,
    averageResolutionTimeHours: isBlockersUnavailable
      ? null
      : isSmallGroup
        ? null
        : averageResolutionTimeHours,
    overdueBlockersCount: isBlockersUnavailable
      ? null
      : isSmallGroup
        ? null
        : overdueBlockersCount,
    status: blockerStatus,
    isBreakdownSuppressed: isBlockersUnavailable ? false : isSmallGroup,
  };

  // -------------------------------------------------------------------------
  // 9. Reporting Provenance, Freshness & Metadata
  // -------------------------------------------------------------------------
  let latestUpdate = new Date(cohort.updated_at || referenceNow);

  let latestLearningUpdate: string | null = null;
  let latestContributionUpdate: string | null = null;
  let latestMentorshipUpdate: string | null = null;
  let latestBlockerUpdate: string | null = null;

  const checkFresher = (dateStr?: string | null) => {
    if (!dateStr) return;
    const d = new Date(dateStr);
    if (d.getTime() > latestUpdate.getTime()) {
      latestUpdate = d;
    }
  };

  memberships.forEach((m) => checkFresher(m.updated_at));

  missions.forEach((m) => {
    checkFresher(m.updated_at);
    if (!latestLearningUpdate || m.updated_at > latestLearningUpdate) {
      latestLearningUpdate = m.updated_at;
    }
  });

  submissions.forEach((s) => {
    checkFresher(s.updated_at);
    if (!latestLearningUpdate || s.updated_at > latestLearningUpdate) {
      latestLearningUpdate = s.updated_at;
    }
  });

  contributionClaims.forEach((c) => {
    checkFresher(c.updated_at);
    if (!latestContributionUpdate || c.updated_at > latestContributionUpdate) {
      latestContributionUpdate = c.updated_at;
    }
  });

  pods.forEach((p) => {
    checkFresher(p.updated_at);
    if (!latestMentorshipUpdate || p.updated_at > latestMentorshipUpdate) {
      latestMentorshipUpdate = p.updated_at;
    }
  });

  blockers.forEach((b) => {
    checkFresher(b.updated_at);
    if (!latestBlockerUpdate || b.updated_at > latestBlockerUpdate) {
      latestBlockerUpdate = b.updated_at;
    }
  });

  const knownLimitations = [
    "External GitHub CI execution latencies and check-suite failures are outside the local cohort database boundary.",
    "Confidential student support case narratives and private support notes are excluded from reporting by policy.",
    "Small groups (< 5 active learners in requested scope) have individual mentor workloads suppressed to prevent re-identification.",
    "Milestone completion and progress calculations are evaluated strictly against active student track placements.",
  ];

  if (isLearningUnavailable) {
    knownLimitations.push(
      "Learning submissions data source is unavailable or encountered an error; progress, milestone completions, and review queue metrics are unmeasured.",
    );
  }
  if (isContributionsUnavailable) {
    knownLimitations.push(
      "Contribution claims data source is unavailable or encountered an error; contribution review queue is unmeasured.",
    );
  }
  if (isMentorshipUnavailable) {
    knownLimitations.push(
      "Mentorship data source is unavailable or encountered an error; mentor capacity and pod allocations are unmeasured.",
    );
  }
  if (isBlockersUnavailable) {
    knownLimitations.push(
      "Student blockers data source is unavailable or encountered an error; blocker metrics are unmeasured.",
    );
  }

  const privacyNotice = isSmallGroup
    ? "Small group privacy rules applied: subgroup populations < 5 active learners have individual identifiers and granular distributions suppressed."
    : isDifferencingProtected
      ? "Differencing protection active: Cohort contains small tracks (< 5 learners). Granular metric subtraction is actively monitored and protected."
      : "Privacy boundaries intact: personal contact information, diagnostic responses, and confidential support case texts are strictly excluded.";

  const sourceAvailability: Record<SourceDomain, SourceAvailabilityStatus> = {
    cohort:
      sourceStatusOverrides.cohort ??
      ((overview.totalLearners ?? 0) > 0 ? "available" : "empty"),
    learning:
      sourceStatusOverrides.learning ??
      (milestones.totalMissions > 0 ? "available" : "empty"),
    contributions: reviewQueues.contributionQueue.status,
    mentorship: mentorLoad.status,
    blockers: blockerHealth.status,
    calendar:
      sourceStatusOverrides.calendar ??
      (calendarStatus === "active"
        ? "available"
        : calendarStatus === "unstarted"
          ? "empty"
          : "unavailable"),
  };

  const sourceFreshness: Record<SourceDomain, string | null> = {
    cohort:
      sourceFreshnessOverrides.cohort ??
      (isCohortUnavailable ? null : cohort.updated_at || null),
    learning:
      sourceFreshnessOverrides.learning ??
      (isLearningUnavailable ? null : latestLearningUpdate),
    contributions:
      sourceFreshnessOverrides.contributions ??
      (isContributionsUnavailable ? null : latestContributionUpdate),
    mentorship:
      sourceFreshnessOverrides.mentorship ??
      (isMentorshipUnavailable ? null : latestMentorshipUpdate),
    blockers:
      sourceFreshnessOverrides.blockers ??
      (isBlockersUnavailable ? null : latestBlockerUpdate),
    calendar:
      sourceFreshnessOverrides.calendar ??
      (calendarStatus === "active" ? cohort.updated_at : null),
  };

  const suppressedFields: string[] = [];
  if (isPrivacySuppressedResolved) {
    suppressedFields.push("mentorLoad.workloadDistribution");
    suppressedFields.push("mentorLoad.unassignedLearnersCount");
    suppressedFields.push("mentorLoad.averageLearnersPerMentor");
    suppressedFields.push("mentorLoad.minLearnersPerMentor");
    suppressedFields.push("mentorLoad.maxLearnersPerMentor");
    suppressedFields.push("progress.unassignedLearnersCount");
  }
  if (isPrivacySuppressed) {
    suppressedFields.push("reviewQueues.contributionQueue.breakdownByStatus");
    suppressedFields.push("reviewQueues.contributionQueue.aging");
  }
  if (isSmallGroup) {
    suppressedFields.push("blockers.statusBreakdown");
    suppressedFields.push("blockers.agingUnresolved");
    suppressedFields.push("blockers.overdueBlockersCount");
  }

  if (filter.windowDays) {
    knownLimitations.push(
      `Observation window active: time-sensitive metrics reflect activity within the last ${filter.windowDays} days.`,
    );
  }

  const metadata: ReportingMetadata = {
    generatedAt: referenceNow.toISOString(),
    cohortId: cohort.id,
    cohortName: cohort.name,
    trackId: filter.trackId || null,
    programmeDay,
    calendarStatus,
    dataFreshnessTimestamp: latestUpdate.toISOString(),
    sourceAvailability,
    sourceFreshness,
    metricDefinitionsVersion: "1.0.0",
    knownLimitations,
    privacyNotice,
    isSmallGroupSuppressed: isSmallGroup,
    isDifferencingProtected,
    scopedPopulation,
    suppressedFields,
    windowDays: filter.windowDays ?? null,
  };

  return {
    overview,
    progress,
    milestones,
    reviewQueues,
    mentorLoad,
    blockers: blockerHealth,
    metadata,
  };
}

export interface ProgrammeHealthRpcResult {
  programme_day: number | null;
  track_placements: Array<{ membership_id: string; track_id: string }>;
  contribution_queue: {
    pending_count: number;
    submitted_count: number | null;
    evidence_checks_count: number | null;
    in_review_count: number | null;
    awaiting_signoff_count: number | null;
    pending_timestamps: string[] | null;
  };
  mentor_load: {
    active_mentors_count: number;
    total_active_pods: number;
    unassigned_learners_count: number | null;
    workload_distribution: Array<{
      mentor_id: string;
      mentor_name: string;
      assigned_pods_count: number;
      active_learners_count: number;
    }> | null;
    is_privacy_suppressed: boolean;
  };
  scoped_population: number;
  cohort_overview?: {
    total_learners: number;
    active_learners: number;
    paused_learners: number;
    graduated_learners: number;
    withdrawn_learners: number;
    exited_learners: number;
  };
  is_small_group_suppressed: boolean;
  is_differencing_protected?: boolean;
}

/**
 * Server-side query function to retrieve the complete Programme Health Report (F29).
 *
 * Enforces server-side authorization:
 * - Platform Admin & Governance (Global): Any cohort, cohort-wide or track-scoped
 * - Governance & Curriculum Lead (Cohort Scoped): Designated cohort, cohort-wide or track-scoped
 * - Track Lead (Scoped): Designated cohort AND matching track only. Cohort-wide is STRICTLY DENIED.
 * - Regular students and unauthorized staff: Fail-closed (denied)
 *
 * Security & Failure Invariants:
 * - Fails closed immediately on RPC authorization or database errors.
 * - Never falls back to broad direct table queries that could bypass authorization or RLS.
 * - When trackId is supplied, all returned data is strictly isolated to that track.
 */
export async function getProgrammeHealth(
  filter: ProgrammeHealthFilter,
): Promise<ProgrammeHealthResult> {
  try {
    const supabase = await createClient();

    // 1. Authenticate caller (fail closed)
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return {
        success: false,
        error: "Authentication required to access programme health reporting.",
      };
    }

    // 2. Authorize caller against F29 capability and scope
    const authResult = await getUserAuthorization(supabase, user.id);
    if (
      !canAccessProgrammeHealth(authResult, filter.cohortId, filter.trackId)
    ) {
      return {
        success: false,
        error:
          "Unauthorized: You do not possess required staff permissions to access programme health for this scope.",
      };
    }

    // 3. Fetch Cohort Record
    const { data: cohortData, error: cohortError } = await supabase
      .from("cohorts")
      .select("id, code, name, status, intake_number, updated_at")
      .eq("id", filter.cohortId)
      .maybeSingle();

    if (cohortError || !cohortData) {
      return {
        success: false,
        error: cohortError
          ? `Failed to load cohort: ${cohortError.message}`
          : "Cohort not found.",
      };
    }

    // 4. Execute Secure Aggregation RPC
    const { data: aggregateResult, error: rpcError } = await supabase.rpc(
      "get_programme_health_reporting_data",
      {
        p_cohort_id: filter.cohortId,
        p_track_id: filter.trackId || null,
      },
    );

    // CRITICAL P0 INVARIANT: Reporting must fail closed!
    // Never fall back to broad direct table queries on authorization or execution failure.
    if (rpcError || !aggregateResult) {
      console.error(
        "[GET_PROGRAMME_HEALTH_RPC_ERROR] Reporting RPC failed or denied:",
        rpcError?.message,
      );
      const isAuthError =
        rpcError?.message?.includes("Unauthorized") ||
        rpcError?.code === "42501" ||
        rpcError?.code === "P0001";

      return {
        success: false,
        error: isAuthError
          ? "Unauthorized: You do not possess required staff permissions to access programme health for this scope."
          : `Failed to load reporting aggregates: ${rpcError?.message || "Reporting data service unavailable."}`,
      };
    }

    const rpcData = aggregateResult as unknown as ProgrammeHealthRpcResult;

    // 5. Fetch Enrolled Memberships (strictly scoped if filter.trackId is supplied)
    let membershipsQuery = supabase
      .from("cohort_memberships")
      .select("id, status, academic_year, updated_at")
      .eq("cohort_id", filter.cohortId);

    // When trackId is filtered, only query memberships belonging to that track
    if (filter.trackId) {
      const allowedMembershipIds = rpcData.track_placements.map(
        (tp) => tp.membership_id,
      );
      if (allowedMembershipIds.length === 0) {
        membershipsQuery = membershipsQuery.in("id", [
          "00000000-0000-0000-0000-000000000000",
        ]);
      } else {
        membershipsQuery = membershipsQuery.in("id", allowedMembershipIds);
      }
    }

    const { data: membershipsData, error: membershipsError } =
      await membershipsQuery;

    if (membershipsError) {
      return {
        success: false,
        error: `Failed to load cohort memberships: ${membershipsError.message}`,
      };
    }

    const memberships = membershipsData || [];
    const membershipIds = memberships.map((m) => m.id);

    // 6. Fetch Missions & Published Mission Versions (including due_day_number)
    let missionsQuery = supabase
      .from("missions")
      .select(
        `
        id,
        code,
        day_number,
        kind,
        track_id,
        updated_at,
        mission_versions (
          title,
          status,
          due_day_number
        )
      `,
      )
      .eq("cohort_id", filter.cohortId);

    if (filter.trackId) {
      missionsQuery = missionsQuery.or(
        `track_id.is.null,track_id.eq.${filter.trackId}`,
      );
    }

    const { data: missionsData, error: missionsError } = await missionsQuery;
    if (missionsError) {
      return {
        success: false,
        error: `Failed to load cohort missions: ${missionsError.message}`,
      };
    }

    interface RawMissionVersionItem {
      title: string;
      status: string;
      due_day_number?: number | null;
    }

    const formattedMissions = (missionsData || []).map((m) => {
      const versions = Array.isArray(m.mission_versions)
        ? (m.mission_versions as unknown as RawMissionVersionItem[])
        : m.mission_versions
          ? [m.mission_versions as unknown as RawMissionVersionItem]
          : [];
      const published =
        versions.find((v) => v.status === "published") || versions[0];

      return {
        id: m.id,
        code: m.code,
        day_number: m.day_number,
        due_day_number: published?.due_day_number ?? m.day_number,
        kind: m.kind,
        track_id: m.track_id,
        updated_at: m.updated_at,
        published_title: published?.title || m.code,
      };
    });

    // 7. Fetch Learning Submissions (strictly for scoped memberships)
    let submissions: RawProgrammeHealthDataset["submissions"] = [];
    if (membershipIds.length > 0) {
      const { data: subsData, error: subsError } = await supabase
        .from("learning_submissions")
        .select(
          `
          id,
          membership_id,
          mission_id,
          status,
          accepted_at,
          updated_at,
          learning_submission_versions (
            submitted_at,
            status
          )
        `,
        )
        .in("membership_id", membershipIds);

      if (subsError) {
        console.error(
          "[GET_PROGRAMME_HEALTH_SUBS_ERROR] Failed to load learning submissions:",
          subsError.message,
        );
        return {
          success: false,
          error: `Failed to load learning submissions: ${subsError.message}`,
        };
      }

      if (subsData) {
        interface RawSubmissionVersionItem {
          submitted_at: string | null;
          status: string;
        }

        submissions = subsData.map((s) => {
          const versions = Array.isArray(s.learning_submission_versions)
            ? (s.learning_submission_versions as unknown as RawSubmissionVersionItem[])
            : s.learning_submission_versions
              ? [
                  s.learning_submission_versions as unknown as RawSubmissionVersionItem,
                ]
              : [];
          const submittedVer =
            versions.find((v) => v.status === "submitted") || versions[0];

          return {
            id: s.id,
            membership_id: s.membership_id,
            mission_id: s.mission_id,
            status: s.status,
            accepted_at: s.accepted_at,
            updated_at: s.updated_at,
            submitted_at: submittedVer?.submitted_at || null,
          };
        });
      }
    }

    // 8. Fetch Student Blockers (strictly for scoped memberships)
    let blockers: RawProgrammeHealthDataset["blockers"] = [];
    if (membershipIds.length > 0) {
      const { data: blockersData, error: blockersError } = await supabase
        .from("blockers")
        .select(
          "id, pod_id, membership_id, status, created_at, closed_at, updated_at",
        )
        .in("membership_id", membershipIds);

      if (blockersError) {
        console.error(
          "[GET_PROGRAMME_HEALTH_BLOCKERS_ERROR] Failed to load student blockers:",
          blockersError.message,
        );
        return {
          success: false,
          error: `Failed to load student blockers: ${blockersError.message}`,
        };
      }

      blockers = blockersData || [];
    }

    // 9. Assemble Dataset for Pure Aggregation Engine
    const dataset: RawProgrammeHealthDataset = {
      cohort: cohortData,
      memberships,
      missions: formattedMissions,
      submissions,
      trackPlacements: rpcData.track_placements,
      cohortOverviewAggregate: rpcData.cohort_overview,
      programmeDay: rpcData.programme_day,
      contributionQueueAggregate: rpcData.contribution_queue,
      mentorLoadAggregate: rpcData.mentor_load,
      blockers,
    };

    const report = aggregateProgrammeHealth(dataset, filter);

    return {
      success: true,
      report,
    };
  } catch (err) {
    console.error("[GET_PROGRAMME_HEALTH_UNEXPECTED]", err);
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "An unexpected error occurred while computing programme health report.",
    };
  }
}
