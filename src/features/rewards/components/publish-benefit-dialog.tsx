"use client";

import React, { useRef, useState } from "react";
import {
  BenefitPublicationSchema,
  type FutureBenefitItem,
  type BenefitOfferTerms,
} from "../types/benefits";
import { publishFutureBenefit } from "../actions/publish-future-benefit";

interface PublishBenefitDialogProps {
  item: FutureBenefitItem;
  approvedTerms: BenefitOfferTerms[];
  isD05Resolved: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function PublishBenefitDialog({
  item,
  approvedTerms,
  isD05Resolved,
  onClose,
  onSuccess,
}: PublishBenefitDialogProps) {
  const [selectedTermsId, setSelectedTermsId] = useState<string>("");
  const inFlight = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const rollover = item.status === "published";
  const termsChoices = rollover
    ? approvedTerms.filter(
        (term) => item.terms && term.versionNumber > item.terms.versionNumber,
      )
    : approvedTerms;
  const selectedTerms = termsChoices.find(
    (term) => term.id === selectedTermsId,
  );
  const selection = { itemId: item.id, offerTermsId: selectedTermsId };
  const input = BenefitPublicationSchema.safeParse(
    rollover
      ? { ...selection, previousTermsId: item.offerTermsId }
      : {
          ...selection,
          expectedOptions: Object.fromEntries(
            item.variants.map((variant) => [
              variant.id,
              {
                sku: variant.sku,
                label: variant.label,
                vc_price: variant.vcPrice,
                available_qty: variant.availableQty,
              },
            ]),
          ),
        },
  );
  const canPublish =
    isD05Resolved &&
    selectedTerms?.status === "approved" &&
    input.success &&
    (rollover ||
      (item.status === "confirmed" &&
        item.variants.every((variant) => variant.status === "confirmed")));

  async function handlePublish(e: React.FormEvent) {
    e.preventDefault();
    if (inFlight.current || !canPublish) return;
    inFlight.current = true;
    setSubmitting(true);
    setError(null);
    try {
      const res = await publishFutureBenefit(input.data);
      if (!res.success) setError(res.error ?? "Failed to publish offer.");
      else onSuccess();
    } catch {
      setError(
        "Publication could not be confirmed. Refresh to check the offer.",
      );
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-2xl border border-border bg-card p-6 shadow-xl">
        <div className="flex items-start justify-between">
          <div>
            <span className="inline-flex items-center rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700 ring-1 ring-blue-200">
              Feature F37 • Step 3 & 4
            </span>
            <h2 className="mt-2 text-lg font-bold text-foreground">
              {rollover
                ? "Apply approved benefit terms"
                : "Publish Confirmed Benefit Offer"}
            </h2>
            <p className="text-xs text-muted-foreground">{item.name}</p>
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

        {/* Decision D05 Governance Gate Banner */}
        {!isD05Resolved ? (
          <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs leading-relaxed text-amber-900">
            <div className="flex items-center gap-2 font-bold text-amber-950">
              <span className="h-2 w-2 animate-pulse rounded-full bg-amber-500" />
              Governance Decision D05 is Open
            </div>
            <p className="mt-1 text-[11px] text-amber-800">
              Decision D05 (Reward offer publication without terms) is currently
              unresolved in governance. Publishing is blocked at the database
              layer until a ratified policy version resolving D05 is approved.
            </p>
          </div>
        ) : (
          <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-900">
            <span className="font-semibold text-emerald-950">
              ✓ Governance Ratified:
            </span>{" "}
            Decision D05 is resolved. Offers with approved terms can publish
            live.
          </div>
        )}

        {error && (
          <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
            {error}
          </div>
        )}

        <form onSubmit={handlePublish} className="mt-5 space-y-4">
          <div>
            <label className="text-xs font-semibold text-foreground">
              Select Approved Offer Terms *
            </label>
            {termsChoices.length === 0 ? (
              <div className="mt-1 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                {rollover
                  ? "No newer approved terms are available for this benefit."
                  : "Draft and independently approve terms before publishing."}
              </div>
            ) : (
              <select
                required
                disabled={submitting}
                value={selectedTermsId}
                onChange={(e) => setSelectedTermsId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-border px-3 py-2 text-xs focus:border-gray-900 focus:outline-hidden"
              >
                <option value="" disabled>
                  Select approved terms
                </option>
                {termsChoices.map((t) => (
                  <option key={t.id} value={t.id}>
                    Version {t.versionNumber} (Hold: {t.holdDuration}) —
                    Collection: {t.collectionWindow}
                  </option>
                ))}
              </select>
            )}
          </div>

          {selectedTerms && (
            <div className="space-y-1.5 rounded-xl border border-border bg-muted p-3 text-xs text-muted-foreground">
              <div>
                <span className="font-semibold text-foreground">
                  Hold Duration:
                </span>{" "}
                {selectedTerms.holdDuration}
              </div>
              <div>
                <span className="font-semibold text-foreground">
                  Collection Window:
                </span>{" "}
                {selectedTerms.collectionWindow}
              </div>
              <div>
                <span className="font-semibold text-foreground">
                  Cancellation Policy:
                </span>{" "}
                {selectedTerms.cancellationTerms}
              </div>
              <div>
                <span className="font-semibold text-foreground">
                  Exchange rules:
                </span>{" "}
                {selectedTerms.exchangeRules}
              </div>
            </div>
          )}

          {rollover ? (
            <p className="text-xs">
              Current version {item.terms?.versionNumber ?? "unavailable"}.
              Existing reservations keep their recorded terms.
            </p>
          ) : (
            <ul
              aria-label="Options being published"
              className="space-y-1 text-xs"
            >
              {item.variants.map((variant) => (
                <li key={variant.id}>
                  {variant.label} · {variant.sku} ·{" "}
                  {variant.vcPrice ?? "Unavailable"} VC · {variant.availableQty}{" "}
                  available
                </li>
              ))}
            </ul>
          )}
          <div className="rounded-xl bg-gray-100 p-3 text-[11px] text-muted-foreground">
            <span className="font-semibold">Publication Result:</span>
            <p className="mt-0.5">
              {rollover
                ? "New reservations will use the reviewed replacement terms."
                : "Publishing makes the confirmed benefit available in the member catalogue."}
            </p>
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
              disabled={submitting || !canPublish}
              className="flex items-center gap-2 rounded-xl bg-gray-900 px-4 py-2 text-xs font-semibold text-white shadow-card transition-colors hover:bg-gray-800 disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <span className="h-3 w-3 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  {rollover ? "Applying terms..." : "Publishing..."}
                </>
              ) : rollover ? (
                "Apply terms rollover"
              ) : (
                "Publish Confirmed Offer"
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
