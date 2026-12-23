"use client";

import React, { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import { ShieldAlert, Lock, CalendarClock, UserCheck } from "lucide-react";
import {
  assignSupportCaseAction,
  updateSupportCaseStatus,
  postWelfareCaseNote,
  grantSupportAccommodation,
} from "../actions/manage-support";
import type {
  SupportDeskData,
  SupportCaseStatus,
  CaseNoteVisibility,
} from "../types/support";

interface SupportDeskWorkspaceProps {
  data: SupportDeskData;
}

export function SupportDeskWorkspace({ data }: SupportDeskWorkspaceProps) {
  const router = useRouter();
  const [kindFilter, setKindFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  // Note & accommodation per-case state
  const [noteBodyById, setNoteBodyById] = useState<Record<string, string>>({});
  const [noteVisById, setNoteVisById] = useState<
    Record<string, CaseNoteVisibility>
  >({});
  const [outcomeById, setOutcomeById] = useState<Record<string, string>>({});

  // Deadline extension modal state
  const [extCaseId, setExtCaseId] = useState<string | null>(null);
  const [extMembershipId, setExtMembershipId] = useState<string>("");
  const [extMissionId, setExtMissionId] = useState<string>(
    data.missions[0]?.id || "",
  );
  const [extDueAt, setExtDueAt] = useState<string>("");
  const [extVisibleReason, setExtVisibleReason] =
    useState<string>("Approved extension");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const filteredCases = useMemo(() => {
    return data.cases.filter((c) => {
      if (kindFilter !== "all" && c.kind !== kindFilter) return false;
      if (statusFilter !== "all" && c.status !== statusFilter) return false;
      return true;
    });
  }, [data.cases, kindFilter, statusFilter]);

  const handleAssignToMe = async (caseId: string) => {
    setError(null);
    setSuccess(null);
    setLoading(true);
    const res = await assignSupportCaseAction(
      caseId,
      "Claimed by welfare officer for confidential review",
    );
    setLoading(false);
    if (!res.success) {
      setError(res.error || "Could not assign case.");
      return;
    }
    setSuccess(res.message || "Case assigned.");
    router.refresh();
  };

  const handleStatusChange = async (
    caseId: string,
    status: SupportCaseStatus,
  ) => {
    setError(null);
    setSuccess(null);
    setLoading(true);
    const res = await updateSupportCaseStatus(
      caseId,
      status,
      outcomeById[caseId],
    );
    setLoading(false);
    if (!res.success) {
      setError(res.error || "Could not update status.");
      return;
    }
    setSuccess(res.message || "Status updated.");
    router.refresh();
  };

  const handlePostNote = async (caseId: string) => {
    const body = noteBodyById[caseId]?.trim() || "";
    if (!body) return;
    const visibility = noteVisById[caseId] || "internal";

    setError(null);
    setSuccess(null);
    setLoading(true);
    const res = await postWelfareCaseNote(caseId, body, visibility);
    setLoading(false);

    if (!res.success) {
      setError(res.error || "Could not post note.");
      return;
    }
    setNoteBodyById((prev) => ({ ...prev, [caseId]: "" }));
    setSuccess(res.message || "Note added.");
    router.refresh();
  };

  const handleGrantExtension = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!extCaseId || !extMembershipId || !extMissionId || !extDueAt) return;

    setError(null);
    setSuccess(null);
    setLoading(true);

    const res = await grantSupportAccommodation({
      caseId: extCaseId,
      membershipId: extMembershipId,
      missionId: extMissionId,
      extendedDueAt: extDueAt,
      visibleReason: extVisibleReason,
    });

    setLoading(false);
    if (!res.success) {
      setError(res.error || "Could not grant deadline extension.");
      return;
    }

    setExtCaseId(null);
    setExtDueAt("");
    setExtVisibleReason("Approved extension");
    setSuccess(res.message || "Deadline accommodation granted.");
    router.refresh();
  };

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Confidential Support &amp; Welfare Desk
          </h1>
          <span className="rounded-md bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-700">
            W14
          </span>
        </div>
        <p className="mt-1 text-sm text-slate-500">
          Review confidential welfare requests, record W14-restricted internal
          notes, and grant clean deadline accommodations without exposing
          confidential text to learning pages.
        </p>
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <p className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
            Open Cases
          </p>
          <p className="mt-2 text-3xl font-bold text-amber-600">
            {data.cases.filter((c) => c.status === "open").length}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <p className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
            Assigned / In Review
          </p>
          <p className="mt-2 text-3xl font-bold text-indigo-600">
            {
              data.cases.filter(
                (c) =>
                  c.status === "assigned" ||
                  c.status === "in_progress" ||
                  c.status === "awaiting_requester",
              ).length
            }
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <p className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
            Resolved / Closed
          </p>
          <p className="mt-2 text-3xl font-bold text-emerald-600">
            {
              data.cases.filter(
                (c) => c.status === "resolved" || c.status === "closed",
              ).length
            }
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
          {error}
        </div>
      )}
      {success && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-800">
          {success}
        </div>
      )}

      {/* Cases Queue */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
            <ShieldAlert className="h-4 w-4 text-rose-600" />
            <span>Confidential Case Queue ({filteredCases.length})</span>
          </div>
          <div className="flex flex-wrap gap-2">
            <select
              value={kindFilter}
              onChange={(e) => setKindFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 focus:outline-hidden"
            >
              <option value="all">All Categories</option>
              <option value="confidential_support">Confidential Support</option>
              <option value="accommodation">Accommodation</option>
              <option value="technical_help">Technical Help</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 focus:outline-hidden"
            >
              <option value="all">All Statuses</option>
              <option value="open">Open</option>
              <option value="assigned">Assigned</option>
              <option value="in_progress">In Progress</option>
              <option value="awaiting_requester">Awaiting Requester</option>
              <option value="resolved">Resolved</option>
              <option value="closed">Closed</option>
            </select>
          </div>
        </div>

        <div className="mt-4 space-y-4">
          {filteredCases.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-500">
              No confidential support cases match the selected filters.
            </div>
          ) : (
            filteredCases.map((c) => {
              const isAssignedToMe =
                c.activeAssignee?.assigneeId === data.userId;
              return (
                <div
                  key={c.id}
                  className="rounded-xl border border-slate-200/80 bg-slate-50/40 p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-700 uppercase">
                          {c.kind.replace("_", " ")}
                        </span>
                        <span className="rounded-full bg-slate-200/70 px-2 py-0.5 text-[10px] font-semibold text-slate-700 uppercase">
                          {c.status.replace("_", " ")}
                        </span>
                        <h3 className="text-sm font-bold text-slate-900">
                          {c.details?.summary ||
                            "Confidential Case (Assign to unlock content)"}
                        </h3>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-500">
                        Requester: {c.requesterName} • Opened{" "}
                        {new Date(c.createdAt).toLocaleDateString()}
                        {c.activeAssignee
                          ? ` • Assigned to ${c.activeAssignee.assigneeName}`
                          : " • Unassigned"}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {!isAssignedToMe && (
                        <button
                          type="button"
                          disabled={loading}
                          onClick={() => handleAssignToMe(c.id)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                        >
                          <UserCheck className="h-3.5 w-3.5" />
                          Take Ownership
                        </button>
                      )}
                      {isAssignedToMe && c.membershipId && (
                        <button
                          type="button"
                          onClick={() => {
                            setExtCaseId(c.id);
                            setExtMembershipId(c.membershipId || "");
                          }}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                        >
                          <CalendarClock className="h-3.5 w-3.5" />
                          Grant Extension
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Restricted Case Content */}
                  {c.details ? (
                    <div className="mt-3 rounded-lg border border-slate-200/80 bg-white p-3 text-xs text-slate-700">
                      <p className="whitespace-pre-wrap">
                        {c.details.description || "No additional details."}
                      </p>
                      {c.details.contactPreference && (
                        <p className="mt-2 text-[11px] text-slate-500">
                          <span className="font-semibold">
                            Contact Preference:
                          </span>{" "}
                          {c.details.contactPreference}
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="mt-3 flex items-center gap-2 rounded-lg border border-amber-200/70 bg-amber-50/50 p-3 text-xs text-amber-900">
                      <Lock className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        Case content is protected by RLS. Click &quot;Take
                        Ownership&quot; to record an audited assignment and
                        unlock details.
                      </span>
                    </div>
                  )}

                  {/* Case Actions & Notes (Only when assigned) */}
                  {isAssignedToMe && (
                    <div className="mt-4 space-y-3 border-t border-slate-200/70 pt-3">
                      {/* Notes history */}
                      {c.notes.length > 0 && (
                        <div className="space-y-2">
                          {c.notes.map((n) => (
                            <div
                              key={n.id}
                              className={`rounded-lg p-2.5 text-xs ring-1 ${
                                n.visibility === "internal"
                                  ? "bg-rose-50/40 ring-rose-200/70"
                                  : "bg-white ring-slate-200/60"
                              }`}
                            >
                              <div className="flex items-center justify-between text-[11px]">
                                <span className="font-semibold text-slate-800">
                                  {n.authorName}
                                </span>
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                    n.visibility === "internal"
                                      ? "bg-rose-100 text-rose-700"
                                      : "bg-indigo-50 text-indigo-700"
                                  }`}
                                >
                                  {n.visibility === "internal"
                                    ? "Internal W14 Only"
                                    : "Shared with Learner"}
                                </span>
                              </div>
                              <p className="mt-1 whitespace-pre-wrap text-slate-700">
                                {n.body}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Add note */}
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <select
                          value={noteVisById[c.id] || "internal"}
                          onChange={(e) =>
                            setNoteVisById((prev) => ({
                              ...prev,
                              [c.id]: e.target.value as CaseNoteVisibility,
                            }))
                          }
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:outline-hidden"
                        >
                          <option value="internal">Internal W14 Note</option>
                          <option value="requester_visible">
                            Safe Learner Update
                          </option>
                        </select>
                        <input
                          type="text"
                          value={noteBodyById[c.id] || ""}
                          onChange={(e) =>
                            setNoteBodyById((prev) => ({
                              ...prev,
                              [c.id]: e.target.value,
                            }))
                          }
                          placeholder="Append internal welfare note or safe status update..."
                          className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:outline-hidden"
                        />
                        <button
                          type="button"
                          disabled={loading}
                          onClick={() => handlePostNote(c.id)}
                          className="cursor-pointer rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                        >
                          Add Note
                        </button>
                      </div>

                      {/* Outcome & Status Controls */}
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                        <input
                          type="text"
                          value={outcomeById[c.id] ?? c.outcome ?? ""}
                          onChange={(e) =>
                            setOutcomeById((prev) => ({
                              ...prev,
                              [c.id]: e.target.value,
                            }))
                          }
                          placeholder="Safe outcome summary visible to learner..."
                          className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:outline-hidden"
                        />
                        <div className="flex flex-wrap gap-1.5">
                          {(
                            [
                              ["in_progress", "In Review"],
                              ["awaiting_requester", "Await Reply"],
                              ["resolved", "Resolve"],
                              ["closed", "Close"],
                            ] as const
                          ).map(([st, label]) => (
                            <button
                              key={st}
                              type="button"
                              disabled={loading}
                              onClick={() => handleStatusChange(c.id, st)}
                              className="cursor-pointer rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Grant Clean Deadline Extension Modal */}
      {extCaseId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 className="text-base font-bold text-slate-900">
              Grant Deadline Accommodation
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Writes a clean `deadline_extensions` record. Confidential welfare
              notes are never exposed on mission pages.
            </p>

            <form onSubmit={handleGrantExtension} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Target Mission <span className="text-rose-500">*</span>
                </label>
                <select
                  value={extMissionId}
                  onChange={(e) => setExtMissionId(e.target.value)}
                  required
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-hidden"
                >
                  {data.missions.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.code} — {m.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Adjusted Due Date &amp; Time{" "}
                  <span className="text-rose-500">*</span>
                </label>
                <input
                  type="datetime-local"
                  value={extDueAt}
                  onChange={(e) => setExtDueAt(e.target.value)}
                  required
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Clean Visible Reason (Shown to Learner){" "}
                  <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={extVisibleReason}
                  onChange={(e) => setExtVisibleReason(e.target.value)}
                  maxLength={300}
                  required
                  placeholder="Approved extension"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-hidden"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setExtCaseId(null)}
                  className="cursor-pointer rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="cursor-pointer rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {loading ? "Granting..." : "Grant Accommodation"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
