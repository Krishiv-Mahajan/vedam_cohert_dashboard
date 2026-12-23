"use client";

import React from "react";
import Link from "next/link";
import {
  FileSpreadsheet,
  Calendar,
  Layers,
  BookOpen,
  ArrowRight,
  User,
  CheckCircle2,
  AlertTriangle,
  Clock,
} from "lucide-react";
import type { ImportJobItem } from "../types/imports";
import { ImportStatusBadge } from "./import-status-badge";

interface ImportJobCardProps {
  job: ImportJobItem;
}

export function ImportJobCard({ job }: ImportJobCardProps) {
  const getImportTypeIcon = () => {
    switch (job.importType) {
      case "cohort_days":
        return <Calendar className="h-4 w-4 text-purple-600" />;
      case "phases":
        return <Layers className="h-4 w-4 text-blue-600" />;
      case "sessions":
        return <BookOpen className="h-4 w-4 text-indigo-600" />;
      default:
        return <FileSpreadsheet className="h-4 w-4 text-muted-foreground" />;
    }
  };

  const getImportTypeLabel = () => {
    switch (job.importType) {
      case "cohort_days":
        return "Cohort 180-Day Plan";
      case "phases":
        return "Curriculum Phases";
      case "sessions":
        return "Session Schedule";
      case "missions":
        return "Practical Missions";
      case "speakers":
        return "Guest Speakers";
      case "admissions_roster":
        return "Approved Student Roster";
      case "inventory_plan":
        return "Merchandise / Stock Plan";
      case "budget":
        return "Financial Budget Lines";
      default:
        return job.importType;
    }
  };

  const p = job.preview;

  return (
    <div className="group relative rounded-xl border border-border bg-card p-5 shadow-xs transition-all hover:border-purple-200 hover:shadow-md">
      {/* Top Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            {getImportTypeIcon()}
            <span className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
              {getImportTypeLabel()}
            </span>
            {job.cohortCode && (
              <>
                <span className="text-zinc-300">•</span>
                <span className="font-mono text-xs font-medium text-purple-700">
                  {job.cohortCode}
                </span>
              </>
            )}
          </div>
          <h3 className="mt-1 text-base font-semibold text-foreground group-hover:text-purple-900">
            {job.sourceReference}
          </h3>
        </div>
        <ImportStatusBadge status={job.status} />
      </div>

      {/* Preview Metrics Chips */}
      {p && (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-md bg-zinc-100 px-2 py-0.5 font-medium text-muted-foreground">
            Total: {p.totalRows}
          </span>
          {p.additions > 0 && (
            <span className="rounded-md bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700">
              +{p.additions} new
            </span>
          )}
          {p.updates > 0 && (
            <span className="rounded-md bg-amber-50 px-2 py-0.5 font-medium text-amber-700">
              ~{p.updates} updates
            </span>
          )}
          {p.conflicts > 0 && (
            <span className="flex items-center gap-1 rounded-md bg-rose-50 px-2 py-0.5 font-medium text-rose-700">
              <AlertTriangle className="h-3 w-3" />
              {p.conflicts} conflicts
            </span>
          )}
        </div>
      )}

      {/* Actors & Dates */}
      <div className="mt-4 grid grid-cols-2 gap-3 border-t border-zinc-100 pt-3 text-xs text-muted-foreground sm:grid-cols-3">
        <div className="flex items-center gap-1.5">
          <User className="h-3.5 w-3.5 text-zinc-400" />
          <span className="truncate">By: {job.requesterName}</span>
        </div>

        {job.approverName ? (
          <div className="flex items-center gap-1.5 text-emerald-700">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
            <span className="truncate">Approved: {job.approverName}</span>
          </div>
        ) : (
          <div className="flex items-center gap-1.5 text-zinc-400">
            <Clock className="h-3.5 w-3.5" />
            <span>Pending 2nd approval</span>
          </div>
        )}

        <div className="col-span-2 flex items-center justify-end sm:col-span-1">
          <Link
            href={`/settings/imports/${job.id}`}
            className="inline-flex items-center gap-1 font-medium text-purple-700 group-hover:underline hover:text-purple-900"
          >
            <span>Inspect / Reconcile</span>
            <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}
