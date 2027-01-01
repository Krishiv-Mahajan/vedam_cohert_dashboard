"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Calendar,
  Layers,
  BookOpen,
  FileSpreadsheet,
  CheckCircle2,
  User,
  ShieldAlert,
  Hash,
  Search,
} from "lucide-react";
import type { ImportJobDetail } from "../types/imports";
import {
  ImportStatusBadge,
  ImportActionBadge,
  ImportRowStatusBadge,
} from "./import-status-badge";
import { ApproveImportDialog } from "./approve-import-dialog";
import { ExecuteImportDialog } from "./execute-import-dialog";
import { CancelImportDialog } from "./cancel-import-dialog";

export interface EligibleImportApprover {
  userId: string;
  displayName: string;
  role: string;
}

interface ImportDetailViewProps {
  detail: ImportJobDetail;
  eligibleApprovers?: EligibleImportApprover[];
}

function getRequiredApproverRoleText(importType: string): string {
  if (importType === "admissions_roster") {
    return "governance (global)";
  }
  if (importType === "budget") {
    return "governance or finance lead";
  }
  return "governance, curriculum lead, rewards custodian, or finance lead";
}

export function ImportDetailView({
  detail,
  eligibleApprovers = [],
}: ImportDetailViewProps) {
  const { job, rows, canApprove, canExecute, canCancel, currentUserId } =
    detail;
  const isRequester = currentUserId === job.requestedBy;

  const [searchQuery, setSearchQuery] = useState("");
  const [actionFilter, setActionFilter] = useState<string>("all");
  const [expandedRow, setExpandedRow] = useState<number | null>(null);

  const getImportTypeIcon = () => {
    switch (job.importType) {
      case "cohort_days":
        return <Calendar className="h-5 w-5 text-purple-600" />;
      case "phases":
        return <Layers className="h-5 w-5 text-blue-600" />;
      case "sessions":
        return <BookOpen className="h-5 w-5 text-indigo-600" />;
      default:
        return <FileSpreadsheet className="h-5 w-5 text-muted-foreground" />;
    }
  };

  const getImportTypeLabel = () => {
    switch (job.importType) {
      case "cohort_days":
        return "Cohort 180-Day Curriculum Plan";
      case "phases":
        return "Curriculum Phases";
      case "sessions":
        return "Session Schedule (S01, S02...)";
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

  const filteredRows = rows.filter((r) => {
    const matchesSearch =
      searchQuery === "" ||
      (r.sourceKey &&
        r.sourceKey.toLowerCase().includes(searchQuery.toLowerCase())) ||
      JSON.stringify(r.payload)
        .toLowerCase()
        .includes(searchQuery.toLowerCase()) ||
      String(r.rowNumber).includes(searchQuery);

    const matchesAction = actionFilter === "all" || r.action === actionFilter;

    return matchesSearch && matchesAction;
  });

  const p = job.preview;

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Link
          href="/settings/imports"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to All Imports (A06)</span>
        </Link>

        {/* Action Toolbar */}
        <div className="flex flex-wrap items-center gap-2">
          {canCancel && (
            <CancelImportDialog
              jobId={job.id}
              sourceReference={job.sourceReference}
              canCancel={canCancel}
            />
          )}

          {canApprove && (
            <ApproveImportDialog
              jobId={job.id}
              sourceReference={job.sourceReference}
              canApprove={canApprove}
              isRequester={isRequester}
            />
          )}

          {canExecute && (
            <ExecuteImportDialog
              jobId={job.id}
              sourceReference={job.sourceReference}
              totalRows={rows.length}
              canExecute={canExecute}
              status={job.status}
            />
          )}
        </div>
      </div>

      {/* Separation of Duties Banner if user is requester */}
      {isRequester && job.status === "validated" && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <div className="space-y-1.5">
            <div>
              <span className="font-semibold">
                Separation of Duties Required:{" "}
              </span>
              You requested this import job. Under governance standards, a
              second staff member with{" "}
              <strong>{getRequiredApproverRoleText(job.importType)}</strong>{" "}
              authority must audit and approve this job before it can be applied
              to live data.
            </div>
            {eligibleApprovers.length > 0 ? (
              <div>
                <span className="font-semibold">Eligible approvers: </span>
                {eligibleApprovers
                  .map(
                    (approver) =>
                      `${approver.displayName} (${approver.role.replace(/_/g, " ")})`,
                  )
                  .join(", ")}
              </div>
            ) : (
              <div>
                <span className="font-semibold">
                  No other eligible approver found:{" "}
                </span>
                Grant a second staff member{" "}
                <strong>{getRequiredApproverRoleText(job.importType)}</strong>{" "}
                access in Roles &amp; Grants so they can approve this import.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Error Summary if present */}
      {job.errorSummary && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800">
          <span className="font-semibold">Error Summary: </span>
          {job.errorSummary}
        </div>
      )}

      {/* Main Info Card */}
      <div className="rounded-xl border border-border bg-card p-6 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              {getImportTypeIcon()}
              <span className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                {getImportTypeLabel()}
              </span>
              {job.cohortCode && (
                <>
                  <span className="text-zinc-300">•</span>
                  <span className="font-mono text-xs font-semibold text-purple-700">
                    Cohort: {job.cohortCode} ({job.cohortName})
                  </span>
                </>
              )}
            </div>
            <h1 className="mt-2 text-xl font-bold text-foreground">
              {job.sourceReference}
            </h1>
          </div>
          <ImportStatusBadge
            status={job.status}
            className="px-3 py-1 text-sm"
          />
        </div>

        {/* Checksum and Provenance */}
        <div className="mt-6 grid grid-cols-1 gap-4 border-t border-zinc-100 pt-5 sm:grid-cols-3">
          <div className="space-y-1">
            <span className="flex items-center gap-1 text-xs text-muted-foreground">
              <User className="h-3.5 w-3.5" />
              Requested By
            </span>
            <div className="text-xs font-medium text-foreground">
              {job.requesterName}{" "}
              <span className="font-mono text-[11px] text-muted-foreground">
                #{job.requestedBy.slice(0, 8)}
              </span>
            </div>
            <div className="text-[11px] text-zinc-400">
              {new Date(job.createdAt).toLocaleString()}
            </div>
          </div>

          <div className="space-y-1">
            <span className="flex items-center gap-1 text-xs text-muted-foreground">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Approved By
            </span>
            <div className="text-xs font-medium text-foreground">
              {job.approverName ? (
                <>
                  {job.approverName}{" "}
                  {job.approvedBy && (
                    <span className="font-mono text-[11px] text-muted-foreground">
                      #{job.approvedBy.slice(0, 8)}
                    </span>
                  )}
                </>
              ) : (
                <span className="text-zinc-400 italic">Pending approval</span>
              )}
            </div>
            {job.approvedAt && (
              <div className="text-[11px] text-zinc-400">
                {new Date(job.approvedAt).toLocaleString()}
              </div>
            )}
          </div>

          <div className="space-y-1">
            <span className="flex items-center gap-1 text-xs text-muted-foreground">
              <Hash className="h-3.5 w-3.5" />
              Content SHA-256
            </span>
            <div
              className="truncate font-mono text-[11px] text-zinc-700"
              title={job.sourceChecksum ?? "None"}
            >
              {job.sourceChecksum ? job.sourceChecksum : "No checksum"}
            </div>
            {job.finishedAt && (
              <div className="text-[11px] font-medium text-emerald-600">
                Executed: {new Date(job.finishedAt).toLocaleString()}
              </div>
            )}
          </div>
        </div>

        {/* Preview Stat Metrics */}
        {p && (
          <div className="mt-6 grid grid-cols-2 gap-3 border-t border-zinc-100 pt-5 sm:grid-cols-5">
            <div className="rounded-lg border border-zinc-100 bg-muted p-3">
              <div className="text-xs text-muted-foreground">Total Rows</div>
              <div className="mt-1 text-lg font-bold text-foreground">
                {p.totalRows}
              </div>
            </div>
            <div className="rounded-lg border border-emerald-100 bg-emerald-50 p-3">
              <div className="text-xs text-emerald-700">Additions</div>
              <div className="mt-1 text-lg font-bold text-emerald-800">
                +{p.additions}
              </div>
            </div>
            <div className="rounded-lg border border-amber-100 bg-amber-50 p-3">
              <div className="text-xs text-amber-700">Updates</div>
              <div className="mt-1 text-lg font-bold text-amber-800">
                ~{p.updates}
              </div>
            </div>
            <div className="rounded-lg border border-zinc-100 bg-muted p-3">
              <div className="text-xs text-muted-foreground">Skips</div>
              <div className="mt-1 text-lg font-bold text-muted-foreground">
                {p.skips}
              </div>
            </div>
            <div className="rounded-lg border border-rose-100 bg-rose-50 p-3">
              <div className="text-xs text-rose-700">Conflicts</div>
              <div className="mt-1 text-lg font-bold text-rose-800">
                {p.conflicts}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Staged Rows Section */}
      <div className="rounded-xl border border-border bg-card p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-100 pb-4">
          <div>
            <h2 className="text-base font-semibold text-foreground">
              Staged Data Rows ({filteredRows.length} of {rows.length})
            </h2>
            <p className="text-xs text-muted-foreground">
              Audit the row-level actions and payload diffs before executing
              live changes.
            </p>
          </div>

          {/* Filters */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="absolute top-2.5 left-2.5 h-3.5 w-3.5 text-zinc-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search rows or keys..."
                className="rounded-lg border border-border py-1.5 pr-3 pl-8 text-xs text-foreground focus:border-purple-600 focus:outline-hidden"
              />
            </div>

            <select
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              className="rounded-lg border border-border px-2.5 py-1.5 text-xs text-foreground focus:border-purple-600 focus:outline-hidden"
            >
              <option value="all">All Actions</option>
              <option value="create">Additions Only (+)</option>
              <option value="update">Updates Only (~)</option>
              <option value="conflict">Conflicts Only (!)</option>
            </select>
          </div>
        </div>

        {/* Table */}
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-muted/50 font-semibold tracking-wider text-muted-foreground uppercase">
                <th className="px-3 py-2.5">#</th>
                <th className="px-3 py-2.5">Key / ID</th>
                <th className="px-3 py-2.5">Planned Action</th>
                <th className="px-3 py-2.5">Execution Status</th>
                <th className="px-3 py-2.5">Target Table</th>
                <th className="px-3 py-2.5 text-right">Payload</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {filteredRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="py-8 text-center text-zinc-400 italic"
                  >
                    No staged rows match current filters.
                  </td>
                </tr>
              ) : (
                filteredRows.map((r) => {
                  const isExpanded = expandedRow === r.rowNumber;
                  return (
                    <React.Fragment key={r.id}>
                      <tr className="transition-colors hover:bg-muted/60">
                        <td className="px-3 py-3 font-mono text-zinc-400">
                          {r.rowNumber}
                        </td>
                        <td className="px-3 py-3 font-mono font-medium text-foreground">
                          {r.sourceKey ?? "—"}
                        </td>
                        <td className="px-3 py-3">
                          <ImportActionBadge action={r.action} />
                        </td>
                        <td className="px-3 py-3">
                          <ImportRowStatusBadge status={r.status} />
                          {r.error && (
                            <p className="mt-1 max-w-xs text-[11px] text-rose-700">
                              {r.error}
                            </p>
                          )}
                        </td>
                        <td className="px-3 py-3 font-mono text-muted-foreground">
                          {r.targetTable ?? "—"}
                        </td>
                        <td className="px-3 py-3 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedRow(isExpanded ? null : r.rowNumber)
                            }
                            className="font-medium text-purple-700 hover:text-purple-900 hover:underline"
                          >
                            {isExpanded ? "Hide JSON" : "View JSON"}
                          </button>
                        </td>
                      </tr>

                      {/* Expanded JSON & error */}
                      {isExpanded && (
                        <tr className="bg-muted/80">
                          <td colSpan={6} className="p-4">
                            {r.error && (
                              <div className="mb-2 font-medium text-rose-700">
                                Error: {r.error}
                              </div>
                            )}
                            <pre className="max-h-48 overflow-x-auto rounded-lg bg-zinc-900 p-3 font-mono text-[11px] text-zinc-100">
                              {JSON.stringify(r.payload, null, 2)}
                            </pre>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
