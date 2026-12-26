"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  PlayCircle,
  Video,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { RoadmapPhaseWithDetails } from "../types/roadmap";
import { formatSessionTimeWindow } from "../utils/learning-domain";

interface PhaseTimelineSectionProps {
  phase: RoadmapPhaseWithDetails;
  currentDay: number;
}

export function PhaseTimelineSection({
  phase,
  currentDay,
}: PhaseTimelineSectionProps) {
  const [isOpen, setIsOpen] = useState(phase.isCurrent || phase.sequence === 1);

  return (
    <div
      className={cn(
        "overflow-hidden rounded-2xl border shadow-xs transition-all",
        phase.isCurrent
          ? "border-indigo-200 bg-white ring-1 ring-indigo-400/40"
          : phase.isCompleted
            ? "border-slate-200 bg-white"
            : "border-slate-200 bg-slate-50/50",
      )}
    >
      {/* Phase Header */}
      <div
        onClick={() => setIsOpen(!isOpen)}
        className="flex cursor-pointer flex-wrap items-center justify-between gap-4 p-5 hover:bg-slate-50/70 sm:p-6"
      >
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-slate-900 px-2 py-0.5 text-xs font-semibold text-white">
              Phase {phase.sequence}
            </span>
            <span className="text-xs font-medium text-slate-500">
              Days {phase.startDay}–{phase.endDay} ({phase.daysCount} curriculum
              days)
            </span>
            {phase.isCurrent && (
              <span className="inline-flex items-center rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 ring-1 ring-indigo-600/20 ring-inset">
                Current Phase
              </span>
            )}
            {phase.isCompleted && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Completed
              </span>
            )}
          </div>
          <h3 className="text-lg font-bold text-slate-900 sm:text-xl">
            {phase.name}
          </h3>
          {phase.summary && (
            <p className="max-w-3xl text-xs leading-relaxed text-slate-600 sm:text-sm">
              {phase.summary}
            </p>
          )}
        </div>

        <div className="flex items-center gap-4">
          <div className="hidden text-right text-xs text-slate-500 sm:block">
            <div className="font-semibold text-slate-800">
              {phase.progressPercent}% Completed
            </div>
            <div>
              {phase.sessions.length}{" "}
              {phase.sessions.length === 1 ? "session" : "sessions"} ·{" "}
              {phase.missions.length}{" "}
              {phase.missions.length === 1 ? "mission" : "missions"}
            </div>
          </div>
          <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
            {isOpen ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
            <span className="sr-only">Toggle phase details</span>
          </Button>
        </div>
      </div>

      {/* Expandable Phase Content */}
      {isOpen && (
        <div className="space-y-6 border-t border-slate-100 p-5 sm:p-6">
          {/* Phase Live Sessions */}
          <div>
            <h4 className="mb-3 flex items-center gap-2 text-sm font-semibold tracking-wider text-slate-700 uppercase">
              <Video className="h-4 w-4 text-indigo-600" />
              Live Workshop Sessions ({phase.sessions.length})
            </h4>

            {phase.sessions.length === 0 ? (
              <p className="py-2 text-xs text-slate-500 italic">
                No live sessions scheduled for this phase.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {phase.sessions.map((session) => (
                  <div
                    key={session.id}
                    className="flex flex-col justify-between rounded-xl border border-slate-200/90 bg-slate-50/40 p-3.5 shadow-2xs"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-indigo-700">
                          {session.code} · Day {session.dayNumber}
                        </span>
                        {session.status === "delivered" ? (
                          <span className="font-medium text-emerald-700">
                            Delivered
                          </span>
                        ) : session.status === "scheduled" ? (
                          <span className="font-medium text-blue-700">
                            Scheduled
                          </span>
                        ) : (
                          <span className="text-slate-500">Proposed</span>
                        )}
                      </div>
                      <h5 className="text-sm leading-snug font-bold text-slate-900">
                        {session.title}
                      </h5>
                      {session.objectives && (
                        <p className="line-clamp-2 text-xs text-slate-600">
                          {session.objectives}
                        </p>
                      )}
                    </div>

                    <div className="mt-3 flex items-center justify-between border-t border-slate-200/60 pt-2.5 text-xs">
                      <span className="text-slate-500">
                        {formatSessionTimeWindow(
                          session.scheduledStart,
                          session.scheduledEnd,
                        )}
                      </span>
                      {session.asyncAlternativeUrl && (
                        <a
                          href={session.asyncAlternativeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:text-indigo-800"
                        >
                          <PlayCircle className="h-3.5 w-3.5" />
                          Recording
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Phase Daily Missions */}
          <div>
            <h4 className="mb-3 flex items-center gap-2 text-sm font-semibold tracking-wider text-slate-700 uppercase">
              <BookOpen className="h-4 w-4 text-emerald-600" />
              Published Daily Missions ({phase.missions.length})
            </h4>

            {phase.missions.length === 0 ? (
              <p className="py-2 text-xs text-slate-500 italic">
                Missions for this phase are published continuously by the
                curriculum lead as the cohort advances.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {phase.missions.map((mission) => {
                  const isCurrent = mission.dayNumber === currentDay;
                  return (
                    <div
                      key={mission.id}
                      className={cn(
                        "flex flex-col justify-between rounded-xl border p-3.5 shadow-2xs",
                        isCurrent
                          ? "border-indigo-400 bg-indigo-50/30 ring-1 ring-indigo-400"
                          : "border-slate-200/90 bg-white",
                      )}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-700">
                            Day {mission.dayNumber} ({mission.code})
                          </span>
                          {mission.submissionStatus === "accepted" ? (
                            <span className="flex items-center gap-0.5 font-semibold text-emerald-700">
                              <CheckCircle2 className="h-3 w-3" /> Done
                            </span>
                          ) : mission.submissionStatus === "submitted" ? (
                            <span className="font-medium text-blue-700">
                              Submitted
                            </span>
                          ) : isCurrent ? (
                            <span className="font-bold text-indigo-700">
                              Active Today
                            </span>
                          ) : (
                            <span className="text-slate-400">Available</span>
                          )}
                        </div>

                        <h5 className="text-sm leading-snug font-bold text-slate-900">
                          {mission.title}
                        </h5>
                        {mission.objective && (
                          <p className="line-clamp-2 text-xs text-slate-600">
                            {mission.objective}
                          </p>
                        )}
                      </div>

                      <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs">
                        {mission.estimatedMinutes && (
                          <span className="text-slate-500">
                            ~{mission.estimatedMinutes} mins
                          </span>
                        )}
                        <Link
                          href={`/app/missions/${mission.id}`}
                          className="font-semibold text-indigo-600 hover:text-indigo-800"
                        >
                          View Mission →
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
