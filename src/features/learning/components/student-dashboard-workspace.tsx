"use client";

import React from "react";
import Link from "next/link";
import { CheckCircle, Compass, FileCode } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { StudentLearningOverview } from "../types/roadmap";
import { CurriculumProgressBar } from "./curriculum-progress-bar";
import { DailyFocusCard } from "./daily-focus-card";
import { UpcomingSessionCard } from "./upcoming-session-card";
import { CalendarPauseBanner } from "./calendar-pause-banner";
import { CatchUpDrawer } from "./catch-up-drawer";

interface StudentDashboardWorkspaceProps {
  overview: StudentLearningOverview;
}

export function StudentDashboardWorkspace({
  overview,
}: StudentDashboardWorkspaceProps) {
  const {
    cohortName,
    cohortCode,
    currentDayNumber,
    totalPlannedDays,
    primaryTrack,
    currentPhase,
    phases,
    dailyFocusMission,
    nextSession,
    activePause,
    isPreLaunch,
    isPaused,
    weeklyWorkloadMinutes,
    catchUpOptions,
    overallProgressPercent,
    daysRemaining,
    calendarStartDate,
  } = overview;

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6">
      {/* Header & Cohort Context */}
      <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white">
              {cohortCode}
            </span>
            {primaryTrack ? (
              <span className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 ring-1 ring-indigo-600/20 ring-inset">
                Primary Track: {primaryTrack.trackName}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                General Readiness Track
              </span>
            )}
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Student Learning Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {cohortName} · Standard Workload: ~{weeklyWorkloadMinutes} mins/week
            (26 Sessions · 180 Days)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button variant="outline" size="sm" asChild>
            <Link href="/app/issues">
              <FileCode className="mr-1.5 h-4 w-4 text-slate-500" />
              Issue Bank
            </Link>
          </Button>
          <Button size="sm" asChild>
            <Link href="/app/roadmap">
              <Compass className="mr-1.5 h-4 w-4" />
              180-Day Roadmap
            </Link>
          </Button>
        </div>
      </header>

      {/* Calendar Pause / Pre-launch Banner */}
      <CalendarPauseBanner
        activePause={activePause}
        isPreLaunch={isPreLaunch}
        startDate={calendarStartDate}
        currentDay={currentDayNumber}
      />

      {/* Curriculum Progress Bar */}
      <CurriculumProgressBar
        currentDay={currentDayNumber}
        totalDays={totalPlannedDays}
        progressPercent={overallProgressPercent}
        currentPhase={currentPhase}
        daysRemaining={daysRemaining}
        isPaused={isPaused}
      />

      {/* Catch-Up Drawer (if missed sessions or missions exist) */}
      <CatchUpDrawer catchUp={catchUpOptions} />

      {/* Daily Focus & Live Session Two-Column Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <DailyFocusCard
          mission={dailyFocusMission}
          currentDay={currentDayNumber}
          primaryTrack={primaryTrack}
        />
        <UpcomingSessionCard session={nextSession} />
      </div>

      {/* 4-Phase Curriculum Progression Overview */}
      <section aria-label="Curriculum Phases" className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold tracking-tight text-slate-900">
            Curriculum Phase Progression
          </h3>
          <Link
            href="/app/roadmap"
            className="text-xs font-semibold text-indigo-600 hover:text-indigo-800"
          >
            Explore Full Timeline →
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {phases.map((phase) => (
            <div
              key={phase.id}
              className={cn(
                "flex flex-col justify-between rounded-xl border p-4 shadow-2xs transition-all",
                phase.isCurrent
                  ? "border-indigo-300 bg-indigo-50/30 ring-1 ring-indigo-400"
                  : phase.isCompleted
                    ? "border-slate-200 bg-slate-50/70"
                    : "border-slate-200 bg-white opacity-85",
              )}
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-500">
                    Phase {phase.sequence}
                  </span>
                  {phase.isCompleted ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-emerald-600">
                      <CheckCircle className="h-3.5 w-3.5" />
                      Done
                    </span>
                  ) : phase.isCurrent ? (
                    <span className="inline-flex items-center rounded-full bg-indigo-100 px-2 py-0.5 font-semibold text-indigo-700">
                      In Progress
                    </span>
                  ) : (
                    <span className="text-slate-400">Upcoming</span>
                  )}
                </div>

                <h4 className="text-sm leading-snug font-bold text-slate-900">
                  {phase.name.replace(/^Phase \d+:\s*/, "")}
                </h4>
                <p className="text-xs text-slate-500">
                  Days {phase.startDay}–{phase.endDay} ({phase.daysCount} days)
                </p>
              </div>

              <div className="mt-4 border-t border-slate-100 pt-3">
                <div className="mb-1 flex items-center justify-between text-xs text-slate-500">
                  <span>Phase Progress</span>
                  <span className="font-medium text-slate-800">
                    {phase.progressPercent}%
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={cn(
                      "h-full rounded-full transition-all",
                      phase.isCompleted
                        ? "bg-emerald-500"
                        : phase.isCurrent
                          ? "bg-indigo-600"
                          : "bg-slate-300",
                    )}
                    style={{ width: `${phase.progressPercent}%` }}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
