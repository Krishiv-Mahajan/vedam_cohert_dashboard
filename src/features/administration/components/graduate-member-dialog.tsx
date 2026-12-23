"use client";

import React, { useState, useEffect } from "react";
import {
  X,
  GraduationCap,
  Calendar,
  AlertTriangle,
  Loader2,
  CheckCircle2,
  ShieldAlert,
  Info,
} from "lucide-react";
import type { CohortMemberItem } from "../queries/get-cohort-members";
import { completeGraduation } from "../actions/complete-graduation";

interface GraduateMemberDialogProps {
  member: Pick<
    CohortMemberItem,
    "id" | "fullName" | "displayName" | "academicYear" | "status"
  > | null;
  assessmentTitle?: string;
  cohortId: string;
  cohortCode: string;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  isD12Resolved?: boolean;
}

export function GraduateMemberDialog({
  member,
  cohortId,
  cohortCode,
  assessmentTitle,
  isOpen,
  onClose,
  onSuccess,
  isD12Resolved = false,
}: GraduateMemberDialogProps) {
  const [learningOutcome, setLearningOutcome] = useState("");
  const [handoverDate, setHandoverDate] = useState(
    new Date().toISOString().split("T")[0],
  );
  const [transcriptSummary, setTranscriptSummary] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Lock background/body scrolling while modal is open & restore on close
  useEffect(() => {
    if (!isOpen || !member) return;

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isSubmitting) {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, member, isSubmitting, onClose]);

  if (!isOpen || !member) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!member || !isD12Resolved) return;

    setError(null);
    setIsSubmitting(true);

    try {
      // Ensure ISO timestamp for handover date
      const handoverTimestamp = new Date(
        `${handoverDate}T12:00:00Z`,
      ).toISOString();

      const result = await completeGraduation(
        {
          membershipId: member.id,
          learningOutcome: learningOutcome.trim(),
          handoverCompletedAt: handoverTimestamp,
          transcriptSummary: transcriptSummary.trim() || undefined,
        },
        cohortId,
      );

      if (!result.success) {
        setError(result.error || "Failed to graduate member.");
        setIsSubmitting(false);
        return;
      }

      onSuccess();
      onClose();
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "An unexpected error occurred during graduation.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="graduate-dialog-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) {
          onClose();
        }
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 backdrop-blur-xs sm:p-4"
    >
      <div className="relative flex max-h-[calc(100dvh-1.5rem)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl sm:max-h-[calc(100dvh-2rem)]">
        {/* Header (pinned to top, non-shrinking) */}
        <div className="flex shrink-0 items-center justify-between border-b border-border px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-50 text-purple-700">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="graduate-dialog-title"
                className="text-base font-bold text-foreground"
              >
                Graduate Member & Transition to Alumni
              </h2>
              <p className="text-xs text-muted-foreground">
                Sign graduation for {member.displayName || member.fullName} (
                {cohortCode})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-gray-100 hover:text-muted-foreground disabled:opacity-50"
            aria-label="Close dialog"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content / Form wrapping scrollable body and sticky actions */}
        <form
          onSubmit={handleSubmit}
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          {/* Scrollable Form Body */}
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-6 py-5">
            {/* Unresolved D12 Warning */}
            {!isD12Resolved && (
              <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <div>
                  <p className="font-semibold">
                    Launch Decision D12 (Graduate Terms) is Unresolved
                  </p>
                  <p className="mt-0.5 text-amber-800">
                    Completing graduation requires an active, approved{" "}
                    <strong>graduate_terms</strong> policy resolving decision
                    D12.
                  </p>
                </div>
              </div>
            )}

            {/* Error Banner */}
            {error && (
              <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-700">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <p>{error}</p>
              </div>
            )}

            {/* Member Details */}
            <div className="grid grid-cols-2 gap-4 rounded-xl border border-border bg-muted/70 p-3.5 text-xs">
              <div>
                <span className="text-muted-foreground">Student Name:</span>
                <p className="font-semibold text-foreground">
                  {member.fullName}{" "}
                  {member.displayName && (
                    <span className="font-normal text-muted-foreground">
                      ({member.displayName})
                    </span>
                  )}
                </p>
              </div>
              <div>
                <span className="text-muted-foreground">
                  Academic Year & Status:
                </span>
                <p className="font-semibold text-foreground">
                  Year {member.academicYear} ·{" "}
                  <span className="text-purple-700 capitalize">
                    {member.status}
                  </span>
                </p>
              </div>
            </div>

            {assessmentTitle && (
              <p className="text-sm break-words">
                Signed competent assessment · {assessmentTitle}
              </p>
            )}

            {/* Learning Outcome (Required) */}
            <div>
              <label
                htmlFor="learning-outcome-input"
                className="block text-xs font-semibold text-foreground"
              >
                Verified Learning Outcome & Competence Summary{" "}
                <span className="text-rose-600">*</span>
              </label>
              <p className="text-2xs mt-0.5 text-muted-foreground">
                Document completion of the 180-day curriculum, capstone
                milestone, and technical defense (10 to 2000 characters).
              </p>
              <textarea
                id="learning-outcome-input"
                required
                rows={3}
                value={learningOutcome}
                onChange={(e) => setLearningOutcome(e.target.value)}
                placeholder="e.g. Demonstrated engineering competence in production distributed systems build, capstone defense, and independent code verification."
                className="mt-1.5 w-full rounded-xl border border-border px-3.5 py-2.5 text-xs text-foreground placeholder:text-muted-foreground focus:border-purple-600 focus:ring-1 focus:ring-purple-600"
              />
              <div className="text-2xs mt-1 text-right text-muted-foreground">
                {learningOutcome.length} / 2000 characters
              </div>
            </div>

            {/* Handover Completed Date (Required) */}
            <div>
              <label
                htmlFor="handover-date-input"
                className="block text-xs font-semibold text-foreground"
              >
                Handover Completion Date{" "}
                <span className="text-rose-600">*</span>
              </label>
              <p className="text-2xs mt-0.5 text-muted-foreground">
                Date project handover, documentation, and repository handoff
                were verified (cannot be in the future).
              </p>
              <div className="relative mt-1.5">
                <Calendar className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  id="handover-date-input"
                  type="date"
                  required
                  max={new Date().toISOString().split("T")[0]}
                  value={handoverDate}
                  onChange={(e) => setHandoverDate(e.target.value)}
                  className="w-full rounded-xl border border-border py-2.5 pr-3.5 pl-10 text-xs text-foreground focus:border-purple-600 focus:ring-1 focus:ring-purple-600"
                />
              </div>
            </div>

            {/* Transcript Summary (Optional) */}
            <div>
              <label
                htmlFor="transcript-summary-input"
                className="block text-xs font-semibold text-foreground"
              >
                Academic Transcript Notes & Commendations{" "}
                <span className="font-normal text-muted-foreground">
                  (Optional)
                </span>
              </label>
              <textarea
                id="transcript-summary-input"
                rows={2}
                value={transcriptSummary}
                onChange={(e) => setTranscriptSummary(e.target.value)}
                placeholder="e.g. Completed with honors; commended for upstream open source contribution excellence."
                className="mt-1.5 w-full rounded-xl border border-border px-3.5 py-2.5 text-xs text-foreground placeholder:text-muted-foreground focus:border-purple-600 focus:ring-1 focus:ring-purple-600"
              />
            </div>

            {/* Invariant Boundaries Notice */}
            <div className="text-2xs flex items-start gap-2.5 rounded-xl border border-purple-100 bg-purple-50/60 p-3 text-purple-900">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-purple-600" />
              <div>
                <p className="font-medium">
                  <strong>Lifecycle Invariants:</strong> Graduation is permanent
                  and append-only. Wallets, lifetime XP, and VC balances belong
                  to the person and are 100% preserved. Graduation{" "}
                  <strong>never automatically grants mentor privileges</strong>;
                  mentor access requires a separate assessed role grant.
                </p>
              </div>
            </div>
          </div>

          {/* Sticky Actions Footer */}
          <div className="flex shrink-0 items-center justify-end gap-3 border-t border-border bg-muted/80 px-6 py-4">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="rounded-xl border border-border bg-card px-4 py-2 text-xs font-medium text-foreground hover:bg-muted disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={
                !isD12Resolved ||
                isSubmitting ||
                learningOutcome.trim().length < 10
              }
              className="flex items-center gap-2 rounded-xl bg-purple-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-purple-700 disabled:opacity-50"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Signing Graduation...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Confirm Graduation (Sign)</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
