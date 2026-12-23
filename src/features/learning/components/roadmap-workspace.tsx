"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Compass,
  FileCode,
  ShieldCheck,
  Target,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { StudentRoadmapData } from "../types/roadmap";
import type { LearningMissionDiagnosticsData } from "../types/diagnostics";
import { CurriculumProgressBar } from "./curriculum-progress-bar";
import { CalendarPauseBanner } from "./calendar-pause-banner";
import { MissionDiagnosticsCard } from "./mission-diagnostics-card";
import { PhaseTimelineSection } from "./phase-timeline-section";

interface RoadmapWorkspaceProps {
  roadmap: StudentRoadmapData;
  diagnostics?: LearningMissionDiagnosticsData | null;
}

export function RoadmapWorkspace({
  roadmap,
  diagnostics,
}: RoadmapWorkspaceProps) {
  const {
    cohortName,
    cohortCode,
    currentDayNumber,
    primaryTrack,
    currentPhase,
    phases,
    weeklyWorkloadReference,
    activePause,
    isPreLaunch,
    isPaused,
    overallProgressPercent,
  } = roadmap;

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6">
      {/* Navigation & Header */}
      <div>
        <Link
          href="/app"
          className="mb-3 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Student Dashboard
        </Link>

        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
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
                  General Foundations Route
                </span>
              )}
            </div>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              180-Day Curriculum Roadmap
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              {cohortName} · 4 Curriculum Phases · 180 Days · 26 Scheduled
              Sessions · Planning Workload: ~{weeklyWorkloadReference} min/week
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
            <Button variant="outline" size="sm" asChild>
              <Link href="/app">
                <Compass className="mr-1.5 h-4 w-4 text-slate-500" />
                Dashboard
              </Link>
            </Button>
          </div>
        </div>
      </div>

      {/* Calendar Pause / Pre-launch Banner */}
      <CalendarPauseBanner
        activePause={activePause}
        isPreLaunch={isPreLaunch}
        currentDay={currentDayNumber}
      />

      {/* Curriculum Progress Bar */}
      <CurriculumProgressBar
        currentDay={currentDayNumber}
        totalDays={180}
        progressPercent={overallProgressPercent}
        currentPhase={currentPhase}
        daysRemaining={Math.max(0, 180 - currentDayNumber)}
        isPaused={isPaused}
      />

      {/* F04 Readiness & Mission Diagnostics Handoff */}
      {diagnostics && <MissionDiagnosticsCard diagnostics={diagnostics} />}

      {/* Curriculum Rules & Scope Notice */}
      <div className="space-y-3 rounded-2xl border border-indigo-100 bg-gradient-to-br from-indigo-50/40 via-white to-slate-50/60 p-5 shadow-2xs sm:p-6">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-900 sm:text-base">
          <ShieldCheck className="h-5 w-5 shrink-0 text-indigo-600" />
          <span>
            Curriculum Standards &amp; Learning Boundaries (F05 / SOP R05)
          </span>
        </div>
        <div className="space-y-2 text-sm leading-relaxed text-slate-700">
          <p>
            •{" "}
            <strong className="font-semibold text-slate-900">
              Single Primary Track:
            </strong>{" "}
            You are viewing curriculum and daily tasks for your primary track.
            General workshops apply to the entire cohort.
          </p>
          <p>
            •{" "}
            <strong className="font-semibold text-slate-900">
              Planning Default:
            </strong>{" "}
            Expected workload is 390 minutes/week (~65 min/day). Scheduled
            workshops count towards your daily time allowance.
          </p>
          <p>
            •{" "}
            <strong className="font-semibold text-slate-900">
              Zero VC/XP Invariant:
            </strong>{" "}
            Learning mission acceptance changes learning progress only and never
            creates contribution awards or redeemable VC.
          </p>
        </div>
      </div>

      {/* Phase Timeline List */}
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold tracking-tight text-slate-900">
            Curriculum Phases & Timelines
          </h2>
          <span className="text-xs text-slate-500">
            Click on any phase to expand its sessions and daily tasks
          </span>
        </div>

        <div className="space-y-4">
          {phases.map((phase) => (
            <PhaseTimelineSection
              key={phase.id}
              phase={phase}
              currentDay={currentDayNumber}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
