"use client";

import React from "react";
import { Compass, Info, PauseCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import type { CalendarPauseInfo } from "../types/roadmap";
import { formatDateClean } from "../utils/learning-domain";

interface CalendarPauseBannerProps {
  activePause: CalendarPauseInfo | null;
  isPreLaunch?: boolean;
  startDate?: string | null;
  currentDay?: number;
  className?: string;
}

export function CalendarPauseBanner({
  activePause,
  isPreLaunch = false,
  startDate,
  currentDay = 1,
  className,
}: CalendarPauseBannerProps) {
  if (isPreLaunch) {
    const formattedStart = formatDateClean(startDate);
    return (
      <aside
        aria-label="Pre-launch Orientation"
        className={cn(
          "rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4 text-indigo-950 shadow-2xs sm:p-5",
          className,
        )}
      >
        <div className="flex items-start gap-3">
          <Compass className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600" />
          <div className="space-y-1">
            <h4 className="text-sm font-semibold text-indigo-950">
              Pre-Launch Orientation & Readiness
            </h4>
            <p className="text-xs leading-relaxed text-indigo-800 sm:text-sm">
              Cohort 01 launches on <strong>{formattedStart}</strong>. Use this
              orientation period to verify your development environment, connect
              your GitHub identity, and review the 180-day curriculum roadmap
              below.
            </p>
          </div>
        </div>
      </aside>
    );
  }

  if (activePause) {
    const startStr = formatDateClean(activePause.startDate);
    const endStr = formatDateClean(activePause.endDate);

    return (
      <aside
        aria-label="Calendar Pause"
        className={cn(
          "rounded-2xl border border-amber-200 bg-amber-50/80 p-4 text-amber-950 shadow-2xs sm:p-5",
          className,
        )}
      >
        <div className="flex items-start gap-3">
          <PauseCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="text-sm font-semibold text-amber-950">
                Cohort Calendar Paused ({startStr} – {endStr})
              </h4>
              <span className="rounded-full bg-amber-200/60 px-2 py-0.5 text-xs font-medium text-amber-900">
                {activePause.durationDays}{" "}
                {activePause.durationDays === 1 ? "day" : "days"}
              </span>
            </div>
            <p className="text-xs leading-relaxed text-amber-800 sm:text-sm">
              <strong>Reason:</strong> {activePause.reason}. Curriculum day
              progression is frozen. Daily mission deadlines and session dates
              have been adjusted automatically in your approved calendar.
            </p>
          </div>
        </div>
      </aside>
    );
  }

  // Days 1–28 Readiness notice when unplaced
  if (currentDay >= 1 && currentDay <= 28) {
    return (
      <aside
        aria-label="Readiness Route Notice"
        className={cn(
          "rounded-2xl border border-slate-200 bg-slate-50 p-4 text-slate-900 shadow-2xs sm:p-5",
          className,
        )}
      >
        <div className="flex items-start gap-3">
          <Info className="mt-0.5 h-5 w-5 shrink-0 text-slate-500" />
          <div className="space-y-1">
            <h4 className="text-sm font-semibold text-slate-900">
              Readiness & Track Trial Phase (Days 1–28)
            </h4>
            <p className="text-xs leading-relaxed text-slate-600 sm:text-sm">
              You are currently in the initial readiness phase. You will
              complete general foundations and trial potential track
              specialisations. Primary track placement decisions are finalised
              on Day 28.
            </p>
          </div>
        </div>
      </aside>
    );
  }

  return null;
}
