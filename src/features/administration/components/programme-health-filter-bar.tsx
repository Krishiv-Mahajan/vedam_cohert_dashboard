"use client";

import React, { useTransition } from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { Filter, Layers, Compass, Calendar, Loader2 } from "lucide-react";
import type {
  ReportingCohortOption,
  ReportingTrackOption,
} from "../queries/get-reporting-filter-options";
import { cn } from "@/lib/utils";

interface ProgrammeHealthFilterBarProps {
  cohorts: ReportingCohortOption[];
  tracks: ReportingTrackOption[];
  selectedCohortId: string;
  selectedTrackId?: string | null;
  selectedWindowDays?: number;
  isTrackLead: boolean;
  canChangeCohort: boolean;
  canChangeTrack: boolean;
  className?: string;
}

export function ProgrammeHealthFilterBar({
  cohorts,
  tracks,
  selectedCohortId,
  selectedTrackId,
  selectedWindowDays,
  isTrackLead,
  canChangeCohort,
  canChangeTrack,
  className,
}: ProgrammeHealthFilterBarProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const handleFilterChange = (updates: {
    cohortId?: string;
    trackId?: string | null;
    windowDays?: number | null;
  }) => {
    const params = new URLSearchParams(searchParams.toString());

    if (updates.cohortId !== undefined) {
      params.set("cohortId", updates.cohortId);
      // Reset track if switching cohorts unless track exists in new cohort
      if (updates.cohortId !== selectedCohortId) {
        params.delete("trackId");
      }
    }

    if (updates.trackId !== undefined) {
      if (updates.trackId === null || updates.trackId === "") {
        params.delete("trackId");
      } else {
        params.set("trackId", updates.trackId);
      }
    }

    if (updates.windowDays !== undefined) {
      if (updates.windowDays === null || updates.windowDays <= 0) {
        params.delete("windowDays");
      } else {
        params.set("windowDays", String(updates.windowDays));
      }
    }

    startTransition(() => {
      router.push(`${pathname}?${params.toString()}`);
    });
  };

  return (
    <div
      className={cn(
        "flex flex-col gap-4 rounded-2xl border border-border/80 bg-card p-4 shadow-card sm:p-5",
        className,
      )}
      role="search"
      aria-label="Programme Health Reporting Filters"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 pb-3">
        <div className="flex items-center gap-2 text-sm font-bold text-foreground">
          <Filter className="size-4 text-primary" aria-hidden="true" />
          <span>Scope & Window Filters</span>
        </div>

        {isPending && (
          <div className="flex items-center gap-1.5 text-xs font-medium text-primary">
            <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
            <span>Updating report data...</span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {/* Cohort Selector */}
        <div className="space-y-1.5">
          <label
            htmlFor="cohort-select"
            className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground"
          >
            <Layers className="size-3.5 text-primary" aria-hidden="true" />
            <span>Cohort</span>
          </label>
          <select
            id="cohort-select"
            disabled={!canChangeCohort || isPending}
            value={selectedCohortId}
            onChange={(e) => handleFilterChange({ cohortId: e.target.value })}
            className="w-full rounded-xl border border-input bg-background px-3 py-2 text-xs font-medium text-foreground shadow-card transition-colors focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-70"
            aria-label="Select cohort"
          >
            {cohorts.map((cohort) => (
              <option key={cohort.id} value={cohort.id}>
                {cohort.code} — {cohort.name} (Intake {cohort.intakeNumber})
              </option>
            ))}
          </select>
        </div>

        {/* Track Selector */}
        <div className="space-y-1.5">
          <label
            htmlFor="track-select"
            className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground"
          >
            <Compass className="size-3.5 text-primary" aria-hidden="true" />
            <span>Curriculum Track</span>
            {isTrackLead && (
              <span className="text-[10px] font-normal text-muted-foreground">
                (Scoped to your assigned track)
              </span>
            )}
          </label>
          <select
            id="track-select"
            disabled={!canChangeTrack || isPending}
            value={selectedTrackId || ""}
            onChange={(e) =>
              handleFilterChange({
                trackId: e.target.value === "" ? null : e.target.value,
              })
            }
            className="w-full rounded-xl border border-input bg-background px-3 py-2 text-xs font-medium text-foreground shadow-card transition-colors focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-70"
            aria-label="Select track"
          >
            {!isTrackLead && (
              <option value="">Cohort-Wide (All Tracks & Common)</option>
            )}
            {tracks.map((track) => (
              <option key={track.id} value={track.id}>
                {track.name} ({track.code})
              </option>
            ))}
          </select>
        </div>

        {/* Reporting Window Selector */}
        <div className="space-y-1.5">
          <label
            htmlFor="window-select"
            className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground"
          >
            <Calendar className="size-3.5 text-primary" aria-hidden="true" />
            <span>Reporting Window</span>
          </label>
          <select
            id="window-select"
            disabled={isPending}
            value={selectedWindowDays || ""}
            onChange={(e) =>
              handleFilterChange({
                windowDays:
                  e.target.value === "" ? null : Number(e.target.value),
              })
            }
            className="w-full rounded-xl border border-input bg-background px-3 py-2 text-xs font-medium text-foreground shadow-card transition-colors focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-70"
            aria-label="Select reporting window"
          >
            <option value="">Cohort-to-Date (All Time)</option>
            <option value="7">Last 7 Days</option>
            <option value="14">Last 14 Days</option>
            <option value="30">Last 30 Days</option>
          </select>
        </div>
      </div>
    </div>
  );
}
