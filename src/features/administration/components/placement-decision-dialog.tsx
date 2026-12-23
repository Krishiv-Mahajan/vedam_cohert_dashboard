"use client";

import React, { useState } from "react";
import {
  Users,
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  Clock,
  Sparkles,
  X,
  Loader2,
  ShieldAlert,
} from "lucide-react";
import type {
  PlacementCandidateItem,
  CohortTrackOffering,
} from "../types/placements";
import { placeStudentInTrack } from "../actions/place-student-in-track";
import { transferStudentTrack } from "../actions/transfer-student-track";

interface PlacementDecisionDialogProps {
  mode: "place" | "transfer";
  candidate: PlacementCandidateItem;
  tracks: CohortTrackOffering[];
  programmeDay: number | null;
  transferCutoffDay: number;
  isGovernance: boolean;
  canDecide: boolean;
  currentUserId?: string | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (
    candidateId: string,
    newTrackId: string,
    mode: "place" | "transfer",
  ) => void;
}

export function PlacementDecisionDialog({
  mode,
  candidate,
  tracks,
  programmeDay,
  transferCutoffDay,
  isGovernance,
  canDecide,
  currentUserId,
  isOpen,
  onClose,
  onSuccess,
}: PlacementDecisionDialogProps) {
  const isTransfer = mode === "transfer";

  // Default selected track: select first valid, open, non-full track
  const defaultTrackId = isTransfer
    ? (tracks.find(
        (t) =>
          t.id !== candidate.currentPlacement?.cohortTrackId &&
          !t.isAtCapacity &&
          t.status === "open",
      )?.id ??
      tracks.find((t) => t.id !== candidate.currentPlacement?.cohortTrackId)
        ?.id ??
      "")
    : candidate.preferences[0]
      ? (tracks.find(
          (t) =>
            t.trackId === candidate.preferences[0].trackId &&
            !t.isAtCapacity &&
            t.status === "open",
        )?.id ??
        tracks.find((t) => !t.isAtCapacity && t.status === "open")?.id ??
        tracks[0]?.id ??
        "")
      : (tracks.find((t) => !t.isAtCapacity && t.status === "open")?.id ??
        tracks[0]?.id ??
        "");

  const [selectedCohortTrackId, setSelectedCohortTrackId] =
    useState<string>(defaultTrackId);
  const [reason, setReason] = useState<string>("");
  const [readinessSummary, setReadinessSummary] = useState<string>(() => {
    const parts = [
      candidate.diagnostic
        ? `Diagnostic: ${candidate.diagnostic.recommendedPathway ?? "standard"} (${candidate.diagnostic.status})`
        : null,
      candidate.trials.length > 0
        ? `Trials: ${candidate.trials.length} submitted (${candidate.trials.map((t) => t.trackCode).join(", ")})`
        : null,
      candidate.preferences.length > 0
        ? `Preferences: ${candidate.preferences.map((p) => `#${p.preferenceRank} ${p.trackName}`).join(", ")}`
        : null,
    ].filter(Boolean);
    return parts.join(". ");
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  if (!isOpen) return null;

  const selectedTrack = tracks.find((t) => t.id === selectedCohortTrackId);
  const isSelectedTrackFull = selectedTrack?.isAtCapacity ?? false;
  const isSelf = currentUserId && candidate.userId === currentUserId;

  // Day 49 Transfer Cutoff Rules
  const isPastDay49 = programmeDay !== null && programmeDay > transferCutoffDay;
  const isTransferBlocked = isTransfer && isPastDay49 && !isGovernance;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setFieldErrors({});

    if (!canDecide) {
      setErrorMessage(
        "Unauthorized: You do not have permissions to decide placements in this cohort.",
      );
      return;
    }

    if (isSelf) {
      setErrorMessage(
        "Separation of duties: Staff members cannot place or transfer themselves.",
      );
      return;
    }

    if (!selectedCohortTrackId) {
      setFieldErrors({ cohortTrackId: "Please select a target track." });
      return;
    }

    if (!reason.trim()) {
      setFieldErrors({
        reason: "A formal decision reason is required (1-2000 characters).",
      });
      return;
    }

    if (isTransferBlocked) {
      setErrorMessage(
        `The supported transfer window closed on day ${transferCutoffDay}; governance approval is required for late moves.`,
      );
      return;
    }

    setIsSubmitting(true);

    try {
      if (isTransfer) {
        const res = await transferStudentTrack({
          membershipId: candidate.membershipId,
          targetCohortTrackId: selectedCohortTrackId,
          reason: reason.trim(),
          readinessSummary: readinessSummary.trim() || null,
        });

        if (res.success) {
          onSuccess(candidate.membershipId, selectedCohortTrackId, "transfer");
          onClose();
        } else {
          setErrorMessage(res.error ?? "Failed to transfer student track.");
          if (res.fieldErrors) setFieldErrors(res.fieldErrors);
        }
      } else {
        const res = await placeStudentInTrack({
          membershipId: candidate.membershipId,
          cohortTrackId: selectedCohortTrackId,
          reason: reason.trim(),
          readinessSummary: readinessSummary.trim() || null,
        });

        if (res.success) {
          onSuccess(candidate.membershipId, selectedCohortTrackId, "place");
          onClose();
        } else {
          setErrorMessage(res.error ?? "Failed to place student in track.");
          if (res.fieldErrors) setFieldErrors(res.fieldErrors);
        }
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "An unexpected error occurred during placement.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex animate-in items-center justify-center bg-gray-900/60 p-4 backdrop-blur-xs duration-200 fade-in">
      <div className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-border bg-card p-6 shadow-2xl sm:p-7">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-border pb-4">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                isTransfer
                  ? "bg-amber-100 text-amber-800"
                  : "bg-purple-100 text-purple-800"
              }`}
            >
              {isTransfer ? (
                <ArrowRightLeft className="h-5 w-5" />
              ) : (
                <Users className="h-5 w-5" />
              )}
            </div>
            <div>
              <h2 className="text-base font-bold text-foreground">
                {isTransfer
                  ? "Supported Track Transfer (F08)"
                  : "Authoritative Track Placement (F08)"}
              </h2>
              <p className="text-xs text-muted-foreground">
                Candidate:{" "}
                <strong className="text-foreground">
                  {candidate.fullName}
                </strong>{" "}
                • Year {candidate.academicYear}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-gray-100 hover:text-muted-foreground"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Transfer Window Notice */}
        {isTransfer && (
          <div
            className={`mt-4 rounded-xl border p-3.5 text-xs ${
              isPastDay49
                ? isGovernance
                  ? "border-amber-200 bg-amber-50/70 text-amber-900"
                  : "border-rose-200 bg-rose-50/70 text-rose-900"
                : "border-emerald-200 bg-emerald-50/70 text-emerald-900"
            }`}
          >
            <div className="flex items-start gap-2.5">
              {isPastDay49 ? (
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              ) : (
                <Clock className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              )}
              <div>
                <span className="font-semibold">
                  {isPastDay49
                    ? `Day ${programmeDay ?? 50} (Past Day ${transferCutoffDay} Transfer Cutoff): `
                    : `Programme Day ${programmeDay ?? "Active"} (Within Day ${transferCutoffDay} Cutoff): `}
                </span>
                {isPastDay49
                  ? isGovernance
                    ? "Supported transfer window has closed. You are authorizing this late transfer under Governance powers."
                    : "The supported transfer window closed on Day 49. Late transfers require Governance approval."
                  : "Supported student transfers are active until Day 49. Placement history will be preserved."}
              </div>
            </div>
          </div>
        )}

        {/* Self-Placement Guard Notice */}
        {isSelf && (
          <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-900">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-rose-600" />
              <span className="font-semibold">
                Separation of Duties Invariant: You cannot place or transfer
                your own membership.
              </span>
            </div>
          </div>
        )}

        {/* Candidate Readiness Context */}
        <div className="mt-4 grid grid-cols-1 gap-3 rounded-xl border border-border bg-muted/70 p-3.5 text-xs sm:grid-cols-2">
          <div>
            <span className="font-medium text-muted-foreground">
              Diagnostic Signal (F04):
            </span>
            <div className="mt-1 flex items-center gap-1.5">
              {candidate.diagnostic ? (
                <>
                  <Sparkles className="h-3.5 w-3.5 text-purple-600" />
                  <span className="font-semibold text-foreground capitalize">
                    {candidate.diagnostic.recommendedPathway ?? "Standard"}{" "}
                    Pathway
                  </span>
                  <span className="py-0.2 rounded bg-purple-100 px-1.5 text-[10px] font-bold text-purple-800 uppercase">
                    {candidate.diagnostic.status}
                  </span>
                </>
              ) : (
                <span className="text-muted-foreground italic">
                  No diagnostic attempt recorded
                </span>
              )}
            </div>
          </div>

          <div>
            <span className="font-medium text-muted-foreground">
              Station Trials &amp; Preferences:
            </span>
            <div className="mt-1 space-y-0.5">
              <div className="text-foreground">
                Trials Submitted: <strong>{candidate.trials.length}</strong> / 2
                required
              </div>
              {candidate.preferences.length > 0 ? (
                <div className="line-clamp-1 text-muted-foreground">
                  Pref #1:{" "}
                  <strong className="text-purple-900">
                    {candidate.preferences[0].trackName}
                  </strong>
                  {candidate.preferences[1] &&
                    ` • #2: ${candidate.preferences[1].trackName}`}
                </div>
              ) : (
                <span className="text-muted-foreground italic">
                  No preferences ranked
                </span>
              )}
            </div>
          </div>

          {isTransfer && candidate.currentPlacement && (
            <div className="border-t border-border/60 pt-2 sm:col-span-2">
              <span className="font-medium text-muted-foreground">
                Current Track Placement:
              </span>
              <div className="mt-0.5 flex items-center gap-2">
                <span className="font-bold text-foreground">
                  {candidate.currentPlacement.trackName} (
                  {candidate.currentPlacement.trackCode})
                </span>
                <span className="text-[11px] text-muted-foreground">
                  Placed on{" "}
                  {new Date(
                    candidate.currentPlacement.startedAt,
                  ).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Placement Form */}
        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {/* Track Selection */}
          <div>
            <label className="block text-xs font-bold text-foreground">
              {isTransfer
                ? "Select Destination Track"
                : "Select Primary Track Offering"}
            </label>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Choose from the 4 cohort tracks. Capacities and current
              enrollments are enforced atomically.
            </p>

            <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {tracks.map((track) => {
                const isCurrent =
                  isTransfer &&
                  track.id === candidate.currentPlacement?.cohortTrackId;
                const isSelected = track.id === selectedCohortTrackId;
                const isFull = track.isAtCapacity;
                const isClosed = track.status !== "open";
                const isSelectable = !isCurrent && !isFull && !isClosed;

                return (
                  <button
                    type="button"
                    key={track.id}
                    disabled={!isSelectable}
                    onClick={() => setSelectedCohortTrackId(track.id)}
                    className={`relative rounded-xl border p-3 text-left transition-all ${
                      !isSelectable
                        ? "cursor-not-allowed border-border bg-gray-100 opacity-60"
                        : isSelected
                          ? "border-purple-600 bg-purple-50/50 ring-2 ring-purple-600/20"
                          : "border-border bg-card hover:border-border"
                    }`}
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-foreground">
                            {track.name}
                          </span>
                          <span className="font-mono text-[10px] text-muted-foreground">
                            ({track.code})
                          </span>
                        </div>
                        <div className="mt-1 flex items-center gap-2 text-[11px]">
                          <span className="text-muted-foreground">
                            Placed: <strong>{track.placedCount}</strong>
                            {track.capacity !== null
                              ? ` / ${track.capacity}`
                              : " (unlimited)"}
                          </span>
                          {track.remainingSeats !== null && (
                            <span
                              className={`py-0.2 rounded px-1.5 text-[10px] font-semibold ${
                                isFull
                                  ? "bg-rose-100 text-rose-800"
                                  : "bg-emerald-100 text-emerald-800"
                              }`}
                            >
                              {isFull ? "Full" : `${track.remainingSeats} left`}
                            </span>
                          )}
                          {isClosed && (
                            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold text-amber-800 uppercase">
                              Closed
                            </span>
                          )}
                        </div>
                      </div>

                      {isSelected && (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-purple-700" />
                      )}
                      {isCurrent && (
                        <span className="rounded bg-gray-200 px-1.5 py-0.5 text-[9px] font-bold text-muted-foreground uppercase">
                          Current
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
            {fieldErrors.cohortTrackId && (
              <p className="mt-1 text-xs text-rose-600">
                {fieldErrors.cohortTrackId}
              </p>
            )}
          </div>

          {/* Capacity Alert if Selected Track is Full */}
          {isSelectedTrackFull && (
            <div className="rounded-xl border border-rose-200 bg-rose-50/80 p-3 text-xs text-rose-900">
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <div>
                  <span className="font-bold">Track is at full capacity: </span>
                  {selectedTrack?.name} has reached its limit of{" "}
                  {selectedTrack?.capacity} seats. Placing students into a full
                  track will be rejected by the database. Choose an alternative
                  track or bridge plan.
                </div>
              </div>
            </div>
          )}

          {/* Decision Reason */}
          <div>
            <label className="block text-xs font-bold text-foreground">
              {isTransfer
                ? "Transfer Justification & Reason *"
                : "Placement Decision Reason *"}
            </label>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Recorded in the immutable placement ledger and audit trail.
              Required for compliance.
            </p>
            <textarea
              rows={3}
              required
              maxLength={2000}
              placeholder={
                isTransfer
                  ? "Explain why the student is transferring tracks (e.g., student requested systems focus after trial stations; mentor agreed)."
                  : "State the rationale for primary track placement (e.g., verified trial stations, Python preference #1, diagnostic accelerated score)."
              }
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-border p-2.5 text-xs text-foreground placeholder-gray-400 focus:border-purple-600 focus:outline-hidden"
            />
            {fieldErrors.reason && (
              <p className="mt-1 text-xs text-rose-600">{fieldErrors.reason}</p>
            )}
          </div>

          {/* Readiness Summary / Bridge Plan */}
          <div>
            <label className="block text-xs font-bold text-foreground">
              Readiness Summary &amp; Bridge Plan Notes (Optional)
            </label>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Summarize relevant trials, diagnostic evidence, or bridge
              assignments needed for this track.
            </p>
            <textarea
              rows={2}
              maxLength={5000}
              placeholder="e.g., Station trials 1 and 2 completed; bridge reading assigned for week 5."
              value={readinessSummary}
              onChange={(e) => setReadinessSummary(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-border p-2.5 text-xs text-foreground placeholder-gray-400 focus:border-purple-600 focus:outline-hidden"
            />
            {fieldErrors.readinessSummary && (
              <p className="mt-1 text-xs text-rose-600">
                {fieldErrors.readinessSummary}
              </p>
            )}
          </div>

          {/* Error Message */}
          {errorMessage && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
              {errorMessage}
            </div>
          )}

          {/* Actions */}
          <div className="flex items-center justify-end gap-2.5 border-t border-border pt-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="rounded-xl border border-border px-4 py-2 text-xs font-medium text-foreground transition-colors hover:bg-muted"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={
                isSubmitting ||
                isSelf ||
                isTransferBlocked ||
                isSelectedTrackFull
              }
              className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors ${
                isSubmitting ||
                isSelf ||
                isTransferBlocked ||
                isSelectedTrackFull
                  ? "cursor-not-allowed bg-gray-400"
                  : isTransfer
                    ? "bg-amber-600 hover:bg-amber-700"
                    : "bg-purple-700 hover:bg-purple-800"
              }`}
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Processing...</span>
                </>
              ) : isTransfer ? (
                <>
                  <ArrowRightLeft className="h-4 w-4" />
                  <span>Confirm Track Transfer</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Authorize Placement</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
