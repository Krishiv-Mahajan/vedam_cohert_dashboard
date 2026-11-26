"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Calendar,
  CheckCircle2,
  Clock,
  Compass,
  MapPin,
  PlayCircle,
  ShieldAlert,
  Sparkles,
  Target,
  User,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type {
  StudentSessionScheduleItem,
  StudentSessionsIndexData,
} from "../types/sessions";
import { CalendarPauseBanner } from "./calendar-pause-banner";

interface StudentSessionsWorkspaceProps {
  data: StudentSessionsIndexData;
}

function getSessionStatusBadge(status: StudentSessionScheduleItem["status"]) {
  switch (status) {
    case "delivered":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-600/20 ring-inset">
          <CheckCircle2 className="h-3 w-3 text-emerald-600" />
          Delivered
        </span>
      );
    case "cancelled":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700 ring-1 ring-rose-600/20 ring-inset">
          <ShieldAlert className="h-3 w-3 text-rose-600" />
          Cancelled · Backup Active
        </span>
      );
    case "scheduled":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700 ring-1 ring-blue-600/20 ring-inset">
          <Clock className="h-3 w-3 text-blue-600" />
          Scheduled
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
          Proposed
        </span>
      );
  }
}

export function StudentSessionsWorkspace({
  data,
}: StudentSessionsWorkspaceProps) {
  const {
    cohortName,
    cohortCode,
    primaryTrack,
    currentDayNumber,
    totalSessionsCount,
    deliveredSessionsCount,
    activePause,
    isPreLaunch,
    sessions,
    upcomingSessions,
    completedSessions,
  } = data;

  const [filterTab, setFilterTab] = useState<"all" | "upcoming" | "completed">(
    "all",
  );

  const displayedSessions =
    filterTab === "upcoming"
      ? upcomingSessions
      : filterTab === "completed"
        ? completedSessions
        : sessions;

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
            Cohort Session Calendar (S04)
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {cohortName} · 26 Structured Masterclasses, Systems Workshops, and
            Guest Sessions.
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
            <Link href="/app">
              <Compass className="mr-1.5 h-4 w-4 text-slate-500" />
              Dashboard
            </Link>
          </Button>
        </div>
      </header>

      {/* Calendar Pause Banner */}
      <CalendarPauseBanner
        activePause={activePause}
        isPreLaunch={isPreLaunch}
        currentDay={currentDayNumber}
      />

      {/* Metric Highlights */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              Total Cohort Sessions
            </span>
            <Users className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900">
              {totalSessionsCount}
            </span>
            <span className="text-xs text-slate-500">curriculum workshops</span>
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-100 bg-emerald-50/30 p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-emerald-800">
              Delivered Sessions
            </span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-emerald-950">
              {deliveredSessionsCount}
            </span>
            <span className="text-xs text-emerald-700">
              completed in roadmap
            </span>
          </div>
        </div>

        <div className="rounded-2xl border border-indigo-100 bg-indigo-50/30 p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-indigo-800">
              Upcoming &amp; Next Live
            </span>
            <Calendar className="h-4 w-4 text-indigo-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-indigo-950">
              {upcomingSessions.length}
            </span>
            <span className="text-xs text-indigo-700">sessions remaining</span>
          </div>
        </div>
      </section>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setFilterTab("all")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition-all",
              filterTab === "all"
                ? "bg-slate-900 text-white shadow-xs"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200/80 hover:text-slate-900",
            )}
          >
            <span>All Sessions</span>
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-[10px]",
                filterTab === "all"
                  ? "bg-white/20 text-white"
                  : "bg-slate-200 text-slate-700",
              )}
            >
              {sessions.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setFilterTab("upcoming")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition-all",
              filterTab === "upcoming"
                ? "bg-slate-900 text-white shadow-xs"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200/80 hover:text-slate-900",
            )}
          >
            <span>Upcoming Sessions</span>
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-[10px]",
                filterTab === "upcoming"
                  ? "bg-white/20 text-white"
                  : "bg-slate-200 text-slate-700",
              )}
            >
              {upcomingSessions.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setFilterTab("completed")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition-all",
              filterTab === "completed"
                ? "bg-slate-900 text-white shadow-xs"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200/80 hover:text-slate-900",
            )}
          >
            <span>Delivered &amp; Async Catch-Up</span>
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-[10px]",
                filterTab === "completed"
                  ? "bg-white/20 text-white"
                  : "bg-slate-200 text-slate-700",
              )}
            >
              {completedSessions.length}
            </span>
          </button>
        </div>

        <div className="text-xs text-slate-500">
          Showing <strong>{displayedSessions.length}</strong> of{" "}
          <strong>{totalSessionsCount}</strong> sessions
        </div>
      </div>

      {/* Session List */}
      <div className="grid grid-cols-1 gap-5">
        {displayedSessions.map((session) => {
          const isNextLive = session.isNextUpcoming;

          return (
            <div
              key={session.id}
              className={cn(
                "relative flex flex-col justify-between overflow-hidden rounded-2xl border bg-white p-5 shadow-2xs transition-all duration-200 hover:border-slate-300 hover:shadow-card sm:p-6",
                isNextLive &&
                  "ring-1.5 border-indigo-200/90 bg-gradient-to-br from-indigo-50/30 via-white to-purple-50/15 ring-indigo-300",
                session.isCancelled &&
                  "border-rose-200/80 bg-gradient-to-br from-rose-50/20 via-white to-orange-50/10",
              )}
            >
              <div className="space-y-3">
                {/* Meta Header */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-indigo-50 px-2.5 py-1 font-semibold text-indigo-700 ring-1 ring-indigo-500/20 ring-inset">
                      Day {session.dayNumber} · {session.code}
                    </span>
                    {isNextLive && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2.5 py-0.5 text-xs font-bold text-indigo-800">
                        <Sparkles className="h-3 w-3" />
                        Next Scheduled Session
                      </span>
                    )}
                    {session.trackName && (
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-slate-600">
                        Track: {session.trackName}
                      </span>
                    )}
                    <span className="flex items-center gap-1 text-slate-500">
                      <Clock className="h-3.5 w-3.5" />~
                      {session.durationMinutes} mins (workload allowance)
                    </span>
                    {session.locationLabel && (
                      <span className="flex items-center gap-1 text-slate-500">
                        <MapPin className="h-3.5 w-3.5" />
                        {session.locationLabel}
                      </span>
                    )}
                  </div>

                  <div>{getSessionStatusBadge(session.status)}</div>
                </div>

                {/* Session Title & Objectives */}
                <div>
                  <h3 className="text-base font-bold text-slate-900 sm:text-lg">
                    <Link
                      href={`/app/sessions/${session.id}`}
                      className="transition-colors hover:text-indigo-600"
                    >
                      {session.title}
                    </Link>
                  </h3>
                  {session.objectives && (
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-600 sm:text-sm">
                      {session.objectives}
                    </p>
                  )}
                </div>

                {/* Speaker Info with Confirmed vs Proposed Badge */}
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  {session.speakers.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <User className="h-3.5 w-3.5 text-slate-400" />
                      <span className="font-semibold text-slate-700">
                        Instructor / Speaker:
                      </span>
                      {session.speakers.map((speaker) => (
                        <div
                          key={speaker.id}
                          className="flex items-center gap-1.5 rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-1 text-xs"
                        >
                          <span className="font-medium text-slate-900">
                            {speaker.displayName}
                          </span>
                          {speaker.status === "confirmed" ? (
                            <span className="py-0.2 rounded-full bg-emerald-100 px-1.5 text-[10px] font-semibold text-emerald-800">
                              Confirmed
                            </span>
                          ) : (
                            <span className="py-0.2 rounded-full bg-amber-100 px-1.5 text-[10px] font-semibold text-amber-800">
                              Proposed
                            </span>
                          )}
                          {speaker.isBackup && (
                            <span className="py-0.2 rounded-full bg-slate-200 px-1.5 text-[10px] text-slate-700">
                              Backup
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-xs text-slate-500 italic">
                      Staff Facilitated Practical Session
                    </div>
                  )}

                  {/* Cancelled notice with internal backup practical fallback */}
                  {session.isCancelled && (
                    <div className="w-full rounded-xl border border-rose-200 bg-rose-50/60 p-3 text-xs text-rose-800">
                      <strong>External Speaker Cancelled:</strong> An internal
                      backup practical workshop is activated for this session
                      block. Review the session brief for guided team exercises.
                    </div>
                  )}

                  {/* Async Catch-Up Recording Badge if permitted */}
                  {session.hasAsyncCatchup && (
                    <div className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 ring-1 ring-indigo-200">
                      <PlayCircle className="h-3.5 w-3.5 text-indigo-600" />
                      Async Recording Available
                    </div>
                  )}
                </div>
              </div>

              {/* Footer */}
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
                <div className="text-xs text-slate-500">
                  {session.scheduledStart ? (
                    <span>
                      Scheduled:{" "}
                      {new Date(session.scheduledStart).toLocaleDateString([], {
                        weekday: "short",
                        month: "short",
                        day: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  ) : (
                    <span>
                      Relative Day {session.dayNumber} in Cohort Schedule
                    </span>
                  )}
                </div>

                <Button size="sm" asChild>
                  <Link href={`/app/sessions/${session.id}`}>
                    View Session Brief →
                  </Link>
                </Button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
