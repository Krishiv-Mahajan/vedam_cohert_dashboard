"use client";

import React, { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, Clock } from "lucide-react";
import { triageBlocker } from "../actions/manage-blockers";
import type { MentorPodBlockersData, BlockerStatus } from "../types/blockers";

interface MentorBlockersWorkspaceProps {
  data: MentorPodBlockersData;
}

const STATUS_BADGE: Record<BlockerStatus, string> = {
  open: "bg-amber-50 text-amber-800 ring-1 ring-amber-200/80 ring-inset",
  in_progress:
    "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200/80 ring-inset",
  escalated: "bg-rose-50 text-rose-700 ring-1 ring-rose-200/80 ring-inset",
  resolved:
    "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80 ring-inset",
  closed: "bg-slate-100 text-slate-600 ring-1 ring-slate-200/80 ring-inset",
};

export function MentorBlockersWorkspace({
  data,
}: MentorBlockersWorkspaceProps) {
  const router = useRouter();
  const [podFilter, setPodFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [nextActionById, setNextActionById] = useState<Record<string, string>>(
    {},
  );
  const [noteById, setNoteById] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const filteredBlockers = useMemo(() => {
    return data.blockers.filter((b) => {
      if (podFilter !== "all" && b.podId !== podFilter) return false;
      if (statusFilter !== "all" && b.status !== statusFilter) return false;
      return true;
    });
  }, [data.blockers, podFilter, statusFilter]);

  const handleTriage = async (
    blockerId: string,
    status: "in_progress" | "resolved" | "escalated",
  ) => {
    setError(null);
    setSuccess(null);
    setLoading(true);

    const res = await triageBlocker({
      blockerId,
      status,
      nextAction: nextActionById[blockerId],
      note: noteById[blockerId],
    });

    setLoading(false);
    if (!res.success) {
      setError(res.error || "Failed to update blocker.");
      return;
    }

    setNoteById((prev) => ({ ...prev, [blockerId]: "" }));
    setSuccess(res.message || "Blocker updated.");
    router.refresh();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Pod Blocker Triage
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Review, record next actions, resolve, or escalate blockers strictly
          for pods you supervise.
        </p>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <p className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
            Supervised Pods
          </p>
          <p className="mt-2 text-3xl font-bold text-slate-900">
            {data.pods.length}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <p className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
            Open / In Progress
          </p>
          <p className="mt-2 text-3xl font-bold text-amber-600">
            {
              data.blockers.filter(
                (b) => b.status === "open" || b.status === "in_progress",
              ).length
            }
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <p className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
            Escalated
          </p>
          <p className="mt-2 text-3xl font-bold text-rose-600">
            {data.blockers.filter((b) => b.status === "escalated").length}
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

      {/* Filter Bar & List */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <select
            value={podFilter}
            onChange={(e) => setPodFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 focus:outline-hidden"
          >
            <option value="all">All Supervised Pods</option>
            {data.pods.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.trackName})
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 focus:outline-hidden"
          >
            <option value="all">All Statuses</option>
            <option value="open">Open</option>
            <option value="in_progress">In Progress</option>
            <option value="escalated">Escalated</option>
            <option value="resolved">Resolved</option>
            <option value="closed">Closed</option>
          </select>
        </div>

        <div className="mt-4 space-y-4">
          {filteredBlockers.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-500">
              No blockers found for your supervised pods.
            </div>
          ) : (
            filteredBlockers.map((blocker) => (
              <div
                key={blocker.id}
                className="rounded-xl border border-slate-200/80 bg-slate-50/40 p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-slate-200/70 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                        {blocker.podName}
                      </span>
                      <h3 className="text-sm font-bold text-slate-900">
                        {blocker.title}
                      </h3>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${STATUS_BADGE[blocker.status]}`}
                      >
                        {blocker.status.replace("_", " ")}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500">
                      Learner: {blocker.learnerName} •{" "}
                      {new Date(blocker.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                </div>

                {blocker.description && (
                  <p className="mt-2 text-xs whitespace-pre-wrap text-slate-700">
                    {blocker.description}
                  </p>
                )}

                {blocker.status !== "closed" && (
                  <div className="mt-4 space-y-2.5 border-t border-slate-200/70 pt-3">
                    <input
                      type="text"
                      value={
                        nextActionById[blocker.id] ?? blocker.nextAction ?? ""
                      }
                      onChange={(e) =>
                        setNextActionById((prev) => ({
                          ...prev,
                          [blocker.id]: e.target.value,
                        }))
                      }
                      placeholder="Record next action for the learner..."
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:outline-hidden"
                    />
                    <input
                      type="text"
                      value={noteById[blocker.id] || ""}
                      onChange={(e) =>
                        setNoteById((prev) => ({
                          ...prev,
                          [blocker.id]: e.target.value,
                        }))
                      }
                      placeholder="Optional resolution or escalation note..."
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:outline-hidden"
                    />
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => handleTriage(blocker.id, "in_progress")}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
                      >
                        <Clock className="h-3.5 w-3.5" />
                        In Progress
                      </button>
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => handleTriage(blocker.id, "resolved")}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Mark Resolved
                      </button>
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => handleTriage(blocker.id, "escalated")}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                      >
                        <AlertTriangle className="h-3.5 w-3.5" />
                        Escalate
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
