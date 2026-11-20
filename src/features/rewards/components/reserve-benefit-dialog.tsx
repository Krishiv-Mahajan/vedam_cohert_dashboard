"use client";

import React, { useState, useId } from "react";
import type { FutureBenefitItem, BenefitVariantItem } from "../types/benefits";
import { reserveFutureBenefit } from "../actions/reserve-future-benefit";

interface ReserveBenefitDialogProps {
  benefit: FutureBenefitItem;
  variant: BenefitVariantItem;
  memberAvailableVc: number;
  onClose: () => void;
  onSuccess: () => void;
}

export function ReserveBenefitDialog({
  benefit,
  variant,
  memberAvailableVc,
  onClose,
  onSuccess,
}: ReserveBenefitDialogProps) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Generate deterministic client idempotency key per session attempt
  const reactId = useId().replace(/:/g, "");
  const [requestId] = useState(
    () =>
      `req-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 8)}-${reactId}`,
  );

  const vcCost = variant.vcPrice ?? 0;
  const remainingVc = memberAvailableVc - vcCost;

  async function handleConfirm() {
    setSubmitting(true);
    setError(null);

    const res = await reserveFutureBenefit({
      variantId: variant.id,
      requestId,
    });

    setSubmitting(false);

    if (!res.success) {
      setError(res.error || "Reservation failed");
      return;
    }

    onSuccess();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between">
          <div>
            <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
              Confirm Reservation
            </span>
            <h2 className="mt-2 text-lg font-bold text-gray-900">
              {benefit.name}
            </h2>
            <p className="text-xs text-gray-500">{variant.label}</p>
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

        <div className="mt-5 space-y-3 rounded-xl border border-gray-100 bg-gray-50 p-4 text-xs">
          <div className="flex justify-between text-gray-600">
            <span>Your Available Balance:</span>
            <span className="font-semibold text-gray-900">
              {memberAvailableVc} VC
            </span>
          </div>

          <div className="flex justify-between text-gray-600">
            <span>Pass Reservation Cost:</span>
            <span className="font-semibold text-rose-600">-{vcCost} VC</span>
          </div>

          <div className="flex justify-between border-t border-gray-200 pt-2 font-bold">
            <span className="text-gray-900">Remaining Balance:</span>
            <span
              className={remainingVc < 0 ? "text-rose-600" : "text-gray-900"}
            >
              {remainingVc} VC
            </span>
          </div>
        </div>

        <div className="mt-4 rounded-xl bg-amber-50 p-3 text-[11px] leading-relaxed text-amber-800">
          <p className="font-semibold">
            Reservation Terms (Feature F19 / F37):
          </p>
          <p className="mt-1">
            Reserving places an active hold on your VC. Your VC is debited only
            when digital ticket delivery or pass issuance is confirmed. If the
            reservation expires, is cancelled, or the provider fails, your VC
            hold is released back to your available balance immediately.
          </p>
        </div>

        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="rounded-xl border border-gray-200 bg-white px-4 py-2 text-xs font-semibold text-gray-700 shadow-2xs transition-colors hover:bg-gray-50 disabled:opacity-50"
          >
            Cancel
          </button>

          <button
            type="button"
            disabled={submitting || remainingVc < 0}
            onClick={handleConfirm}
            className="flex items-center gap-2 rounded-xl bg-gray-900 px-4 py-2 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-gray-800 disabled:cursor-not-allowed disabled:bg-gray-400"
          >
            {submitting ? (
              <>
                <span className="h-3 w-3 animate-spin rounded-full border-2 border-white border-t-transparent" />
                Reserving Pass...
              </>
            ) : (
              "Confirm & Place Hold"
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
