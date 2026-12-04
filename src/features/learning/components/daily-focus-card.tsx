"use client";

import React from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  Flame,
  HelpCircle,
  Target,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { DailyFocusMission, PrimaryTrackInfo } from "../types/roadmap";

interface DailyFocusCardProps {
  mission: DailyFocusMission | null;
  currentDay: number;
  primaryTrack: PrimaryTrackInfo | null;
  className?: string;
}

function getStatusBadge(status: DailyFocusMission["submissionStatus"]) {
  switch (status) {
    case "accepted":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-600/20 ring-inset">
          <CheckCircle2 className="h-3.5 w-3.5" />
          Completed
        </span>
      );
    case "submitted":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 ring-1 ring-blue-600/20 ring-inset">
          <Clock className="h-3.5 w-3.5" />
          Under Review
        </span>
      );
    case "changes_requested":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700 ring-1 ring-amber-600/20 ring-inset">
          <HelpCircle className="h-3.5 w-3.5" />
          Revision Needed
        </span>
      );
    case "draft":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-purple-50 px-2.5 py-1 text-xs font-semibold text-purple-700 ring-1 ring-purple-600/20 ring-inset">
          Draft Saved
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
          Not Started
        </span>
      );
  }
}

function getDifficultyBadge(difficulty: DailyFocusMission["difficulty"]) {
  switch (difficulty) {
    case "foundation":
      return (
        <span className="text-xs font-medium text-emerald-600">Foundation</span>
      );
    case "stretch":
      return (
        <span className="inline-flex items-center gap-1 text-xs font-medium text-rose-600">
          <Flame className="h-3.5 w-3.5" />
          Stretch
        </span>
      );
    default:
      return (
        <span className="text-xs font-medium text-slate-600">Standard</span>
      );
  }
}

export function DailyFocusCard({
  mission,
  currentDay,
  primaryTrack,
  className,
}: DailyFocusCardProps) {
  if (!mission) {
    return (
      <section
        aria-label="Daily Focus Mission"
        className={cn(
          "relative flex flex-col justify-between overflow-hidden rounded-2xl border border-amber-100/90 bg-gradient-to-br from-amber-50/50 via-white to-orange-50/30 p-5 shadow-2xs transition-all duration-300 hover:shadow-card sm:p-6",
          className,
        )}
      >
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wider text-amber-700 uppercase">
              <span className="flex h-5 w-5 items-center justify-center rounded-md bg-amber-500/10 text-amber-600">
                <Target className="h-3.5 w-3.5" />
              </span>
              Daily Focus · Day {currentDay}
            </span>
            <span className="rounded-full border border-amber-200/80 bg-amber-100/60 px-2.5 py-0.5 text-xs font-medium text-amber-800">
              Reflection & Catch-up
            </span>
          </div>
          <h3 className="text-lg font-semibold text-slate-900">
            No mandatory build scheduled for today
          </h3>
          <p className="text-sm leading-relaxed text-slate-600">
            Use this time to review past learning missions, address any pending
            revisions from your pod mentor, or explore open issues in the Issue
            Bank.
          </p>
        </div>

        <div className="mt-6 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
          <Button variant="outline" size="sm" asChild>
            <Link href="/app/missions">View All Missions</Link>
          </Button>
          <Button variant="outline" size="sm" asChild>
            <Link href="/app/issues">Browse Issue Bank</Link>
          </Button>
          <Button variant="outline" size="sm" asChild>
            <Link href="/app/roadmap">View Roadmap</Link>
          </Button>
        </div>
      </section>
    );
  }

  const isToday = mission.dayNumber === currentDay;

  return (
    <section
      aria-label="Daily Focus Mission"
      className={cn(
        "relative flex flex-col justify-between overflow-hidden rounded-2xl border border-violet-100/80 bg-gradient-to-br from-violet-50/40 via-white to-purple-50/20 p-5 shadow-2xs transition-all duration-300 hover:shadow-card sm:p-6",
        className,
      )}
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 text-xs font-semibold tracking-wider text-slate-900 uppercase">
              <Target className="h-3.5 w-3.5 text-indigo-600" />
              {isToday
                ? `Today's Mission · Day ${currentDay}`
                : `Mission · Day ${mission.dayNumber}`}
            </span>
            <span className="text-xs text-slate-400">({mission.code})</span>
          </div>
          {getStatusBadge(mission.submissionStatus)}
        </div>

        <div>
          <h3 className="text-lg font-bold text-slate-900 sm:text-xl">
            {mission.title}
          </h3>
          {mission.objective && (
            <p className="mt-1.5 line-clamp-3 text-sm leading-relaxed text-slate-600">
              {mission.objective}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-500">
          {mission.estimatedMinutes && (
            <span className="flex items-center gap-1 font-medium text-slate-700">
              <Clock className="h-3.5 w-3.5 text-slate-400" />~
              {mission.estimatedMinutes} mins
            </span>
          )}
          <span className="flex items-center gap-1">
            Difficulty: {getDifficultyBadge(mission.difficulty)}
          </span>
          {primaryTrack && (
            <span className="rounded-md bg-slate-50 px-2 py-0.5 text-slate-600 ring-1 ring-slate-200 ring-inset">
              {primaryTrack.trackName}
            </span>
          )}
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
        <div className="flex items-center gap-2">
          {mission.starterUrl && (
            <a
              href={mission.starterUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Starter Template
            </a>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link href="/app/missions">View All Missions</Link>
          </Button>
          <Button
            size="sm"
            asChild
            className="bg-indigo-600 text-white hover:bg-indigo-700"
          >
            <Link href={`/app/missions/${mission.id}`}>
              {mission.submissionStatus === "accepted"
                ? "View Evidence"
                : mission.submissionStatus === "submitted"
                  ? "View Submission"
                  : mission.submissionStatus === "changes_requested"
                    ? "Revise Submission"
                    : "Open Mission & Submit"}
            </Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
