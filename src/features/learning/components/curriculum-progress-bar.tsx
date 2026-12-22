"use client";

import React from "react";
import { Compass, Calendar } from "lucide-react";
import { cn } from "@/lib/utils";
import type { CurriculumPhase } from "../types/roadmap";

interface CurriculumProgressBarProps {
  currentDay: number;
  totalDays?: number;
  progressPercent: number;
  currentPhase: CurriculumPhase | null;
  daysRemaining: number;
  isPaused?: boolean;
  className?: string;
}

export function CurriculumProgressBar({
  currentDay,
  totalDays = 180,
  progressPercent,
  currentPhase,
  daysRemaining,
  isPaused = false,
  className,
}: CurriculumProgressBarProps) {
  return (
    <section
      aria-label="180-Day Curriculum Progress"
      className={cn(
        "relative overflow-hidden rounded-2xl border border-violet-100/80 bg-gradient-to-br from-violet-50/40 via-white to-purple-50/20 p-5 shadow-2xs transition-all duration-300 hover:shadow-card sm:p-6",
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-800">
              <Calendar className="h-3.5 w-3.5 text-slate-600" />
              {currentDay <= 0
                ? "Pre-Launch Orientation"
                : `Day ${currentDay} of ${totalDays}`}
            </span>
            {isPaused && (
              <span className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700 ring-1 ring-amber-600/20 ring-inset">
                Calendar Paused
              </span>
            )}
          </div>
          <h2 className="text-lg font-semibold tracking-tight text-slate-900 sm:text-xl">
            {currentPhase ? currentPhase.name : "Curriculum Progression"}
          </h2>
        </div>

        <div className="text-right">
          <span className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            {progressPercent}%
          </span>
          <p className="text-xs text-slate-500">
            {daysRemaining} {daysRemaining === 1 ? "day" : "days"} remaining
          </p>
        </div>
      </div>

      {/* Progress Track */}
      <div className="mt-4">
        <div
          role="progressbar"
          aria-valuenow={progressPercent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Overall curriculum progress"
          className="relative h-3 w-full overflow-hidden rounded-full bg-slate-100/90 ring-1 ring-slate-200/50"
        >
          <div
            className="h-full rounded-full bg-gradient-to-r from-amber-500 via-orange-500 to-violet-600 shadow-xs transition-all duration-700 ease-out"
            style={{ width: `${Math.min(100, Math.max(0, progressPercent))}%` }}
          />
        </div>

        {/* Phase Markers */}
        <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
          <span className="flex items-center gap-1">
            <Compass className="h-3 w-3 text-slate-400" />
            Phase 1: Days 1–28
          </span>
          <span>Phase 2: Days 29–90</span>
          <span>Phase 3: Days 91–150</span>
          <span>Phase 4: Days 151–180</span>
        </div>
      </div>

      {currentPhase?.summary && (
        <p className="mt-3 text-xs leading-relaxed text-slate-600 sm:text-sm">
          {currentPhase.summary}
        </p>
      )}
    </section>
  );
}
