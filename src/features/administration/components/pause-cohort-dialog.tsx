"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Loader2, X, RefreshCw } from "lucide-react";
import { transitionCohortStatus } from "../actions/transition-cohort-status";
import type { CohortStatus } from "../types/cohorts";

interface PauseCohortDialogProps {
  cohortId: string;
  currentStatus: CohortStatus;
  isGovernance: boolean;
  hasApprovedCalendar: boolean;
  isD03Resolved: boolean;
}

export function PauseCohortDialog({
  cohortId,
  currentStatus,
  isGovernance,
  hasApprovedCalendar,
  isD03Resolved,
}: PauseCohortDialogProps) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [targetStatus, setTargetStatus] = useState<CohortStatus>(
    currentStatus === "active" ? "paused" : "active",
  );
  const [reason, setReason] = useState("");

  const handleTransition = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError(null);

    const res = await transitionCohortStatus({
      cohortId,
      targetStatus,
      reason: reason.trim() || undefined,
    });

    setIsSubmitting(false);

    if (!res.success) {
      setError(res.error ?? "Failed to update cohort status.");
      return;
    }

    setIsOpen(false);
    router.refresh();
  };

  if (!isGovernance) return null;

  return (
    <>
      <button
        onClick={() => setIsOpen(true)}
        className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 shadow-xs transition-colors hover:bg-gray-50"
      >
        <RefreshCw className="h-3.5 w-3.5 text-gray-500" />
        <span>Update Status</span>
      </button>

      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
            role="dialog"
            aria-modal="true"
          >
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-gray-900">
                  Cohort Lifecycle Status Transition
                </h3>
                <p className="text-xs text-gray-500">
                  Current status: <strong>{currentStatus}</strong>
                </p>
              </div>
              <button
                onClick={() => setIsOpen(false)}
                className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {error && (
              <div className="mt-4 flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleTransition} className="mt-4 space-y-4">
              {/* Target Status */}
              <div>
                <label className="block text-xs font-semibold text-gray-700">
                  Target Status <span className="text-rose-500">*</span>
                </label>
                <select
                  value={targetStatus}
                  onChange={(e) =>
                    setTargetStatus(e.target.value as CohortStatus)
                  }
                  className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs text-gray-900 focus:border-purple-600 focus:outline-hidden"
                >
                  <option value="draft">Draft (Planning)</option>
                  <option value="scheduled">Scheduled (Pre-Launch)</option>
                  <option value="active">Active (In Session)</option>
                  <option value="paused">Paused (Interim Break)</option>
                  <option value="completed">Completed (Concluded)</option>
                  <option value="archived">Archived</option>
                </select>
              </div>

              {/* Lifecycle Notice */}
              {targetStatus === "paused" && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  <span className="font-semibold">
                    F30 Continuity Guarantee:
                  </span>{" "}
                  Pausing a cohort does not erase any learner submissions,
                  milestone evidence, or earned contribution XP/VC balances. It
                  freezes daily progression and produces revised schedule dates.
                </div>
              )}

              {["scheduled", "active", "paused", "completed"].includes(
                targetStatus,
              ) &&
                (!hasApprovedCalendar || !isD03Resolved) && (
                  <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900">
                    <span className="font-semibold">
                      Prerequisites Required:
                    </span>{" "}
                    Transitioning to <strong>{targetStatus}</strong> requires an
                    approved calendar version and resolved launch decision D03.
                  </div>
                )}

              {/* Reason */}
              <div>
                <label className="block text-xs font-semibold text-gray-700">
                  Transition Reason / Governance Reference
                </label>
                <textarea
                  rows={2}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. Approved launch date, unforeseen institution shutdown..."
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-1.5 text-xs text-gray-900 focus:border-purple-600 focus:outline-hidden"
                />
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-gray-100 pt-3">
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-purple-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-purple-800 disabled:opacity-50"
                >
                  {isSubmitting && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  <span>Confirm Status</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
