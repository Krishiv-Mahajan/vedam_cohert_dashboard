"use client";

import React, { useRef, useState } from "react";
import type { BenefitReservationItem } from "../types/benefits";
import { BenefitReservationReference } from "./benefit-reservation-reference";
import { processBenefitProviderFailure } from "../actions/process-benefit-provider-failure";

interface ProviderFailureDialogProps {
  reservation: BenefitReservationItem;
  onClose: () => void;
  onSuccess: () => void;
}

export function ProviderFailureDialog({
  reservation,
  onClose,
  onSuccess,
}: ProviderFailureDialogProps) {
  const pending = useRef(false);
  const [scope, setScope] = useState<"reservation" | "event">("reservation");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isFulfilled = reservation.status === "fulfilled";

  async function handleRefund(e: React.FormEvent) {
    e.preventDefault();
    const expectedStatus = reservation.status;
    if (
      pending.current ||
      (expectedStatus !== "reserved" &&
        expectedStatus !== "ready_for_collection" &&
        expectedStatus !== "fulfilled")
    )
      return;
    if (reason.trim().length < 5) {
      setError(
        "Please provide a substantive provider failure explanation (min 5 chars)",
      );
      return;
    }

    pending.current = true;
    setSubmitting(true);
    setError(null);

    try {
      const res = await processBenefitProviderFailure({
        reservationId: reservation.id,
        expectedStatus,
        scope,
        reason: reason.trim(),
      });
      if (!res.success)
        setError(res.error || "Failed to process provider failure.");
      else onSuccess();
    } catch {
      setError(
        "Reconciliation could not be confirmed. Check the reservation before retrying.",
      );
    } finally {
      pending.current = false;
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between">
          <div>
            <span className="inline-flex items-center rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700 ring-1 ring-rose-200">
              Provider Failure Reconcile
            </span>
            <h2 className="mt-2 text-lg font-bold text-gray-900">
              {isFulfilled
                ? "Review benefit refund"
                : "Review benefit hold release"}
            </h2>
            <p className="text-xs text-gray-500">{reservation.itemName}</p>
            {reservation.userName && (
              <p className="text-xs text-gray-500">
                Member {reservation.userName}
              </p>
            )}
            <div className="text-xs text-gray-600">
              <BenefitReservationReference reservation={reservation} />
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600 disabled:opacity-50"
          >
            ✕
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
            {error}
          </div>
        )}

        <div className="mt-4 space-y-1.5 rounded-xl border border-rose-100 bg-rose-50/60 p-4 text-xs leading-relaxed text-rose-900">
          <p className="font-semibold">
            {isFulfilled
              ? "Fulfilled Redemption Traceable Refund:"
              : "Active Hold Release:"}
          </p>
          <p>
            {isFulfilled
              ? `Member was debited ${reservation.vcPrice} VC. A traceable reversal transaction will restore the exact ${reservation.vcPrice} VC to their wallet. Disposition will be set to 'not_recoverable'.`
              : `Reservation is currently holding ${reservation.vcPrice} VC. The hold will be released back to the member's available balance immediately.`}
          </p>
        </div>

        <form onSubmit={handleRefund} className="mt-5 space-y-4">
          <fieldset disabled={submitting} className="space-y-2 text-xs">
            <legend className="font-semibold">Provider failure scope</legend>
            <label className="flex gap-2">
              <input
                type="radio"
                name="scope"
                checked={scope === "reservation"}
                onChange={() => setScope("reservation")}
              />
              This reservation only
            </label>
            <label className="flex gap-2">
              <input
                type="radio"
                name="scope"
                checked={scope === "event"}
                onChange={() => setScope("event")}
              />
              Event-wide cancellation
            </label>
            {scope === "event" && (
              <p>
                The offer will be taken off sale. Other reservations keep their
                holds until staff reconcile them individually.
              </p>
            )}
          </fieldset>
          <div>
            <label className="text-xs font-semibold text-gray-700">
              Provider Failure Reason & Provenance *
            </label>
            <textarea
              rows={3}
              maxLength={982}
              disabled={submitting}
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Organizer cancelled the workshop / registration codes revoked by sponsor..."
              className="mt-1 w-full rounded-xl border border-gray-300 px-3 py-2 text-xs focus:border-gray-900 focus:outline-hidden"
            />
          </div>

          <div className="mt-6 flex justify-end gap-3 pt-2">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="rounded-xl border border-gray-200 bg-white px-4 py-2 text-xs font-semibold text-gray-700 shadow-2xs transition-colors hover:bg-gray-50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-rose-700 disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <span className="h-3 w-3 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  Processing...
                </>
              ) : isFulfilled ? (
                "Authorize refund"
              ) : (
                "Release hold"
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
