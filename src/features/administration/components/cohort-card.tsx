"use client";

import React from "react";
import Link from "next/link";
import {
  Calendar,
  Users,
  Clock,
  ArrowRight,
  AlertTriangle,
  Layers,
} from "lucide-react";
import type { CohortItem } from "../types/cohorts";
import { CohortStatusBadge } from "./cohort-status-badge";

interface CohortCardProps {
  cohort: CohortItem;
}

export function CohortCard({ cohort }: CohortCardProps) {
  const eligibleYearsText =
    cohort.eligibleAcademicYears.length > 0
      ? `Year ${cohort.eligibleAcademicYears.join(", ")}`
      : "No eligibility set";

  return (
    <div className="group relative rounded-xl border border-gray-200 bg-white p-5 shadow-xs transition-all hover:border-purple-200 hover:shadow-md">
      {/* Top Header: Code, Name, Status */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-semibold tracking-wider text-purple-700 uppercase">
              {cohort.code}
            </span>
            <span className="text-gray-300">•</span>
            <span className="text-xs text-gray-500">
              Intake {cohort.intakeNumber}
            </span>
          </div>
          <h3 className="mt-1 text-base font-semibold text-gray-900 group-hover:text-purple-900">
            {cohort.name}
          </h3>
        </div>
        <CohortStatusBadge status={cohort.status} />
      </div>

      {cohort.summary && (
        <p className="mt-2 line-clamp-2 text-xs text-gray-600">
          {cohort.summary}
        </p>
      )}

      {/* Grid of Key Properties */}
      <div className="mt-4 grid grid-cols-2 gap-3 border-t border-gray-100 pt-4 sm:grid-cols-3">
        {/* Academic Years */}
        <div className="flex items-start gap-2">
          <Users className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gray-400" />
          <div>
            <div className="text-[11px] font-medium text-gray-500">
              Eligibility
            </div>
            <div className="text-xs font-medium text-gray-900">
              {eligibleYearsText}
            </div>
          </div>
        </div>

        {/* Programme Plan */}
        <div className="flex items-start gap-2">
          <Layers className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gray-400" />
          <div>
            <div className="text-[11px] font-medium text-gray-500">
              Programme Plan
            </div>
            <div className="text-xs font-medium text-gray-900">
              {cohort.plannedDays} days • {cohort.plannedSessions} sessions
            </div>
          </div>
        </div>

        {/* Track Offerings */}
        <div className="flex items-start gap-2">
          <Layers className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gray-400" />
          <div>
            <div className="text-[11px] font-medium text-gray-500">
              Tracks &amp; Capacity
            </div>
            <div className="text-xs font-medium text-gray-900">
              {cohort.tracksCount} tracks ({cohort.totalCapacity} seats)
            </div>
          </div>
        </div>
      </div>

      {/* Calendar & Launch Gate Status */}
      <div className="mt-4 rounded-lg bg-gray-50/80 p-3 text-xs">
        {cohort.approvedCalendar ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-gray-700">
              <Calendar className="h-3.5 w-3.5 text-emerald-600" />
              <span>
                Starts:{" "}
                <strong className="font-semibold text-gray-900">
                  {cohort.approvedCalendar.startDate}
                </strong>
              </span>
              <span className="text-gray-400">
                ({cohort.approvedCalendar.timezone})
              </span>
            </div>

            {cohort.approvedCalendar.pausesCount > 0 && (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700">
                <Clock className="h-3 w-3" />
                {cohort.approvedCalendar.pausesCount} pause(s) scheduled
              </span>
            )}
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-gray-500">
              <Calendar className="h-3.5 w-3.5 text-gray-400" />
              No approved calendar yet (Draft only)
            </span>

            {!cohort.isD03Resolved && (
              <span className="inline-flex items-center gap-1 rounded bg-amber-100/80 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                <AlertTriangle className="h-3 w-3 text-amber-600" />
                D03 Timezone Open
              </span>
            )}
          </div>
        )}
      </div>

      {/* Footer / Manage CTA */}
      <div className="mt-4 flex items-center justify-between border-t border-gray-100 pt-3">
        <span className="text-[11px] text-gray-400">
          Created:{" "}
          {new Date(cohort.createdAt).toLocaleDateString("en-IN", {
            timeZone: "Asia/Kolkata",
          })}
        </span>

        <Link
          href={`/settings/cohorts/${cohort.id}`}
          className="inline-flex items-center gap-1 text-xs font-semibold text-purple-700 hover:text-purple-900"
        >
          <span>Manage Cohort &amp; Schedule</span>
          <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
        </Link>
      </div>
    </div>
  );
}
