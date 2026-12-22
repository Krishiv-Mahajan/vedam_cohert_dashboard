import React from "react";
import { Clock, ShieldAlert, CheckCircle2 } from "lucide-react";
import type {
  ReviewQueueMetrics,
  QueueAgingBreakdown,
} from "../types/reporting";
import { cn } from "@/lib/utils";

interface QueueAgingVisualizationProps {
  queues: ReviewQueueMetrics;
  className?: string;
}

interface AgingBarProps {
  title: string;
  subtitle: string;
  totalPending: number | null;
  aging: QueueAgingBreakdown | null;
  status: string;
  isSuppressed?: boolean;
}

function AgingQueueCard({
  title,
  subtitle,
  totalPending,
  aging,
  status,
  isSuppressed,
}: AgingBarProps) {
  if (status === "unavailable" || status === "error") {
    return (
      <div className="flex flex-col justify-between rounded-2xl border border-border/80 bg-card p-5 shadow-card">
        <div>
          <h4 className="text-sm font-bold text-foreground">{title}</h4>
          <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>
        </div>
        <div className="my-6 flex flex-col items-center justify-center text-center">
          <Clock
            className="size-8 text-muted-foreground/40"
            aria-hidden="true"
          />
          <p className="mt-2 text-xs font-semibold text-muted-foreground">
            Queue data currently {status}
          </p>
        </div>
      </div>
    );
  }

  if (isSuppressed) {
    return (
      <div className="flex flex-col justify-between rounded-2xl border border-purple-200/80 bg-purple-50/40 p-5 shadow-card dark:border-purple-900/50 dark:bg-purple-950/20">
        <div>
          <h4 className="text-sm font-bold text-foreground">{title}</h4>
          <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>
        </div>
        <div className="my-6 flex flex-col items-center justify-center text-center">
          <ShieldAlert
            className="size-8 text-purple-600 dark:text-purple-400"
            aria-hidden="true"
          />
          <p className="mt-2 text-xs font-semibold text-purple-900 dark:text-purple-300">
            Aging breakdown suppressed
          </p>
          <p className="mt-1 max-w-xs text-[11px] text-purple-700 dark:text-purple-400">
            Total claims count is reported ({totalPending ?? 0}), but granular
            timestamps are withheld to preserve small-group privacy.
          </p>
        </div>
      </div>
    );
  }

  const count = totalPending ?? 0;
  if (count === 0 || !aging) {
    return (
      <div className="flex flex-col justify-between rounded-2xl border border-border/80 bg-card p-5 shadow-card">
        <div>
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-bold text-foreground">{title}</h4>
            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-900/40">
              Clear (0 Pending)
            </span>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>
        </div>

        <div className="my-6 flex flex-col items-center justify-center text-center">
          <div className="flex size-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
            <CheckCircle2 className="size-5" aria-hidden="true" />
          </div>
          <p className="mt-2 text-xs font-semibold text-foreground">
            No items pending review
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            Queue latency is 0 hours. All submissions have been evaluated.
          </p>
        </div>
      </div>
    );
  }

  // Calculate percentages safely without NaN
  const u24Pct = count > 0 ? (aging.under24h / count) * 100 : 0;
  const b48Pct = count > 0 ? (aging.between24hAnd48h / count) * 100 : 0;
  const b72Pct = count > 0 ? (aging.between48hAnd72h / count) * 100 : 0;
  const o72Pct = count > 0 ? (aging.over72h / count) * 100 : 0;

  return (
    <div className="flex flex-col justify-between rounded-2xl border border-border/80 bg-card p-5 shadow-card">
      <div>
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-sm font-bold text-foreground">{title}</h4>
          <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-bold text-primary">
            {count} Total Pending
          </span>
        </div>
        <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>
      </div>

      {/* Multi-segment Progress Meter */}
      <div className="mt-5 space-y-2">
        <div
          className="flex h-3 w-full overflow-hidden rounded-full bg-muted shadow-inner"
          role="progressbar"
          aria-valuenow={count}
          aria-valuemin={0}
          aria-valuemax={count}
          aria-label={`Aging breakdown for ${title}`}
        >
          {u24Pct > 0 && (
            <div
              style={{ width: `${u24Pct}%` }}
              className="bg-emerald-500 transition-all duration-300"
              title={`< 24h: ${aging.under24h} (${u24Pct.toFixed(0)}%)`}
            />
          )}
          {b48Pct > 0 && (
            <div
              style={{ width: `${b48Pct}%` }}
              className="bg-amber-400 transition-all duration-300"
              title={`24h-48h: ${aging.between24hAnd48h} (${b48Pct.toFixed(0)}%)`}
            />
          )}
          {b72Pct > 0 && (
            <div
              style={{ width: `${b72Pct}%` }}
              className="bg-orange-500 transition-all duration-300"
              title={`48h-72h: ${aging.between48hAnd72h} (${b72Pct.toFixed(0)}%)`}
            />
          )}
          {o72Pct > 0 && (
            <div
              style={{ width: `${o72Pct}%` }}
              className="bg-rose-500 transition-all duration-300"
              title={`> 72h: ${aging.over72h} (${o72Pct.toFixed(0)}%)`}
            />
          )}
        </div>

        {/* Legend / Bucket Grid */}
        <div className="grid grid-cols-4 gap-2 pt-2 text-center text-xs">
          <div className="rounded-lg border border-border/50 bg-muted/30 p-2">
            <span
              className="mr-1 inline-block size-2 rounded-full bg-emerald-500"
              aria-hidden="true"
            />
            <span className="text-[11px] font-medium text-muted-foreground">
              &lt; 24h
            </span>
            <p className="mt-0.5 text-sm font-bold text-foreground">
              {aging.under24h}
            </p>
            <span className="text-[10px] text-muted-foreground">
              {u24Pct.toFixed(0)}%
            </span>
          </div>

          <div className="rounded-lg border border-border/50 bg-muted/30 p-2">
            <span
              className="mr-1 inline-block size-2 rounded-full bg-amber-400"
              aria-hidden="true"
            />
            <span className="text-[11px] font-medium text-muted-foreground">
              24-48h
            </span>
            <p className="mt-0.5 text-sm font-bold text-foreground">
              {aging.between24hAnd48h}
            </p>
            <span className="text-[10px] text-muted-foreground">
              {b48Pct.toFixed(0)}%
            </span>
          </div>

          <div className="rounded-lg border border-border/50 bg-muted/30 p-2">
            <span
              className="mr-1 inline-block size-2 rounded-full bg-orange-500"
              aria-hidden="true"
            />
            <span className="text-[11px] font-medium text-muted-foreground">
              48-72h
            </span>
            <p className="mt-0.5 text-sm font-bold text-foreground">
              {aging.between48hAnd72h}
            </p>
            <span className="text-[10px] text-muted-foreground">
              {b72Pct.toFixed(0)}%
            </span>
          </div>

          <div className="rounded-lg border border-border/50 bg-muted/30 p-2">
            <span
              className="mr-1 inline-block size-2 rounded-full bg-rose-500"
              aria-hidden="true"
            />
            <span className="text-[11px] font-medium text-muted-foreground">
              &gt; 72h
            </span>
            <p className="mt-0.5 text-sm font-bold text-rose-600 dark:text-rose-400">
              {aging.over72h}
            </p>
            <span className="text-[10px] text-muted-foreground">
              {o72Pct.toFixed(0)}%
            </span>
          </div>
        </div>
      </div>

      {/* Latency Footer */}
      <div className="mt-4 flex items-center justify-between border-t border-border/50 pt-2.5 text-xs text-muted-foreground">
        <span>Oldest pending turnaround:</span>
        <strong
          className={cn(
            "font-semibold",
            aging.oldestPendingHours > 72
              ? "text-rose-600 dark:text-rose-400"
              : "text-foreground",
          )}
        >
          {aging.oldestPendingHours.toFixed(1)} hours
        </strong>
      </div>
    </div>
  );
}

export function QueueAgingVisualization({
  queues,
  className,
}: QueueAgingVisualizationProps) {
  return (
    <div
      className={cn("grid grid-cols-1 gap-4 lg:grid-cols-2", className)}
      role="region"
      aria-label="Queue Aging Visualizations"
    >
      <AgingQueueCard
        title="Learning Submissions Queue"
        subtitle="Missions submitted by active learners awaiting mentor review"
        totalPending={queues.learningQueue.pendingCount}
        aging={queues.learningQueue.aging}
        status={queues.learningQueue.status}
      />

      <AgingQueueCard
        title="Contribution Claims Queue"
        subtitle="GitHub PR recognition claims undergoing evidence verification"
        totalPending={queues.contributionQueue.pendingCount}
        aging={queues.contributionQueue.aging}
        status={queues.contributionQueue.status}
        isSuppressed={queues.contributionQueue.isBreakdownSuppressed}
      />
    </div>
  );
}
