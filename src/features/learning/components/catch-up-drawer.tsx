"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ChevronDown,
  ChevronUp,
  FileText,
  PlayCircle,
  RotateCcw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { CatchUpOptions } from "../types/roadmap";

interface CatchUpDrawerProps {
  catchUp: CatchUpOptions;
  className?: string;
}

export function CatchUpDrawer({ catchUp, className }: CatchUpDrawerProps) {
  const [isOpen, setIsOpen] = useState(false);

  if (!catchUp.hasCatchUpNeeded) {
    return null;
  }

  const {
    missedSessionsWithAsync,
    pendingPastMissions,
    totalCatchUpItemsCount,
  } = catchUp;

  return (
    <div
      className={cn(
        "rounded-2xl border border-indigo-100 bg-indigo-50/40 p-4 transition-all sm:p-5",
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-100 text-indigo-700">
            <RotateCcw className="h-4 w-4" />
          </div>
          <div>
            <h4 className="text-sm font-semibold text-slate-900">
              Catch-up Options Available ({totalCatchUpItemsCount}{" "}
              {totalCatchUpItemsCount === 1 ? "item" : "items"})
            </h4>
            <p className="text-xs text-slate-600">
              {missedSessionsWithAsync.length > 0 &&
                `${missedSessionsWithAsync.length} past ${missedSessionsWithAsync.length === 1 ? "session has" : "sessions have"} async recordings available.`}
              {pendingPastMissions.length > 0 &&
                ` ${pendingPastMissions.length} past ${pendingPastMissions.length === 1 ? "mission requires" : "missions require"} attention.`}
            </p>
          </div>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={() => setIsOpen(!isOpen)}
          className="bg-white"
        >
          {isOpen ? (
            <>
              Hide Details <ChevronUp className="ml-1 h-3.5 w-3.5" />
            </>
          ) : (
            <>
              Review Catch-up Options{" "}
              <ChevronDown className="ml-1 h-3.5 w-3.5" />
            </>
          )}
        </Button>
      </div>

      {isOpen && (
        <div className="mt-4 space-y-4 border-t border-indigo-100 pt-4 text-xs sm:text-sm">
          {/* Past sessions with async links */}
          {missedSessionsWithAsync.length > 0 && (
            <div>
              <h5 className="mb-2 flex items-center gap-1.5 font-semibold text-slate-800">
                <PlayCircle className="h-4 w-4 text-indigo-600" />
                Asynchronous Session Alternatives
              </h5>
              <ul className="space-y-2">
                {missedSessionsWithAsync.map((session) => (
                  <li
                    key={session.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white p-3 shadow-2xs"
                  >
                    <div>
                      <span className="font-semibold text-slate-900">
                        {session.code}: {session.title}
                      </span>
                      <span className="ml-2 text-slate-500">
                        (Delivered Day {session.dayNumber})
                      </span>
                    </div>
                    {session.asyncAlternativeUrl && (
                      <a
                        href={session.asyncAlternativeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-800"
                      >
                        <PlayCircle className="h-3.5 w-3.5" />
                        Watch Recording
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Pending past missions */}
          {pendingPastMissions.length > 0 && (
            <div>
              <h5 className="mb-2 flex items-center gap-1.5 font-semibold text-slate-800">
                <FileText className="h-4 w-4 text-amber-600" />
                Past Missions Requiring Attention
              </h5>
              <ul className="space-y-2">
                {pendingPastMissions.map((mission) => (
                  <li
                    key={mission.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white p-3 shadow-2xs"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-slate-900">
                        Day {mission.dayNumber} · {mission.title}
                      </span>
                      <span className="text-slate-500">({mission.code})</span>
                      {mission.submissionStatus === "submitted" ? (
                        <span className="inline-flex items-center rounded-full bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-700 ring-1 ring-blue-600/20 ring-inset">
                          Under Review
                        </span>
                      ) : mission.submissionStatus === "changes_requested" ? (
                        <span className="inline-flex items-center rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700 ring-1 ring-amber-600/20 ring-inset">
                          Revision Needed
                        </span>
                      ) : mission.submissionStatus === "draft" ? (
                        <span className="inline-flex items-center rounded-full bg-purple-50 px-2 py-0.5 text-xs font-semibold text-purple-700 ring-1 ring-purple-600/20 ring-inset">
                          Draft Saved
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                          Pending Submission
                        </span>
                      )}
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      asChild
                      className="h-7 text-xs"
                    >
                      <Link href={`/app/missions/${mission.id}`}>
                        {mission.submissionStatus === "submitted"
                          ? "View Submission"
                          : mission.submissionStatus === "changes_requested"
                            ? "Revise Mission"
                            : mission.submissionStatus === "draft"
                              ? "Resume / Submit Catch-Up"
                              : "Resume / Submit Catch-Up"}
                      </Link>
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
