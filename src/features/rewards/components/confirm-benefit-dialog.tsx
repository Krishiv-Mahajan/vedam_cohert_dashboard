"use client";

import React, { useState } from "react";
import type { FutureBenefitItem, BenefitVariantItem } from "../types/benefits";
import { confirmFutureBenefit } from "../actions/confirm-future-benefit";

interface ConfirmBenefitDialogProps {
  item: FutureBenefitItem;
  variant: BenefitVariantItem;
  onClose: () => void;
  onSuccess: () => void;
}

export function ConfirmBenefitDialog({
  item,
  variant,
  onClose,
  onSuccess,
}: ConfirmBenefitDialogProps) {
  const [allotmentQty, setAllotmentQty] = useState<number | "">(5);
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleConfirm(e: React.FormEvent) {
    e.preventDefault();
    if (
      typeof allotmentQty !== "number" ||
      allotmentQty <= 0 ||
      notes.trim().length < 3
    ) {
      setError(
        "Please provide a positive allotment quantity and substantive provider verification notes (min 3 chars)",
      );
      return;
    }

    setSubmitting(true);
    setError(null);

    const res = await confirmFutureBenefit({
      itemId: item.id,
      variantId: variant.id,
      allotmentQty,
      notes: notes.trim(),
    });

    setSubmitting(false);

    if (!res.success) {
      setError(res.error || "Failed to confirm provider rights");
      return;
    }

    onSuccess();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-xl">
        <div className="flex items-start justify-between">
          <div>
            <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
              Feature F37 • Step 2
            </span>
            <h2 className="mt-2 text-lg font-bold text-foreground">
              Confirm Provider Rights & Capacity
            </h2>
            <p className="text-xs text-muted-foreground">
              Authorize {item.name} ({variant.sku}).
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="rounded-lg p-1 text-muted-foreground hover:bg-gray-100 hover:text-muted-foreground disabled:opacity-50"
          >
            ✕
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
            {error}
          </div>
        )}

        <div className="mt-4 rounded-xl bg-blue-50 p-3 text-[11px] leading-relaxed text-blue-900">
          <p className="font-semibold">Authoritative Boundary Notice:</p>
          <p className="mt-1">
            Confirmed capacity directly credits stock into inventory. Published
            seat counts cannot exceed this confirmed allotment.
          </p>
        </div>

        <form onSubmit={handleConfirm} className="mt-5 space-y-4">
          <div>
            <label className="text-xs font-semibold text-foreground">
              Confirmed Allotment / Seat Count *
            </label>
            <input
              type="number"
              required
              min={1}
              value={allotmentQty}
              onChange={(e) =>
                setAllotmentQty(
                  e.target.value ? parseInt(e.target.value, 10) : "",
                )
              }
              placeholder="e.g. 10"
              className="mt-1 w-full rounded-xl border border-border px-3 py-2 text-xs focus:border-gray-900 focus:outline-hidden"
            />
            <span className="mt-1 block text-[11px] text-muted-foreground">
              Passes will be made available for reservation once published.
            </span>
          </div>

          <div>
            <label className="text-xs font-semibold text-foreground">
              Verification Notes & Provider Rights Reference *
            </label>
            <textarea
              rows={3}
              required
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="State provider agreement reference, signed sponsor MOU, organizer contact, or confirmed registration codes..."
              className="mt-1 w-full rounded-xl border border-border px-3 py-2 text-xs focus:border-gray-900 focus:outline-hidden"
            />
          </div>

          <div className="mt-6 flex justify-end gap-3 pt-2">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="rounded-xl border border-border bg-card px-4 py-2 text-xs font-semibold text-foreground shadow-card transition-colors hover:bg-muted disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-card transition-colors hover:bg-emerald-700 disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <span className="h-3 w-3 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  Confirming...
                </>
              ) : (
                "Confirm Rights & Capacity"
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
