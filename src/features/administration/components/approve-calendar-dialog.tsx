"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Loader2,
  X,
  ShieldAlert,
} from "lucide-react";
import { approveCohortCalendar } from "../actions/approve-cohort-calendar";

interface ApproveCalendarDialogProps {
  calendarVersionId: string;
  versionNumber: number;
  draftedBy: string;
  currentUserId?: string | null;
  isGovernance: boolean;
  isD03Resolved: boolean;
  daysCount: number;
  plannedDays: number;
}

export function ApproveCalendarDialog({
  calendarVersionId,
  versionNumber,
  draftedBy,
  currentUserId,
  isGovernance,
  isD03Resolved,
  daysCount,
  plannedDays,
}: ApproveCalendarDialogProps) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isDrafter = Boolean(currentUserId && currentUserId === draftedBy);
  const isDaysIncomplete = daysCount !== plannedDays;
  const canApprove =
    isGovernance && !isDrafter && isD03Resolved && !isDaysIncomplete;

  const handleApprove = async () => {
    setIsSubmitting(true);
    setError(null);

    const res = await approveCohortCalendar({ calendarVersionId });
    setIsSubmitting(false);

    if (!res.success) {
      setError(res.error ?? "Failed to approve calendar version.");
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
        className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-emerald-50 px-2 py-1 text-[11px] font-medium text-emerald-800 transition-colors hover:bg-emerald-100"
      >
        <CheckCircle2 className="h-3 w-3 text-emerald-600" />
        <span>Approve Calendar</span>
      </button>

      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div
            className="w-full max-w-md rounded-2xl bg-card p-6 shadow-xl"
            role="dialog"
            aria-modal="true"
          >
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h3 className="text-base font-bold text-foreground">
                  Approve Calendar Version v{versionNumber}
                </h3>
                <p className="text-xs text-muted-foreground">
                  Formally publishes this calendar and supersedes prior
                  versions.
                </p>
              </div>
              <button
                onClick={() => setIsOpen(false)}
                className="rounded-lg p-1 text-muted-foreground hover:bg-gray-100 hover:text-muted-foreground"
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

            {/* Verification Gates & Alerts */}
            <div className="mt-4 space-y-3">
              {/* Separation of Duties */}
              {isDrafter && (
                <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <div>
                    <span className="font-semibold">
                      Separation of Duties Conflict:
                    </span>{" "}
                    You drafted this calendar version. Under governance policy,
                    the drafter cannot approve their own calendar. Another
                    unconflicted Governance officer must review and approve it.
                  </div>
                </div>
              )}

              {/* D03 Gate */}
              {!isD03Resolved && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <div>
                    <span className="font-semibold">
                      Launch Decision D03 Unresolved:
                    </span>{" "}
                    The programme operational timezone decision (D03) is open.
                    Calendar approval is blocked until Governance resolves D03
                    in the Policy Desk.
                  </div>
                </div>
              )}

              {/* Schedule Completeness */}
              {isDaysIncomplete && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <div>
                    <span className="font-semibold">Schedule Incomplete:</span>{" "}
                    This cohort plan requires {plannedDays} configured days, but
                    only {daysCount} days exist in <code>cohort_days</code>. Day
                    mappings must be complete before launch approval.
                  </div>
                </div>
              )}

              {!isDrafter && isD03Resolved && !isDaysIncomplete && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-900">
                  <div className="flex items-center gap-2 font-medium">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    <span>
                      All governance and separation-of-duty prerequisites
                      satisfied.
                    </span>
                  </div>
                  <p className="mt-1 text-emerald-800">
                    Approving this version will mark it as the active,
                    authoritative calendar for this cohort and write an
                    immutable audit event.
                  </p>
                </div>
              )}
            </div>

            <div className="mt-6 flex items-center justify-end gap-2 border-t border-border pt-3">
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!canApprove || isSubmitting}
                onClick={handleApprove}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-40"
              >
                {isSubmitting && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                )}
                <span>Confirm &amp; Approve</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
