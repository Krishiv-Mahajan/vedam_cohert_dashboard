import type { ProgrammeHealthReport } from "../types/reporting";
import { F29_METRIC_CATALOG } from "../types/reporting";

const FORMULA_PREFIX_REGEX = /^[\s]*[=+\-@\t\r]/;

/**
 * Sanitizes cell values to neutralize spreadsheet formula injection attacks (CSV Injection / CWE-1236).
 * Prepend a single quote (') if the raw text begins with formula triggers (=, +, -, @, tab, CR).
 */
export function sanitizeCSVValue(val: unknown): string {
  if (val === null || val === undefined) {
    return "";
  }

  let str: string;
  if (typeof val === "object") {
    str = JSON.stringify(val);
  } else {
    str = String(val);
  }

  // Defend against formula injection
  if (FORMULA_PREFIX_REGEX.test(str)) {
    str = `'${str}`;
  }

  // Quote escaping per RFC 4180
  if (
    str.includes(",") ||
    str.includes('"') ||
    str.includes("\n") ||
    str.includes("\r")
  ) {
    return `"${str.replace(/"/g, '""')}"`;
  }

  return str;
}

/**
 * Builds a structured, multi-section CSV export of the Programme Health Report.
 * Respects all privacy boundaries and excludes confidential support narratives.
 */
export function formatProgrammeHealthAsCSV(
  report: ProgrammeHealthReport,
): string {
  const lines: string[] = [];

  const addRow = (...cells: unknown[]) => {
    lines.push(cells.map(sanitizeCSVValue).join(","));
  };

  const addBlank = () => lines.push("");
  const addHeader = (sectionTitle: string) => {
    if (lines.length > 0) addBlank();
    addRow(`=== ${sectionTitle} ===`);
  };

  // 1. Report Metadata
  addHeader("REPORT METADATA");
  addRow("Cohort Code", report.overview.cohortCode);
  addRow("Cohort Name", report.overview.cohortName);
  addRow("Cohort Status", report.overview.cohortStatus);
  addRow("Intake Number", report.overview.intakeNumber);
  addRow("Track Scope", report.metadata.trackId ?? "Cohort-wide (All Tracks)");
  addRow("Generated At (UTC)", report.metadata.generatedAt);
  addRow("Data Freshness Timestamp", report.metadata.dataFreshnessTimestamp);
  addRow(
    "Programme Calendar Day",
    report.metadata.programmeDay ?? "Unstarted / Inactive",
  );
  addRow("Calendar Status", report.metadata.calendarStatus);
  addRow(
    "Observation Window",
    report.metadata.windowDays
      ? `Last ${report.metadata.windowDays} Days`
      : "Cohort-to-date (All Time)",
  );
  addRow("Scoped Population", report.metadata.scopedPopulation);
  addRow(
    "Small Group Privacy Suppressed",
    report.metadata.isSmallGroupSuppressed ? "YES" : "NO",
  );
  addRow(
    "Differencing Protection Active",
    report.metadata.isDifferencingProtected ? "YES" : "NO",
  );
  addRow(
    "Suppressed Fields",
    (report.metadata.suppressedFields || []).join("; ") || "None",
  );
  addRow("Privacy Notice", report.metadata.privacyNotice);

  // 2. Data Sources Availability
  addHeader("DATA SOURCE FRESHNESS & AVAILABILITY");
  addRow("Domain", "Availability Status", "Last Freshness Timestamp");
  for (const [domain, status] of Object.entries(
    report.metadata.sourceAvailability,
  )) {
    const freshness =
      report.metadata.sourceFreshness[
        domain as keyof typeof report.metadata.sourceFreshness
      ] ?? "N/A";
    addRow(domain, status, freshness);
  }

  // 3. Cohort Overview Metrics
  addHeader("COHORT OVERVIEW");
  addRow("Metric", "Value", "Notes / Calculation Type");
  addRow("Total Enrolled Learners", report.overview.totalLearners ?? "Unknown");
  addRow("Active Learners", report.overview.activeLearners ?? "Unknown");
  addRow("Paused Learners", report.overview.pausedLearners ?? "Unknown");
  addRow("Graduated Learners", report.overview.graduatedLearners ?? "Unknown");
  addRow("Withdrawn Learners", report.overview.withdrawnLearners ?? "Unknown");
  addRow("Exited Learners", report.overview.exitedLearners ?? "Unknown");
  addRow(
    "Retention Rate",
    report.overview.retentionRate !== null
      ? `${report.overview.retentionRate.toFixed(1)}%`
      : "Unknown / Suppressed",
    "Provisional policy metric: (active + graduated) / total * 100",
  );

  // 4. Learner Progress
  addHeader("LEARNER PROGRESS (REQUIRED MISSIONS)");
  addRow("Metric", "Value", "Notes / Denominator");
  addRow(
    "Overall Completion Rate",
    report.progress.overallCompletionRate !== null
      ? `${report.progress.overallCompletionRate.toFixed(1)}%`
      : "Unavailable",
    `Accepted: ${report.progress.acceptedSubmissionsCount ?? "N/A"} / Total Eligible Required: ${report.progress.totalEligibleRequiredSubmissions}`,
  );
  addRow(
    "Learners Falling Behind",
    report.progress.fallingBehindCount ?? "Unavailable",
    report.progress.fallingBehindCriteria,
  );
  addRow(
    "Unassigned Learners (No Pod)",
    report.progress.unassignedLearnersCount ??
      (report.progress.isUnassignedLearnersSuppressed
        ? "Suppressed for Privacy"
        : "Unavailable"),
  );

  // 5. Progress Distribution
  addHeader("PROGRESS DISTRIBUTION BUCKETS");
  addRow(
    "Completion Range",
    "Learner Count",
    "Percentage of Active Population",
  );
  if (report.progress.progressDistribution) {
    for (const bucket of report.progress.progressDistribution) {
      addRow(bucket.range, bucket.count, `${bucket.percentage.toFixed(1)}%`);
    }
  } else {
    addRow("Status", "Unavailable or Suppressed for Small-Group Privacy", "");
  }

  // 6. Milestone Health Summary
  addHeader("MILESTONE & MISSION HEALTH");
  addRow(
    "Code",
    "Published Title",
    "Kind",
    "Sequence Scope",
    "Day Number",
    "Due Day Number",
    "Eligible Learners",
    "Submitted",
    "Accepted",
    "Completion Rate",
    "Drop-Off Rate",
  );
  for (const m of report.milestones.milestones) {
    addRow(
      m.code,
      m.title,
      m.kind,
      m.sequenceScope,
      m.dayNumber,
      m.dueDayNumber,
      m.eligibleLearnersCount,
      m.submittedCount ?? "N/A",
      m.acceptedCount ?? "N/A",
      m.completionRate !== null ? `${m.completionRate.toFixed(1)}%` : "N/A",
      m.dropOffRate !== null ? `${m.dropOffRate.toFixed(1)}%` : "N/A",
    );
  }

  // 7. Review Queues
  addHeader("REVIEW QUEUES & LATENCY");
  addRow("Queue Name", "Pending Reviews", "Status", "Notes");
  addRow(
    "Learning Submissions Queue",
    report.reviewQueues.learningQueue.pendingCount ?? "Unavailable",
    report.reviewQueues.learningQueue.status,
    "Awaiting staff rubric review",
  );
  addRow(
    "Contribution Claims Queue",
    report.reviewQueues.contributionQueue.pendingCount ?? "Unavailable",
    report.reviewQueues.contributionQueue.status,
    report.reviewQueues.contributionQueue.isBreakdownSuppressed
      ? "Detailed breakdown suppressed for privacy"
      : "Awaiting evidence verification or signoff",
  );

  if (report.reviewQueues.learningQueue.aging) {
    const age = report.reviewQueues.learningQueue.aging;
    addBlank();
    addRow("Queue Aging: Learning Submissions");
    addRow(
      "< 24h",
      "24h - 48h",
      "48h - 72h",
      "> 72h",
      "Oldest Pending (Hours)",
    );
    addRow(
      age.under24h,
      age.between24hAnd48h,
      age.between48hAnd72h,
      age.over72h,
      age.oldestPendingHours.toFixed(1),
    );
  }

  if (report.reviewQueues.contributionQueue.aging) {
    const age = report.reviewQueues.contributionQueue.aging;
    addBlank();
    addRow("Queue Aging: Contribution Claims");
    addRow(
      "< 24h",
      "24h - 48h",
      "48h - 72h",
      "> 72h",
      "Oldest Pending (Hours)",
    );
    addRow(
      age.under24h,
      age.between24hAnd48h,
      age.between48hAnd72h,
      age.over72h,
      age.oldestPendingHours.toFixed(1),
    );
  }

  // 8. Mentor Capacity & Workload
  addHeader("MENTOR LOAD & CAPACITY");
  addRow("Metric", "Value", "Notes");
  addRow(
    "Active Assigned Mentors",
    report.mentorLoad.activeMentorsCount ?? "Unavailable",
  );
  addRow(
    "Total Active Pods",
    report.mentorLoad.totalPodsCount ?? "Unavailable",
  );
  addRow(
    "Average Learners Per Mentor",
    report.mentorLoad.averageLearnersPerMentor !== null
      ? report.mentorLoad.averageLearnersPerMentor.toFixed(1)
      : report.mentorLoad.isPrivacySuppressed
        ? "Suppressed (Small Group / Differencing)"
        : "Unavailable",
  );
  addRow(
    "Min Learners Per Mentor",
    report.mentorLoad.minLearnersPerMentor !== null
      ? report.mentorLoad.minLearnersPerMentor
      : report.mentorLoad.isPrivacySuppressed
        ? "Suppressed"
        : "Unavailable",
  );
  addRow(
    "Max Learners Per Mentor",
    report.mentorLoad.maxLearnersPerMentor !== null
      ? report.mentorLoad.maxLearnersPerMentor
      : report.mentorLoad.isPrivacySuppressed
        ? "Suppressed"
        : "Unavailable",
  );

  if (report.mentorLoad.workloadDistribution) {
    addBlank();
    addRow("Mentor Workload Distribution");
    addRow("Mentor Name", "Assigned Pods", "Active Learners");
    for (const item of report.mentorLoad.workloadDistribution) {
      addRow(item.mentorName, item.assignedPodsCount, item.activeLearnersCount);
    }
  }

  // 9. Blocker Health
  addHeader("BLOCKER HEALTH & FRICTION");
  addRow("Metric", "Value", "Notes");
  addRow(
    "Total Blockers Logged",
    report.blockers.totalBlockers ?? "Unavailable",
  );
  addRow(
    "Active Unresolved Blockers",
    report.blockers.activeBlockersCount ?? "Unavailable",
  );
  addRow(
    "Average Resolution Time (Hours)",
    report.blockers.averageResolutionTimeHours !== null
      ? report.blockers.averageResolutionTimeHours.toFixed(1)
      : "N/A",
  );
  addRow(
    "Overdue Blockers (> 48h)",
    report.blockers.overdueBlockersCount ??
      (report.blockers.isBreakdownSuppressed ? "Suppressed" : "Unavailable"),
  );

  if (report.blockers.statusBreakdown) {
    addBlank();
    addRow("Blocker Status Breakdown");
    addRow("Open", "In Progress", "Escalated", "Resolved", "Closed");
    addRow(
      report.blockers.statusBreakdown.open,
      report.blockers.statusBreakdown.inProgress,
      report.blockers.statusBreakdown.escalated,
      report.blockers.statusBreakdown.resolved,
      report.blockers.statusBreakdown.closed,
    );
  }

  if (report.blockers.agingUnresolved) {
    const age = report.blockers.agingUnresolved;
    addBlank();
    addRow("Aging of Unresolved Blockers");
    addRow(
      "< 24h",
      "24h - 48h",
      "48h - 72h",
      "> 72h",
      "Oldest Pending (Hours)",
    );
    addRow(
      age.under24h,
      age.between24hAnd48h,
      age.between48hAnd72h,
      age.over72h,
      age.oldestPendingHours.toFixed(1),
    );
  }

  // 10. Metric Catalog Reference
  addHeader("F29 AUTHORITATIVE METRIC CATALOG REFERENCE");
  addRow(
    "Metric ID",
    "Category",
    "Label",
    "Calculation Type",
    "Formula",
    "Source Tables",
    "Privacy Considerations",
    "Policy Assumptions / Unavailability Rationale",
  );
  for (const m of F29_METRIC_CATALOG) {
    addRow(
      m.id,
      m.category,
      m.label,
      m.calculationType,
      m.formula,
      m.sourceTables.join("; "),
      m.privacyConsiderations,
      m.unavailabilityReason || m.policyAssumptions || "None",
    );
  }

  return lines.join("\n");
}

/**
 * Builds a structured JSON export of the Programme Health Report.
 */
export function formatProgrammeHealthAsJSON(
  report: ProgrammeHealthReport,
): string {
  const exportPayload = {
    exportedAt: new Date().toISOString(),
    report,
    metricCatalog: F29_METRIC_CATALOG,
  };

  return JSON.stringify(exportPayload, null, 2);
}
