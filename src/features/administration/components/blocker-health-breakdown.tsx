import React from "react";
import { Shield, ShieldAlert, CheckCircle2, Clock } from "lucide-react";
import type { BlockerHealthMetrics } from "../types/reporting";
import { cn } from "@/lib/utils";

interface BlockerHealthBreakdownProps {
  blockers: BlockerHealthMetrics;
  className?: string;
}

export function BlockerHealthBreakdown({
  blockers,
  className,
}: BlockerHealthBreakdownProps) {
  if (blockers.status === "unavailable" || blockers.status === "error") {
    return (
      <div
        className={cn(
          "rounded-2xl border border-border/80 bg-card p-5 shadow-card",
          className,
        )}
      >
        <h4 className="text-sm font-bold text-foreground">
          Blocker Health & Friction
        </h4>
        <div className="my-6 flex flex-col items-center justify-center text-center">
          <Clock
            className="size-8 text-muted-foreground/40"
            aria-hidden="true"
          />
          <p className="mt-2 text-xs font-semibold text-muted-foreground">
            Blocker data stream currently {blockers.status}
          </p>
        </div>
      </div>
    );
  }

  if (blockers.isBreakdownSuppressed) {
    return (
      <div
        className={cn(
          "rounded-2xl border border-purple-200/80 bg-purple-50/40 p-5 shadow-card dark:border-purple-900/50 dark:bg-purple-950/20",
          className,
        )}
      >
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-bold text-foreground">
            Blocker Health & Friction
          </h4>
          <span className="rounded-full bg-purple-100 px-2 py-0.5 text-[10px] font-bold text-purple-800 dark:bg-purple-950/60 dark:text-purple-300">
            Privacy Suppressed
          </span>
        </div>
        <div className="my-6 flex flex-col items-center justify-center text-center">
          <ShieldAlert
            className="size-8 text-purple-600 dark:text-purple-400"
            aria-hidden="true"
          />
          <p className="mt-2 text-xs font-semibold text-purple-900 dark:text-purple-300">
            Status and aging breakdowns suppressed
          </p>
          <p className="mt-1 max-w-sm text-[11px] text-purple-700 dark:text-purple-400">
            Active blocker count ({blockers.activeBlockersCount ?? 0}) is
            reported, but granular statuses and timestamps are suppressed to
            protect small-group student privacy. Confidential pastoral
            narratives are strictly excluded by system design.
          </p>
        </div>
      </div>
    );
  }

  const activeCount = blockers.activeBlockersCount ?? 0;
  const breakdown = blockers.statusBreakdown;
  const aging = blockers.agingUnresolved;

  return (
    <div
      className={cn(
        "rounded-2xl border border-border/80 bg-card p-5 shadow-card",
        className,
      )}
      role="region"
      aria-label="Blocker Health and Resolution"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-3">
        <div>
          <div className="flex items-center gap-2">
            <Shield className="size-4 text-primary" aria-hidden="true" />
            <h4 className="text-sm font-bold text-foreground">
              Blocker Health & Friction
            </h4>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Operational friction logged across pods. Confidential support
            narratives strictly excluded.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {activeCount === 0 ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-900/40">
              <CheckCircle2 className="size-3.5" aria-hidden="true" />0 Active
              Blockers
            </span>
          ) : (
            <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-800 ring-1 ring-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-900/40">
              {activeCount} Unresolved
            </span>
          )}
        </div>
      </div>

      {/* Grid: Status Breakdown + Aging */}
      <div className="mt-4 grid grid-cols-1 gap-6 md:grid-cols-2">
        {/* Left: Status Counts */}
        <div className="space-y-3">
          <span className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
            Status Breakdown
          </span>

          {breakdown ? (
            <div className="grid grid-cols-5 gap-1.5 text-center text-xs">
              <div className="rounded-lg border border-border/60 bg-muted/30 p-2">
                <span className="text-[10px] font-medium text-muted-foreground">
                  Open
                </span>
                <p className="mt-1 text-sm font-bold text-foreground">
                  {breakdown.open}
                </p>
              </div>

              <div className="rounded-lg border border-border/60 bg-muted/30 p-2">
                <span className="text-[10px] font-medium text-muted-foreground">
                  In Prog
                </span>
                <p className="mt-1 text-sm font-bold text-foreground">
                  {breakdown.inProgress}
                </p>
              </div>

              <div className="rounded-lg border border-rose-200/60 bg-rose-50/40 p-2 dark:border-rose-900/40 dark:bg-rose-950/20">
                <span className="text-[10px] font-medium text-rose-700 dark:text-rose-400">
                  Escalated
                </span>
                <p className="mt-1 text-sm font-bold text-rose-700 dark:text-rose-300">
                  {breakdown.escalated}
                </p>
              </div>

              <div className="rounded-lg border border-emerald-200/60 bg-emerald-50/40 p-2 dark:border-emerald-900/40 dark:bg-emerald-950/20">
                <span className="text-[10px] font-medium text-emerald-700 dark:text-emerald-400">
                  Resolved
                </span>
                <p className="mt-1 text-sm font-bold text-emerald-700 dark:text-emerald-300">
                  {breakdown.resolved}
                </p>
              </div>

              <div className="rounded-lg border border-border/60 bg-muted/30 p-2">
                <span className="text-[10px] font-medium text-muted-foreground">
                  Closed
                </span>
                <p className="mt-1 text-sm font-bold text-foreground">
                  {breakdown.closed}
                </p>
              </div>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              Status breakdown unavailable
            </p>
          )}

          <div className="rounded-xl border border-border/50 bg-muted/20 p-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">
                Average resolution time:
              </span>
              <strong className="font-semibold text-foreground">
                {blockers.averageResolutionTimeHours !== null
                  ? `${blockers.averageResolutionTimeHours.toFixed(1)} hours`
                  : "N/A (No resolved blockers)"}
              </strong>
            </div>
            {blockers.overdueBlockersCount !== null &&
              blockers.overdueBlockersCount > 0 && (
                <div className="mt-1 flex items-center justify-between text-rose-600 dark:text-rose-400">
                  <span>Overdue (&gt; 48 hours unresolved):</span>
                  <strong className="font-bold">
                    {blockers.overdueBlockersCount} blockers
                  </strong>
                </div>
              )}
          </div>
        </div>

        {/* Right: Aging of Unresolved */}
        <div className="space-y-3">
          <span className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
            Aging of Unresolved Blockers
          </span>

          {aging && activeCount > 0 ? (
            <div className="space-y-2">
              <div
                className="flex h-3 w-full overflow-hidden rounded-full bg-muted shadow-inner"
                role="progressbar"
                aria-valuenow={activeCount}
                aria-valuemin={0}
                aria-valuemax={activeCount}
                aria-label="Aging of unresolved blockers"
              >
                {aging.under24h > 0 && (
                  <div
                    style={{
                      width: `${(aging.under24h / activeCount) * 100}%`,
                    }}
                    className="bg-emerald-500"
                    title={`< 24h: ${aging.under24h}`}
                  />
                )}
                {aging.between24hAnd48h > 0 && (
                  <div
                    style={{
                      width: `${(aging.between24hAnd48h / activeCount) * 100}%`,
                    }}
                    className="bg-amber-400"
                    title={`24-48h: ${aging.between24hAnd48h}`}
                  />
                )}
                {aging.between48hAnd72h > 0 && (
                  <div
                    style={{
                      width: `${(aging.between48hAnd72h / activeCount) * 100}%`,
                    }}
                    className="bg-orange-500"
                    title={`48-72h: ${aging.between48hAnd72h}`}
                  />
                )}
                {aging.over72h > 0 && (
                  <div
                    style={{ width: `${(aging.over72h / activeCount) * 100}%` }}
                    className="bg-rose-500"
                    title={`> 72h: ${aging.over72h}`}
                  />
                )}
              </div>

              <div className="grid grid-cols-4 gap-2 text-center text-xs">
                <div className="rounded-lg border border-border/50 bg-muted/20 p-2">
                  <span className="text-[10px] text-muted-foreground">
                    &lt; 24h
                  </span>
                  <p className="font-bold text-foreground">{aging.under24h}</p>
                </div>
                <div className="rounded-lg border border-border/50 bg-muted/20 p-2">
                  <span className="text-[10px] text-muted-foreground">
                    24-48h
                  </span>
                  <p className="font-bold text-foreground">
                    {aging.between24hAnd48h}
                  </p>
                </div>
                <div className="rounded-lg border border-border/50 bg-muted/20 p-2">
                  <span className="text-[10px] text-muted-foreground">
                    48-72h
                  </span>
                  <p className="font-bold text-foreground">
                    {aging.between48hAnd72h}
                  </p>
                </div>
                <div className="rounded-lg border border-border/50 bg-muted/20 p-2">
                  <span className="text-[10px] text-muted-foreground">
                    &gt; 72h
                  </span>
                  <p className="font-bold text-rose-600 dark:text-rose-400">
                    {aging.over72h}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Oldest pending blocker:</span>
                <strong className="font-semibold text-foreground">
                  {aging.oldestPendingHours.toFixed(1)} hours
                </strong>
              </div>
            </div>
          ) : (
            <div className="flex h-24 flex-col items-center justify-center rounded-xl border border-dashed border-border/60 bg-muted/20 text-center">
              <CheckCircle2
                className="size-5 text-emerald-600 dark:text-emerald-400"
                aria-hidden="true"
              />
              <p className="mt-1 text-xs font-semibold text-foreground">
                No active blockers pending
              </p>
              <p className="text-[10px] text-muted-foreground">
                All logged blockers have been resolved.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
