"use client";

import React from "react";
import Link from "next/link";
import { Calendar, Clock, MapPin, PlayCircle, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { LearningSessionItem } from "../types/roadmap";
import { formatSessionTimeWindow } from "../utils/learning-domain";

interface UpcomingSessionCardProps {
  session: LearningSessionItem | null;
  className?: string;
}

export function UpcomingSessionCard({
  session,
  className,
}: UpcomingSessionCardProps) {
  if (!session) {
    return (
      <section
        aria-label="Upcoming Session"
        className={cn(
          "relative flex flex-col justify-between overflow-hidden rounded-2xl border border-cyan-100/90 bg-gradient-to-br from-cyan-50/50 via-white to-blue-50/30 p-5 shadow-2xs transition-all duration-300 hover:shadow-card sm:p-6",
          className,
        )}
      >
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wider text-cyan-800 uppercase">
              <span className="flex h-5 w-5 items-center justify-center rounded-md bg-cyan-500/10 text-cyan-600">
                <Calendar className="h-3.5 w-3.5" />
              </span>
              Live Workshop Hub
            </span>
            <span className="rounded-full border border-cyan-200/80 bg-cyan-100/60 px-2.5 py-0.5 text-xs font-medium text-cyan-900">
              No Pending Sessions
            </span>
          </div>
          <h3 className="text-lg font-semibold text-slate-900">
            No live sessions scheduled right now
          </h3>
          <p className="text-sm leading-relaxed text-slate-600">
            All current cohort workshops have been delivered or are being
            scheduled by the curriculum team. You can explore session recordings
            and async materials in the full curriculum schedule.
          </p>
        </div>

        <div className="mt-6 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
          <Button variant="outline" size="sm" asChild>
            <Link href="/app/roadmap">View 26-Session Schedule</Link>
          </Button>
        </div>
      </section>
    );
  }

  const timeDisplay = formatSessionTimeWindow(
    session.scheduledStart,
    session.scheduledEnd,
  );

  return (
    <section
      aria-label="Upcoming Session"
      className={cn(
        "relative flex flex-col justify-between overflow-hidden rounded-2xl border border-cyan-100/90 bg-gradient-to-br from-cyan-50/50 via-white to-blue-50/30 p-5 shadow-2xs transition-all duration-300 hover:shadow-card sm:p-6",
        className,
      )}
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 ring-1 ring-indigo-600/20 ring-inset">
              <Video className="h-3.5 w-3.5" />
              Session {session.sequence} of 26 ({session.code})
            </span>
            <span className="text-xs text-slate-500">
              Day {session.dayNumber}
            </span>
          </div>

          {session.status === "scheduled" && (
            <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
              Confirmed Schedule
            </span>
          )}
        </div>

        <div>
          <h3 className="text-lg font-bold text-slate-900 sm:text-xl">
            {session.title}
          </h3>
          {session.objectives && (
            <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-slate-600">
              {session.objectives}
            </p>
          )}
        </div>

        <div className="space-y-1.5 pt-1 text-xs text-slate-600">
          <div className="flex items-center gap-2">
            <Clock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span className="font-medium text-slate-800">{timeDisplay}</span>
          </div>
          {session.locationLabel && (
            <div className="flex items-center gap-2">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span>{session.locationLabel}</span>
            </div>
          )}
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
        <div className="flex items-center gap-2">
          {session.asyncAlternativeUrl && (
            <a
              href={session.asyncAlternativeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
            >
              <PlayCircle className="h-3.5 w-3.5" />
              Catch-up Recording
            </a>
          )}
        </div>

        <Button size="sm" variant="outline" asChild>
          <Link href="/app/roadmap">View in Roadmap</Link>
        </Button>
      </div>
    </section>
  );
}
