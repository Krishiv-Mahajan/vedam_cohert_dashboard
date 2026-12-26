"use client";

import React, { useState, useRef } from "react";
import type { FutureBenefitItem, BenefitVariantItem } from "../types/benefits";
import { reservationSnapshotSchema } from "../types/reservations";
import { requestHref } from "../utils/reservations";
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

  const [acceptedSnapshot, setAcceptedSnapshot] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const [recoveryLink, setRecoveryLink] = useState<string | null>(null);
  const request = useRef<{ id: string; snapshot: string } | null>(null);
  const pending = useRef(false);
  const [submittedSnapshot, setSubmittedSnapshot] = useState<string | null>(
    null,
  );
  const terms = benefit.terms;
  const snapshot = reservationSnapshotSchema.safeParse({
    item: benefit.name,
    variant: variant.label,
    vc_price: variant.vcPrice,
    terms_version: terms?.versionNumber,
    hold_duration: terms?.holdDuration,
    collection_window: terms?.collectionWindow,
    cancellation_terms: terms?.cancellationTerms,
    exchange_rules: terms?.exchangeRules,
  });
  const canReview = terms?.status === "approved" && snapshot.success;
  const snapshotKey = canReview
    ? JSON.stringify([variant.id, snapshot.data])
    : null;
  const accepted = snapshotKey !== null && acceptedSnapshot === snapshotKey;
  const refreshRequired =
    stale || (submittedSnapshot !== null && submittedSnapshot !== snapshotKey);
  const vcCost = variant.vcPrice;
  const remainingVc = vcCost === null ? null : memberAvailableVc - vcCost;

  async function handleConfirm() {
    if (
      pending.current ||
      !canReview ||
      !snapshotKey ||
      !accepted ||
      refreshRequired ||
      remainingVc === null ||
      remainingVc < 0 ||
      variant.availableQty < 1
    )
      return;
    pending.current = true;
    request.current ??= { id: crypto.randomUUID(), snapshot: snapshotKey };
    const { id } = request.current;
    setSubmittedSnapshot(request.current.snapshot);
    setSubmitting(true);
    setError(null);
    setRecoveryLink(null);
    try {
      const result = await reserveFutureBenefit({
        variantId: variant.id,
        requestId: id,
        expectedSnapshot: snapshot.data,
        acceptedTerms: true,
      });
      if (result.success) {
        onSuccess();
        return;
      }
      if (result.code === "changed") setStale(true);
      if (result.code === "uncertain") setRecoveryLink(requestHref(id));
      setError(result.error ?? "Reservation failed.");
    } catch {
      setError(
        "The reservation could not be confirmed. Check its status before retrying.",
      );
      setRecoveryLink(requestHref(id));
    } finally {
      pending.current = false;
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs">
      <div className="max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-2xl border border-border bg-card p-6 shadow-xl">
        <div className="flex items-start justify-between">
          <div>
            <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
              Confirm Reservation
            </span>
            <h2 className="mt-2 text-lg font-bold text-foreground">
              {benefit.name}
            </h2>
            <p className="text-xs text-muted-foreground">{variant.label}</p>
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
            {recoveryLink && (
              <a className="ml-1 underline" href={recoveryLink}>
                Check reservation status
              </a>
            )}
          </div>
        )}

        <div className="mt-5 space-y-3 rounded-xl border border-border bg-muted p-4 text-xs">
          <div className="flex justify-between text-muted-foreground">
            <span>Your Available Balance:</span>
            <span className="font-semibold text-foreground">
              {memberAvailableVc} VC
            </span>
          </div>

          <div className="flex justify-between text-muted-foreground">
            <span>Pass Reservation Cost:</span>
            <span className="font-semibold text-rose-600">
              {vcCost === null ? "Unavailable" : `-${vcCost} VC`}
            </span>
          </div>

          <div className="flex justify-between border-t border-border pt-2 font-bold">
            <span className="text-foreground">Remaining Balance:</span>
            <span
              className={
                remainingVc !== null && remainingVc < 0
                  ? "text-rose-600"
                  : "text-foreground"
              }
            >
              {remainingVc === null ? "Unavailable" : `${remainingVc} VC`}
            </span>
          </div>
        </div>

        <div className="mt-4 rounded-xl bg-amber-50 p-3 text-[11px] leading-relaxed text-amber-800">
          <p className="font-semibold">Reservation terms</p>
          <p className="mt-1">
            Reserving places an active hold on your VC. Your VC is debited only
            when delivery or issuance is confirmed. Closing a reservation
            without delivery releases its hold.
          </p>
        </div>

        {canReview ? (
          <div className="mt-4 space-y-3 text-xs">
            <dl className="grid gap-2">
              <div>
                <dt className="font-semibold">Terms version</dt>
                <dd>{snapshot.data.terms_version}</dd>
              </div>
              <div>
                <dt className="font-semibold">Hold duration</dt>
                <dd>{snapshot.data.hold_duration}</dd>
              </div>
              <div>
                <dt className="font-semibold">Collection window</dt>
                <dd>{snapshot.data.collection_window}</dd>
              </div>
              <div>
                <dt className="font-semibold">Cancellation</dt>
                <dd>{snapshot.data.cancellation_terms}</dd>
              </div>
              <div>
                <dt className="font-semibold">Exchange rules</dt>
                <dd>{snapshot.data.exchange_rules}</dd>
              </div>
            </dl>
            <label className="flex gap-2">
              <input
                type="checkbox"
                checked={accepted}
                disabled={submitting || refreshRequired}
                onChange={(event) =>
                  setAcceptedSnapshot(
                    event.currentTarget.checked ? snapshotKey : null,
                  )
                }
              />
              I accept the displayed price and terms.
            </label>
          </div>
        ) : (
          <p className="mt-4 text-xs" role="status">
            Approved terms are unavailable.
          </p>
        )}

        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="rounded-xl border border-border bg-card px-4 py-2 text-xs font-semibold text-foreground shadow-card transition-colors hover:bg-muted disabled:opacity-50"
          >
            Cancel
          </button>

          <button
            type="button"
            disabled={
              submitting ||
              refreshRequired ||
              !canReview ||
              !accepted ||
              remainingVc === null ||
              remainingVc < 0 ||
              variant.availableQty < 1
            }
            onClick={handleConfirm}
            className="flex items-center gap-2 rounded-xl bg-gray-900 px-4 py-2 text-xs font-semibold text-white shadow-card transition-colors hover:bg-gray-800 disabled:cursor-not-allowed disabled:bg-gray-400"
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
