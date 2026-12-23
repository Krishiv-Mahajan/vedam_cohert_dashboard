"use client";

import React from "react";
import Link from "next/link";
import { CheckCircle, Compass, FileCode, Target } from "lucide-react";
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
            <Link href="/app/missions">
              <Target className="mr-1.5 h-4 w-4 text-slate-500" />
              Missions
            </Link>
          </Button>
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
          {phases.map((phase) => {
            // Soft pastel themes matching Vedam student portal card aesthetic
            const phaseThemes: Record<
              number,
              {
                border: string;
                bg: string;
                badge: string;
                label: string;
                progressColor: string;
              }
            > = {
              1: {
                border: "border-violet-100 hover:border-violet-200",
                bg: "bg-gradient-to-br from-violet-50/40 via-white to-purple-50/20",
                badge: "text-violet-700 bg-violet-50 border border-violet-100",
                label: "text-violet-600",
                progressColor: "bg-violet-400",
              },
              2: {
                border: "border-sky-100 hover:border-sky-200",
                bg: "bg-gradient-to-br from-sky-50/40 via-white to-cyan-50/20",
                badge: "text-sky-700 bg-sky-50 border border-sky-100",
                label: "text-sky-600",
                progressColor: "bg-sky-400",
              },
              3: {
                border: "border-amber-100 hover:border-amber-200",
                bg: "bg-gradient-to-br from-amber-50/40 via-white to-orange-50/20",
                badge: "text-amber-700 bg-amber-50 border border-amber-100",
                label: "text-amber-600",
                progressColor: "bg-amber-400",
              },
              4: {
                border: "border-emerald-100 hover:border-emerald-200",
                bg: "bg-gradient-to-br from-emerald-50/40 via-white to-teal-50/20",
                badge:
                  "text-emerald-700 bg-emerald-50 border border-emerald-100",
                label: "text-emerald-600",
                progressColor: "bg-emerald-400",
              },
            };

            const theme = phaseThemes[phase.sequence] || phaseThemes[1];

            return (
              <div
                key={phase.id}
                className={cn(
                  "relative flex flex-col justify-between overflow-hidden rounded-2xl border p-5 shadow-2xs transition-all duration-300 hover:shadow-card",
                  theme.bg,
                  theme.border,
                  phase.isCurrent && "ring-1.5 ring-violet-300",
                )}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className={cn("text-xs font-semibold", theme.label)}>
                      Phase {phase.sequence}
                    </span>
                    {phase.isCompleted ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">
                        <CheckCircle className="h-3.5 w-3.5" />
                        Done
                      </span>
                    ) : phase.isCurrent ? (
                      <span className="inline-flex items-center rounded-full bg-violet-100 px-2.5 py-0.5 text-xs font-semibold text-violet-700">
                        In Progress
                      </span>
                    ) : (
                      <span
                        className={cn(
                          "rounded-full px-2.5 py-0.5 text-[11px] font-medium",
                          theme.badge,
                        )}
                      >
                        Upcoming
                      </span>
                    )}
                  </div>

                  <h4 className="text-sm leading-snug font-bold text-slate-800">
                    {phase.name.replace(/^Phase \d+:\s*/, "")}
                  </h4>
                  <p className="text-xs text-slate-500">
                    Days {phase.startDay}–{phase.endDay} ({phase.daysCount}{" "}
                    days)
                  </p>
                </div>

                <div className="mt-4 border-t border-slate-100 pt-3">
                  <div className="mb-1 flex items-center justify-between text-xs text-slate-500">
                    <span>Phase Progress</span>
                    <span className="font-semibold text-slate-700">
                      {phase.progressPercent}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={cn(
                        "h-full rounded-full transition-all duration-500",
                        phase.progressPercent > 0
                          ? theme.progressColor
                          : "bg-slate-200",
                      )}
                      style={{ width: `${phase.progressPercent}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
