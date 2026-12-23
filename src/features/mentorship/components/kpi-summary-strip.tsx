import type { WorkPlacementsDeskData } from "../types/pods";

interface KpiSummaryStripProps {
  kpis: WorkPlacementsDeskData["kpis"];
}

export function KpiSummaryStrip({ kpis }: KpiSummaryStripProps) {
  const trackEntries = Object.entries(kpis.placedByTrack);

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {/* 1. Total Active Learners */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition-shadow hover:shadow-sm">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
            Active Learners
          </p>
          <span className="inline-flex h-2 w-2 rounded-full bg-emerald-500" />
        </div>
        <p className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
          {kpis.totalActiveLearners}
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Enrolled in current cohort
        </p>
      </div>

      {/* 2. Unplaced Learners */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition-shadow hover:shadow-sm">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
            Unplaced Learners
          </p>
          {kpis.unplacedLearners > 0 ? (
            <span className="inline-flex items-center rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">
              Days 1–28 / Pending
            </span>
          ) : (
            <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">
              All Placed
            </span>
          )}
        </div>
        <p className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
          {kpis.unplacedLearners}
        </p>
        <p className="mt-1 text-xs text-slate-500">
          {kpis.unplacedLearners > 0
            ? "Awaiting Day 35 primary track placement"
            : "100% placed into primary tracks"}
        </p>
      </div>

      {/* 3. Placed by Track Breakdown */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition-shadow hover:shadow-sm">
        <p className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
          Placed by Track
        </p>
        <div className="mt-2 space-y-1">
          {trackEntries.length === 0 ? (
            <p className="text-xs text-slate-400">No tracks configured</p>
          ) : (
            trackEntries.map(([cohortTrackId, item]) => (
              <div
                key={cohortTrackId}
                className="flex items-center justify-between text-xs"
              >
                <span className="truncate font-medium text-slate-700">
                  {item.trackName}
                </span>
                <span className="ml-2 font-semibold text-slate-900">
                  {item.count}
                </span>
              </div>
            ))
          )}
        </div>
      </div>

      {/* 4. Active Pods */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition-shadow hover:shadow-sm">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
            Active Pods
          </p>
          <span className="inline-flex items-center rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700">
            F08 / W02
          </span>
        </div>
        <p className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
          {kpis.activePodsCount}
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Formed mixed-year student pods
        </p>
      </div>
    </div>
  );
}
