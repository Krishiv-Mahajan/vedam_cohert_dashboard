import React from "react";
import { Clock, AlertTriangle, ShieldCheck, Database } from "lucide-react";
import type { ReportingMetadata, SourceDomain } from "../types/reporting";
import { cn } from "@/lib/utils";

interface StaleDataBannerProps {
  metadata: ReportingMetadata;
  className?: string;
}

const DOMAIN_LABELS: Record<SourceDomain, string> = {
  cohort: "Cohort Lifecycle",
  learning: "Missions & Submissions",
  contributions: "Contribution Claims",
  mentorship: "Mentor & Pods",
  blockers: "Student Blockers",
  calendar: "Programme Calendar",
};

export function StaleDataBanner({ metadata, className }: StaleDataBannerProps) {
  const hasErrors = (
    Object.entries(metadata.sourceAvailability) as [
      SourceDomain,
      ReportingMetadata["sourceAvailability"][SourceDomain],
    ][]
  ).some(
    ([domain, status]) =>
      status === "error" ||
      (status === "unavailable" &&
        !(domain === "calendar" && metadata.calendarStatus === "no_calendar")),
  );

  return (
    <div
      className={cn(
        "rounded-2xl border p-4 transition-all duration-150 sm:p-5",
        hasErrors
          ? "border-amber-200 bg-amber-50/60 text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/20 dark:text-amber-200"
          : "border-border/80 bg-card text-foreground shadow-card",
        className,
      )}
      role="region"
      aria-label="Data Freshness and Source Provenance"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {/* Left: Freshness Timestamps & Calendar Status */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
          <div className="flex items-center gap-1.5">
            <Clock className="size-3.5 text-primary" aria-hidden="true" />
            <span>
              Generated:{" "}
              <strong className="font-semibold text-foreground">
                {new Date(metadata.generatedAt).toLocaleString("en-IN", {
                  timeZone: "Asia/Kolkata",
                  day: "2-digit",
                  month: "short",
                  year: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </strong>
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <Database
              className="size-3.5 text-muted-foreground"
              aria-hidden="true"
            />
            <span>
              Latest record update:{" "}
              <strong className="font-semibold text-foreground">
                {new Date(metadata.dataFreshnessTimestamp).toLocaleTimeString(
                  "en-IN",
                  {
                    timeZone: "Asia/Kolkata",
                    hour: "2-digit",
                    minute: "2-digit",
                  },
                )}
              </strong>
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <span
              className={cn(
                "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold",
                metadata.calendarStatus === "active"
                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                  : "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
              )}
            >
              {metadata.calendarStatus === "no_calendar"
                ? "Calendar not configured"
                : metadata.calendarStatus === "unstarted"
                  ? "Cohort not started"
                  : `Day ${metadata.programmeDay ?? "—"} (Active)`}
            </span>
          </div>

          {metadata.isSmallGroupSuppressed && (
            <span className="inline-flex items-center gap-1 rounded-full bg-purple-100 px-2.5 py-0.5 text-xs font-semibold text-purple-800 dark:bg-purple-950/60 dark:text-purple-300">
              <ShieldCheck className="size-3" aria-hidden="true" />
              Small-Group Privacy Active
            </span>
          )}

          {metadata.isDifferencingProtected && (
            <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-semibold text-blue-800 dark:bg-blue-950/60 dark:text-blue-300">
              <ShieldCheck className="size-3" aria-hidden="true" />
              Differencing Protected
            </span>
          )}
        </div>

        {/* Right: Sources pill list */}
        <div className="flex flex-wrap items-center gap-1.5">
          {(Object.keys(DOMAIN_LABELS) as SourceDomain[]).map((domain) => {
            const status = metadata.sourceAvailability[domain];
            const isOk = status === "available";
            const isEmpty =
              status === "empty" ||
              (domain === "calendar" &&
                status === "unavailable" &&
                metadata.calendarStatus === "no_calendar");
            return (
              <span
                key={domain}
                title={`${DOMAIN_LABELS[domain]}: ${status}`}
                className={cn(
                  "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium tracking-tight",
                  isOk &&
                    "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/60 dark:bg-emerald-950/40 dark:text-emerald-400 dark:ring-emerald-900/40",
                  isEmpty &&
                    "bg-zinc-100 text-muted-foreground ring-1 ring-zinc-200 dark:bg-zinc-800/80 dark:text-zinc-400 dark:ring-zinc-700",
                  !isOk &&
                    !isEmpty &&
                    "bg-rose-50 text-rose-700 ring-1 ring-rose-200 dark:bg-rose-950/40 dark:text-rose-400 dark:ring-rose-900/40",
                )}
              >
                <span
                  className={cn(
                    "size-1.5 rounded-full",
                    isOk && "bg-emerald-500",
                    isEmpty && "bg-zinc-400",
                    !isOk && !isEmpty && "bg-rose-500",
                  )}
                  aria-hidden="true"
                />
                {domain}
              </span>
            );
          })}
        </div>
      </div>

      {hasErrors && (
        <div className="mt-3 flex items-start gap-2 border-t border-amber-200/80 pt-3 text-xs text-amber-800 dark:border-amber-900/40 dark:text-amber-300">
          <AlertTriangle
            className="size-4 shrink-0 text-amber-600 dark:text-amber-400"
            aria-hidden="true"
          />
          <p>
            Notice: Some underlying reporting data streams are currently in an
            error or unavailable state. Metrics from impacted sources are
            reported as unknown or null to avoid misleading operational
            decisions.
          </p>
        </div>
      )}
    </div>
  );
}
