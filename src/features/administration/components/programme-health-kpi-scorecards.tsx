import React from "react";
import {
  Users,
  CheckCircle,
  Clock,
  AlertCircle,
  HelpCircle,
  UserCheck,
  Shield,
  FileCheck2,
} from "lucide-react";
import type { ProgrammeHealthReport } from "../types/reporting";
import { cn } from "@/lib/utils";

interface KpiScorecardProps {
  report: ProgrammeHealthReport;
  className?: string;
}

interface ScorecardItem {
  id: string;
  title: string;
  value: string;
  context?: string;
  explanation: string;
  icon: React.ElementType;
  statusBadge?: {
    label: string;
    variant: "neutral" | "success" | "warning" | "destructive" | "purple";
  };
}

export function ProgrammeHealthKpiScorecards({
  report,
  className,
}: KpiScorecardProps) {
  const { overview, progress, reviewQueues, mentorLoad, blockers } = report;

  const cards: ScorecardItem[] = [
    // 1. Cohort Enrolled & Active
    {
      id: "active-learners",
      title: "Active Learners",
      value:
        overview.activeLearners !== null
          ? String(overview.activeLearners)
          : "Unavailable",
      context:
        overview.totalLearners !== null
          ? `of ${overview.totalLearners} total enrolled (${overview.pausedLearners ?? 0} paused, ${overview.graduatedLearners ?? 0} graduated)`
          : undefined,
      explanation:
        "Count of learners currently in active participation status for this cohort.",
      icon: Users,
      statusBadge:
        overview.retentionRate !== null
          ? {
              label: `${overview.retentionRate.toFixed(1)}% Retention`,
              variant: overview.retentionRate >= 80 ? "success" : "warning",
            }
          : undefined,
    },

    // 2. Mission Completion Rate
    {
      id: "completion-rate",
      title: "Required Missions Completion",
      value:
        progress.overallCompletionRate !== null
          ? `${progress.overallCompletionRate.toFixed(1)}%`
          : "Unavailable",
      context:
        progress.acceptedSubmissionsCount !== null
          ? `${progress.acceptedSubmissionsCount} of ${progress.totalEligibleRequiredSubmissions} required accepted`
          : `Canonical denominator: ${progress.totalEligibleRequiredSubmissions} required`,
      explanation:
        "Ratio of accepted required submissions across active learners relative to eligible required missions for their tracks.",
      icon: CheckCircle,
      statusBadge:
        progress.overallCompletionRate !== null
          ? {
              label:
                progress.overallCompletionRate >= 75
                  ? "On Track"
                  : progress.overallCompletionRate >= 50
                    ? "In Progress"
                    : "Attention",
              variant:
                progress.overallCompletionRate >= 75
                  ? "success"
                  : progress.overallCompletionRate >= 50
                    ? "neutral"
                    : "warning",
            }
          : undefined,
    },

    // 3. Learners Falling Behind
    {
      id: "falling-behind",
      title: "Learners Falling Behind",
      value:
        progress.fallingBehindCount !== null
          ? String(progress.fallingBehindCount)
          : "Unavailable",
      context:
        report.metadata.calendarStatus === "active"
          ? `< 50% of missions due by Day ${report.metadata.programmeDay ?? "—"}`
          : "Cohort calendar has not yet started",
      explanation:
        "Active learners who have completed less than half of their eligible required milestones due by the current calendar day.",
      icon: AlertCircle,
      statusBadge:
        progress.fallingBehindCount !== null && progress.fallingBehindCount > 0
          ? {
              label: `${progress.fallingBehindCount} Need Followup`,
              variant:
                progress.fallingBehindCount > 5 ? "destructive" : "warning",
            }
          : {
              label: "Zero Falling Behind",
              variant: "success",
            },
    },

    // 4. Pending Learning Queue
    {
      id: "learning-queue",
      title: "Learning Review Queue",
      value:
        reviewQueues.learningQueue.pendingCount !== null
          ? String(reviewQueues.learningQueue.pendingCount)
          : "Unavailable",
      context:
        reviewQueues.learningQueue.aging &&
        reviewQueues.learningQueue.aging.over72h > 0
          ? `${reviewQueues.learningQueue.aging.over72h} waiting > 72h`
          : "Awaiting staff rubric review",
      explanation:
        "Submitted student mission solutions awaiting reviewer evaluation and rubric scoring.",
      icon: Clock,
      statusBadge: {
        label:
          reviewQueues.learningQueue.pendingCount === 0
            ? "Queue Clear"
            : `${reviewQueues.learningQueue.pendingCount} Pending`,
        variant:
          reviewQueues.learningQueue.pendingCount === 0
            ? "success"
            : (reviewQueues.learningQueue.aging?.over72h ?? 0) > 0
              ? "destructive"
              : "neutral",
      },
    },

    // 5. Pending Contribution Queue
    {
      id: "contribution-queue",
      title: "Contribution Claims Queue",
      value:
        reviewQueues.contributionQueue.pendingCount !== null
          ? String(reviewQueues.contributionQueue.pendingCount)
          : "Unavailable",
      context: reviewQueues.contributionQueue.isBreakdownSuppressed
        ? "Granular breakdown suppressed for privacy"
        : "Awaiting evidence verification or signoff",
      explanation:
        "GitHub open-source PR claims undergoing independent verification or tier evaluation.",
      icon: FileCheck2,
      statusBadge: {
        label:
          reviewQueues.contributionQueue.pendingCount === 0
            ? "Queue Clear"
            : `${reviewQueues.contributionQueue.pendingCount} Claims`,
        variant:
          reviewQueues.contributionQueue.pendingCount === 0
            ? "success"
            : "neutral",
      },
    },

    // 6. Active Student Blockers
    {
      id: "active-blockers",
      title: "Active Blockers",
      value:
        blockers.activeBlockersCount !== null
          ? String(blockers.activeBlockersCount)
          : "Unavailable",
      context:
        blockers.averageResolutionTimeHours !== null
          ? `Avg resolution: ${blockers.averageResolutionTimeHours.toFixed(1)}h`
          : "Excludes confidential pastoral narratives",
      explanation:
        "Unresolved blockers raised in pods (open, in progress, or escalated).",
      icon: Shield,
      statusBadge:
        blockers.activeBlockersCount !== null &&
        blockers.activeBlockersCount > 0
          ? {
              label: `${blockers.activeBlockersCount} Active`,
              variant:
                blockers.activeBlockersCount > 3 ? "destructive" : "warning",
            }
          : {
              label: "No Blockers",
              variant: "success",
            },
    },

    // 7. Mentor & Pod Capacity
    {
      id: "mentor-load",
      title: "Mentorship Capacity",
      value:
        mentorLoad.activeMentorsCount !== null
          ? `${mentorLoad.activeMentorsCount} Mentors`
          : "Unavailable",
      context: mentorLoad.isPrivacySuppressed
        ? "Workload distribution suppressed (small group)"
        : mentorLoad.averageLearnersPerMentor !== null
          ? `Avg ${mentorLoad.averageLearnersPerMentor.toFixed(1)} learners / mentor across ${mentorLoad.totalPodsCount ?? 0} pods`
          : `${mentorLoad.totalPodsCount ?? 0} active pods`,
      explanation:
        "Staff mentors with active grants and assigned pods within this cohort.",
      icon: UserCheck,
      statusBadge: mentorLoad.isPrivacySuppressed
        ? { label: "Privacy Suppressed", variant: "purple" }
        : undefined,
    },
  ];

  return (
    <div
      className={cn(
        "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4",
        className,
      )}
      role="region"
      aria-label="Programme Health Key Performance Indicators"
    >
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.id}
            className="flex flex-col justify-between rounded-2xl border border-border/80 bg-card p-5 shadow-card transition-all duration-150 hover:border-border hover:shadow-xs"
          >
            <div>
              {/* Top Row: Icon + Title + Status Badge */}
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="flex size-8 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <Icon className="size-4" aria-hidden="true" />
                  </div>
                  <h3 className="text-xs font-semibold tracking-tight text-muted-foreground">
                    {card.title}
                  </h3>
                </div>

                {card.statusBadge && (
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-[10px] font-bold tracking-tight whitespace-nowrap",
                      card.statusBadge.variant === "success" &&
                        "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/60 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-900/40",
                      card.statusBadge.variant === "warning" &&
                        "bg-amber-50 text-amber-700 ring-1 ring-amber-200/60 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-900/40",
                      card.statusBadge.variant === "destructive" &&
                        "bg-rose-50 text-rose-700 ring-1 ring-rose-200/60 dark:bg-rose-950/60 dark:text-rose-300 dark:ring-rose-900/40",
                      card.statusBadge.variant === "purple" &&
                        "bg-purple-50 text-purple-700 ring-1 ring-purple-200/60 dark:bg-purple-950/60 dark:text-purple-300 dark:ring-purple-900/40",
                      card.statusBadge.variant === "neutral" &&
                        "bg-zinc-100 text-zinc-700 ring-1 ring-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:ring-zinc-700",
                    )}
                  >
                    {card.statusBadge.label}
                  </span>
                )}
              </div>

              {/* Middle: Primary Value */}
              <div className="mt-3">
                <p className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
                  {card.value}
                </p>
                {card.context && (
                  <p className="mt-1 text-xs font-medium text-muted-foreground">
                    {card.context}
                  </p>
                )}
              </div>
            </div>

            {/* Bottom: Explanation tooltip / help note */}
            <div className="mt-4 flex items-center gap-1.5 border-t border-border/50 pt-2.5 text-[11px] text-muted-foreground/80">
              <HelpCircle
                className="size-3 shrink-0 text-muted-foreground/60"
                aria-hidden="true"
              />
              <span className="line-clamp-2">{card.explanation}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
