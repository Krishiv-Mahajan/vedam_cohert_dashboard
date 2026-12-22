import React from "react";
import { UserCheck, ShieldCheck } from "lucide-react";
import type { MentorLoadMetrics } from "../types/reporting";
import { cn } from "@/lib/utils";

interface MentorWorkloadBreakdownProps {
  mentorLoad: MentorLoadMetrics;
  className?: string;
}

export function MentorWorkloadBreakdown({
  mentorLoad,
  className,
}: MentorWorkloadBreakdownProps) {
  const isSuppressed = mentorLoad.isPrivacySuppressed;

  return (
    <div
      className={cn(
        "rounded-2xl border border-border/80 bg-card p-5 shadow-card",
        className,
      )}
      role="region"
      aria-label="Mentorship Capacity and Workload Breakdown"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-3">
        <div>
          <div className="flex items-center gap-2">
            <UserCheck className="size-4 text-primary" aria-hidden="true" />
            <h4 className="text-sm font-bold text-foreground">
              Mentorship Capacity & Load Distribution
            </h4>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Staff mentor allocations across active pods and learners.
          </p>
        </div>

        {isSuppressed && (
          <span className="inline-flex items-center gap-1 rounded-full bg-purple-100 px-2.5 py-0.5 text-xs font-semibold text-purple-800 dark:bg-purple-950/60 dark:text-purple-300">
            <ShieldCheck className="size-3" aria-hidden="true" />
            Small-Group Privacy Protection Active
          </span>
        )}
      </div>

      {/* Summary KPI Mini-Cards */}
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-border/60 bg-muted/30 p-3">
          <span className="text-[11px] font-medium text-muted-foreground">
            Active Mentors
          </span>
          <p className="mt-0.5 text-xl font-extrabold text-foreground">
            {mentorLoad.activeMentorsCount ?? "Unavailable"}
          </p>
        </div>

        <div className="rounded-xl border border-border/60 bg-muted/30 p-3">
          <span className="text-[11px] font-medium text-muted-foreground">
            Active Pods
          </span>
          <p className="mt-0.5 text-xl font-extrabold text-foreground">
            {mentorLoad.totalPodsCount ?? "Unavailable"}
          </p>
        </div>

        <div className="rounded-xl border border-border/60 bg-muted/30 p-3">
          <span className="text-[11px] font-medium text-muted-foreground">
            Avg Learners / Mentor
          </span>
          <p className="mt-0.5 text-xl font-extrabold text-foreground">
            {mentorLoad.averageLearnersPerMentor !== null
              ? mentorLoad.averageLearnersPerMentor.toFixed(1)
              : isSuppressed
                ? "Suppressed"
                : "Unavailable"}
          </p>
        </div>

        <div className="rounded-xl border border-border/60 bg-muted/30 p-3">
          <span className="text-[11px] font-medium text-muted-foreground">
            Unassigned to Pods
          </span>
          <p
            className={cn(
              "mt-0.5 text-xl font-extrabold",
              (mentorLoad.unassignedLearnersCount ?? 0) > 0
                ? "text-amber-600 dark:text-amber-400"
                : "text-foreground",
            )}
          >
            {mentorLoad.unassignedLearnersCount !== null
              ? mentorLoad.unassignedLearnersCount
              : isSuppressed
                ? "Suppressed"
                : "Unavailable"}
          </p>
        </div>
      </div>

      {/* Workload Table or Privacy Suppression Notice */}
      <div className="mt-5">
        {isSuppressed ? (
          <div className="rounded-xl border border-purple-200/80 bg-purple-50/50 p-4 text-xs text-purple-900 dark:border-purple-900/40 dark:bg-purple-950/20 dark:text-purple-300">
            <div className="flex items-start gap-2.5">
              <ShieldCheck
                className="size-4 shrink-0 text-purple-700 dark:text-purple-400"
                aria-hidden="true"
              />
              <div>
                <strong className="font-semibold">
                  Detailed mentor allocation list suppressed for privacy
                </strong>
                <p className="mt-1 leading-relaxed text-purple-800/90 dark:text-purple-300/90">
                  Per the Feature Book privacy framework, when a cohort or track
                  population is under 5 active learners, or when differencing
                  protection is active across parallel tracks, individual mentor
                  allocations and workload breakdowns are co-suppressed. This
                  strictly prevents algebraic subtraction attacks from exposing
                  individual learner placement.
                </p>
              </div>
            </div>
          </div>
        ) : mentorLoad.workloadDistribution &&
          mentorLoad.workloadDistribution.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-border/80 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                  <th className="px-3 py-2">Mentor Name</th>
                  <th className="px-3 py-2 text-right">Assigned Pods</th>
                  <th className="px-3 py-2 text-right">Active Learners</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/40">
                {mentorLoad.workloadDistribution.map((item) => (
                  <tr
                    key={item.mentorId}
                    className="transition-colors hover:bg-muted/40"
                  >
                    <td className="px-3 py-2.5 font-semibold text-foreground">
                      {item.mentorName}
                    </td>
                    <td className="px-3 py-2.5 text-right font-medium text-foreground">
                      {item.assignedPodsCount}
                    </td>
                    <td className="px-3 py-2.5 text-right font-medium text-foreground">
                      {item.activeLearnersCount}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="flex h-20 items-center justify-center rounded-xl border border-dashed border-border/60 bg-muted/20 text-xs text-muted-foreground">
            No mentor allocations recorded for this scope.
          </div>
        )}
      </div>
    </div>
  );
}
