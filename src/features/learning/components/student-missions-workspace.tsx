"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  Compass,
  ExternalLink,
  Flame,
  HelpCircle,
  Layers,
  Sparkles,
  Target,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type {
  StudentMissionListItem,
  StudentMissionsIndexData,
} from "../types/missions";

interface StudentMissionsWorkspaceProps {
  data: StudentMissionsIndexData;
}

function getStatusBadge(status: StudentMissionListItem["submissionStatus"]) {
  switch (status) {
    case "accepted":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-600/20 ring-inset">
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
          Accepted · Completed
        </span>
      );
    case "submitted":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700 ring-1 ring-blue-600/20 ring-inset">
          <Clock className="h-3.5 w-3.5 text-blue-600" />
          Under Review
        </span>
      );
    case "changes_requested":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700 ring-1 ring-amber-600/20 ring-inset">
          <HelpCircle className="h-3.5 w-3.5 text-amber-600" />
          Changes Requested
        </span>
      );
    case "draft":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-purple-50 px-2.5 py-0.5 text-xs font-semibold text-purple-700 ring-1 ring-purple-600/20 ring-inset">
          Draft Saved
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
          Not Started
        </span>
      );
  }
}

function getDifficultyBadge(difficulty: StudentMissionListItem["difficulty"]) {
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

export function StudentMissionsWorkspace({
  data,
}: StudentMissionsWorkspaceProps) {
  const {
    cohortName,
    cohortCode,
    primaryTrack,
    currentDayNumber,
    totalMissionsCount,
    completedMissionsCount,
    actionRequiredMissions,
    upcomingMissions,
    completedMissions,
    allMissions,
  } = data;

  const [activeTab, setActiveTab] = useState<
    "all" | "action" | "upcoming" | "completed"
  >("all");

  const displayedMissions =
    activeTab === "all"
      ? allMissions
      : activeTab === "action"
        ? actionRequiredMissions
        : activeTab === "upcoming"
          ? upcomingMissions
          : completedMissions;

  const progressPercent =
    totalMissionsCount > 0
      ? Math.round((completedMissionsCount / totalMissionsCount) * 100)
      : 0;

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6">
      {/* Header */}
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
                General Readiness Track (Days 1–28)
              </span>
            )}
            <span className="inline-flex items-center gap-1 rounded-md bg-violet-50 px-2.5 py-1 text-xs font-semibold text-violet-700 ring-1 ring-violet-600/20 ring-inset">
              Cohort Day {currentDayNumber}
            </span>
          </div>

          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Curriculum Missions &amp; Tasks
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {cohortName} · Complete and submit daily learning missions for
            mentor evaluation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button variant="outline" size="sm" asChild>
            <Link href="/app">
              <Target className="mr-1.5 h-4 w-4 text-slate-500" />
              Student Dashboard
            </Link>
          </Button>
          <Button size="sm" asChild>
            <Link href="/app/roadmap">
              <Compass className="mr-1.5 h-4 w-4" />
              Full Roadmap
            </Link>
          </Button>
        </div>
      </header>

      {/* Stats Summary Bar */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              Total Missions
            </span>
            <Layers className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900">
              {totalMissionsCount}
            </span>
            <span className="text-xs text-slate-500">assigned to you</span>
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-100 bg-emerald-50/30 p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-emerald-800">
              Accepted &amp; Completed
            </span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-emerald-950">
              {completedMissionsCount}
            </span>
            <span className="text-xs text-emerald-700">
              ({progressPercent}% completion)
            </span>
          </div>
        </div>

        <div className="rounded-2xl border border-amber-100 bg-amber-50/30 p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-amber-800">
              Action Required
            </span>
            <AlertCircle className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-amber-950">
              {actionRequiredMissions.length}
            </span>
            <span className="text-xs text-amber-700">
              today, pending, or revisions
            </span>
          </div>
        </div>
      </section>

      {/* Tabs / Filter Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => setActiveTab("all")}
            className={cn(
              "inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-all",
              activeTab === "all"
                ? "bg-slate-900 text-white shadow-xs"
                : "bg-slate-100/90 text-slate-700 hover:bg-slate-200/90 hover:text-slate-900",
            )}
          >
            <span>All Missions</span>
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-[10px] font-bold",
                activeTab === "all"
                  ? "bg-white/20 text-white"
                  : "bg-slate-200/90 text-slate-700",
              )}
            >
              {allMissions.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("action")}
            className={cn(
              "inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-all",
              activeTab === "action"
                ? "bg-slate-900 text-white shadow-xs"
                : "bg-slate-100/90 text-slate-700 hover:bg-slate-200/90 hover:text-slate-900",
            )}
          >
            <span>Action Required</span>
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-[10px] font-bold",
                activeTab === "action"
                  ? "bg-white/20 text-white"
                  : "bg-slate-200/90 text-slate-700",
              )}
            >
              {actionRequiredMissions.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("upcoming")}
            className={cn(
              "inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-all",
              activeTab === "upcoming"
                ? "bg-slate-900 text-white shadow-xs"
                : "bg-slate-100/90 text-slate-700 hover:bg-slate-200/90 hover:text-slate-900",
            )}
          >
            <span>Upcoming Missions</span>
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-[10px] font-bold",
                activeTab === "upcoming"
                  ? "bg-white/20 text-white"
                  : "bg-slate-200/90 text-slate-700",
              )}
            >
              {upcomingMissions.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("completed")}
            className={cn(
              "inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-all",
              activeTab === "completed"
                ? "bg-slate-900 text-white shadow-xs"
                : "bg-slate-100/90 text-slate-700 hover:bg-slate-200/90 hover:text-slate-900",
            )}
          >
            <span>Completed</span>
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-[10px] font-bold",
                activeTab === "completed"
                  ? "bg-white/20 text-white"
                  : "bg-slate-200/90 text-slate-700",
              )}
            >
              {completedMissions.length}
            </span>
          </button>
        </div>

        <div className="text-xs text-slate-500">
          Showing <strong>{displayedMissions.length}</strong> of{" "}
          <strong>{totalMissionsCount}</strong> missions (recent first)
        </div>
      </div>

      {/* Missions Grid / List */}
      {displayedMissions.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 p-12 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
            <Target className="h-6 w-6" />
          </div>
          <h3 className="mt-3 text-sm font-semibold text-slate-900">
            No missions in this category
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            {activeTab === "action"
              ? "Great work! You have no outstanding revisions or pending missions for today."
              : activeTab === "completed"
                ? "Complete your daily missions to see accepted submissions here."
                : "There are currently no missions to display under this filter."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5">
          {displayedMissions.map((mission) => {
            const isToday = mission.dayNumber === currentDayNumber;
            const isPastDue =
              mission.dayNumber < currentDayNumber &&
              mission.submissionStatus !== "accepted" &&
              mission.submissionStatus !== "submitted";

            return (
              <div
                key={mission.id}
                className={cn(
                  "relative flex flex-col justify-between overflow-hidden rounded-2xl border bg-white p-5 shadow-2xs transition-all duration-200 hover:border-slate-300 hover:shadow-card sm:p-6",
                  isToday &&
                    "ring-1.5 border-violet-200/90 bg-gradient-to-br from-violet-50/30 via-white to-purple-50/15 ring-violet-300",
                  isPastDue &&
                    "border-amber-200/80 bg-gradient-to-br from-amber-50/20 via-white to-orange-50/10",
                )}
              >
                <div className="space-y-3">
                  {/* Top Meta Line */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-indigo-50 px-2.5 py-1 font-semibold text-indigo-700 ring-1 ring-indigo-500/20 ring-inset">
                        Day {mission.dayNumber} · {mission.code}
                      </span>
                      {isToday && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 px-2.5 py-0.5 text-xs font-bold text-violet-800">
                          <Sparkles className="h-3 w-3" />
                          Today&apos;s Focus
                        </span>
                      )}
                      {isPastDue && (
                        <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                          Catch-Up Needed
                        </span>
                      )}
                      {mission.trackName && (
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-slate-600">
                          Track: {mission.trackName}
                        </span>
                      )}
                      {mission.estimatedMinutes && (
                        <span className="flex items-center gap-1 text-slate-500">
                          <Clock className="h-3.5 w-3.5" />~
                          {mission.estimatedMinutes} mins
                        </span>
                      )}
                      <span className="flex items-center gap-1">
                        Difficulty: {getDifficultyBadge(mission.difficulty)}
                      </span>
                    </div>

                    <div>{getStatusBadge(mission.submissionStatus)}</div>
                  </div>

                  {/* Title & Objective */}
                  <div>
                    <h3 className="text-base font-bold text-slate-900 sm:text-lg">
                      <Link
                        href={`/app/missions/${mission.id}`}
                        className="transition-colors hover:text-indigo-600"
                      >
                        {mission.title}
                      </Link>
                    </h3>
                    {mission.objective && (
                      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-600 sm:text-sm">
                        {mission.objective}
                      </p>
                    )}
                  </div>

                  {/* Prerequisites (if any) */}
                  {mission.prerequisites.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-slate-600">
                      <span className="font-semibold text-slate-700">
                        Prerequisites:
                      </span>
                      {mission.prerequisites.map((p) => (
                        <span
                          key={p.id}
                          className={cn(
                            "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium",
                            p.isAccepted
                              ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                              : "bg-slate-100 text-slate-600",
                          )}
                        >
                          {p.isAccepted && (
                            <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                          )}
                          {p.code} (Day {p.dayNumber})
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Deadline Extension Badge */}
                  {mission.hasExtendedDeadline && mission.extendedDueAt && (
                    <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700 ring-1 ring-amber-500/20">
                      <Calendar className="h-3 w-3" />
                      Extended Due:{" "}
                      {new Date(mission.extendedDueAt).toLocaleDateString()}
                      {mission.visibleReason && ` (${mission.visibleReason})`}
                    </div>
                  )}
                </div>

                {/* Footer Actions */}
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
                  <div className="flex items-center gap-3">
                    {mission.starterUrl && (
                      <a
                        href={mission.starterUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Starter Code
                      </a>
                    )}
                  </div>

                  <Button size="sm" asChild>
                    <Link href={`/app/missions/${mission.id}`}>
                      {mission.submissionStatus === "accepted"
                        ? "View Evidence"
                        : mission.submissionStatus === "submitted"
                          ? "View Submission"
                          : mission.submissionStatus === "changes_requested"
                            ? "Revise & Resubmit"
                            : "Open Mission Brief"}
                    </Link>
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
