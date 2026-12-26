"use client";

import React, { useState } from "react";
import { placeStudentInTrack } from "@/features/administration/actions/place-student-in-track";
import { transferStudentTrack } from "@/features/administration/actions/transfer-student-track";
import type { PlacementLearnerItem, CohortPodTrackOption } from "../types/pods";

interface PlacementModalProps {
  isOpen: boolean;
  onClose: () => void;
  learner: PlacementLearnerItem;
  tracks: CohortPodTrackOption[];
  isTransferMode?: boolean;
  onSuccess: () => void;
}

export function PlacementModal({
  isOpen,
  onClose,
  learner,
  tracks,
  isTransferMode = false,
  onSuccess,
}: PlacementModalProps) {
  const [selectedCohortTrackId, setSelectedCohortTrackId] = useState<string>(
    isTransferMode
      ? tracks.find(
          (t) => t.cohortTrackId !== learner.placedTrack?.cohortTrackId,
        )?.cohortTrackId || ""
      : tracks[0]?.cohortTrackId || "",
  );
  const [reason, setReason] = useState("");
  const [readinessSummary, setReadinessSummary] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!selectedCohortTrackId) {
      setError("Please select a target track.");
      return;
    }

    if (!reason.trim()) {
      setError("Please provide a decision rationale.");
      return;
    }

    setLoading(true);

    try {
      if (isTransferMode) {
        const res = await transferStudentTrack({
          membershipId: learner.membershipId,
          targetCohortTrackId: selectedCohortTrackId,
          reason: reason.trim(),
          readinessSummary: readinessSummary.trim() || null,
        });

        if (!res.success) {
          setError(res.error || "Failed to process track transfer.");
          setLoading(false);
          return;
        }
      } else {
        const res = await placeStudentInTrack({
          membershipId: learner.membershipId,
          cohortTrackId: selectedCohortTrackId,
          reason: reason.trim(),
          readinessSummary: readinessSummary.trim() || null,
        });

        if (!res.success) {
          setError(res.error || "Failed to place learner in track.");
          setLoading(false);
          return;
        }
      }

      onSuccess();
      onClose();
    } catch (err: unknown) {
      console.error(err);
      setError("An unexpected error occurred.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between border-b border-slate-100 pb-4">
          <div>
            <h3 className="text-lg font-bold text-slate-900">
              {isTransferMode
                ? "Transfer Track"
                : "Place Learner in Primary Track"}
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              {learner.fullName} (Year {learner.academicYear})
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            ✕
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {isTransferMode && learner.placedTrack && (
            <div className="rounded-xl border border-amber-200/80 bg-amber-50/60 p-3 text-xs text-amber-900">
              <span className="font-semibold">Current Track:</span>{" "}
              {learner.placedTrack.trackName} ({learner.placedTrack.trackCode})
              <p className="mt-0.5 text-slate-600">
                Notice: Transferring will automatically end active pod
                memberships and trigger re-formation.
              </p>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Target Primary Track <span className="text-rose-500">*</span>
            </label>
            <select
              value={selectedCohortTrackId}
              onChange={(e) => setSelectedCohortTrackId(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-hidden"
              required
            >
              {tracks.map((t) => {
                const isCurrent =
                  isTransferMode &&
                  t.cohortTrackId === learner.placedTrack?.cohortTrackId;
                const isFull =
                  t.capacity !== null && t.placedCount >= t.capacity;

                return (
                  <option
                    key={t.cohortTrackId}
                    value={t.cohortTrackId}
                    disabled={isCurrent || isFull}
                  >
                    {t.name} ({t.code}) — {t.placedCount}
                    {t.capacity !== null ? `/${t.capacity}` : ""} placed
                    {isCurrent ? " (Current)" : isFull ? " (Full)" : ""}
                  </option>
                );
              })}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Decision Reason / Audit Note{" "}
              <span className="text-rose-500">*</span>
            </label>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              placeholder="Provide the rationale, readiness evaluation, or transfer authorization context..."
              className="mt-1.5 w-full rounded-xl border border-slate-200 p-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-hidden"
              required
              maxLength={2000}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Readiness Summary (Optional)
            </label>
            <input
              type="text"
              value={readinessSummary}
              onChange={(e) => setReadinessSummary(e.target.value)}
              placeholder="e.g. Completed station trials 1 & 2; scored foundation baseline"
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-hidden"
              maxLength={5000}
            />
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700 disabled:opacity-50"
            >
              {loading
                ? "Processing..."
                : isTransferMode
                  ? "Confirm Transfer"
                  : "Place in Track"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
