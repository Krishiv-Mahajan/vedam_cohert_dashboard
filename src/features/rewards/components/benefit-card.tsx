"use client";

import React, { useState } from "react";
import type { FutureBenefitItem } from "../types/benefits";
import { BenefitDetailModal } from "./benefit-detail-modal";
import { ReserveBenefitDialog } from "./reserve-benefit-dialog";

interface BenefitCardProps {
  benefit: FutureBenefitItem;
  memberAvailableVc: number;
  isMember: boolean;
  onReserved?: () => void;
}

export function BenefitCard({
  benefit,
  memberAvailableVc,
  isMember,
  onReserved,
}: BenefitCardProps) {
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [reserveModalOpen, setReserveModalOpen] = useState(false);
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(
    null,
  );

  const primaryVariant =
    benefit.variants.find((variant) => variant.id === selectedVariantId) ??
    benefit.variants[0];
  const isSoldOut = !primaryVariant || primaryVariant.availableQty <= 0;
  const canAfford =
    primaryVariant &&
    primaryVariant.vcPrice !== null &&
    memberAvailableVc >= primaryVariant.vcPrice;

  return (
    <>
      <div className="flex flex-col justify-between rounded-2xl border border-border bg-card p-6 shadow-card transition-all hover:border-border hover:shadow-xs">
        <div>
          {/* Header & Badges */}
          <div className="flex items-start justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-purple-50 px-2.5 py-1 text-xs font-semibold text-purple-700 ring-1 ring-purple-200">
              <span className="h-1.5 w-1.5 rounded-full bg-purple-500" />
              Sponsored Benefit
            </span>

            {isSoldOut ? (
              <span className="inline-flex items-center rounded-full bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 ring-1 ring-rose-200">
                Sold Out
              </span>
            ) : (
              <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
                {primaryVariant?.availableQty} of {primaryVariant?.receivedQty}{" "}
                Passes Left
              </span>
            )}
          </div>

          {/* Title & Description */}
          <h3 className="mt-4 text-base font-bold text-foreground">
            {benefit.name}
          </h3>
          <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-muted-foreground">
            {benefit.description || "No description provided."}
          </p>

          {/* Variant selector if multiple */}
          {benefit.variants.length > 1 && (
            <div className="mt-4">
              <label className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                Select Option
              </label>
              <div className="mt-1.5 flex flex-wrap gap-2">
                {benefit.variants.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setSelectedVariantId(v.id)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                      primaryVariant?.id === v.id
                        ? "bg-gray-900 text-white"
                        : "border border-border bg-muted text-foreground hover:bg-gray-100"
                    }`}
                  >
                    {v.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Allotment & Provider Info */}
          <div className="mt-5 space-y-2 rounded-xl bg-muted p-3 text-xs">
            <div className="flex items-center justify-between text-muted-foreground">
              <span>Confirmed Allotment:</span>
              <span className="font-semibold text-foreground">
                {primaryVariant?.receivedQty || 0} passes
              </span>
            </div>
            <div className="flex items-center justify-between text-muted-foreground">
              <span>Terms Status:</span>
              <span className="font-medium text-emerald-700">
                {benefit.terms
                  ? `Approved (v${benefit.terms.versionNumber})`
                  : "Standard"}
              </span>
            </div>
          </div>
        </div>

        {/* Footer & Actions */}
        <div className="mt-6 border-t border-border pt-4">
          <div className="mb-4 flex items-baseline justify-between">
            <span className="text-xs text-muted-foreground">
              Redemption Cost
            </span>
            <div className="text-right">
              <span className="text-lg font-extrabold text-foreground">
                {primaryVariant?.vcPrice ?? "--"} VC
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setDetailModalOpen(true)}
              className="w-full rounded-xl border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground shadow-card transition-colors hover:bg-muted"
            >
              View Terms
            </button>

            <button
              type="button"
              disabled={!isMember || isSoldOut || !canAfford}
              onClick={() => setReserveModalOpen(true)}
              className={`w-full rounded-xl px-3 py-2 text-xs font-semibold text-white shadow-card transition-colors ${
                !isMember || isSoldOut || !canAfford
                  ? "cursor-not-allowed bg-gray-300"
                  : "bg-gray-900 hover:bg-gray-800"
              }`}
            >
              {isSoldOut
                ? "Sold Out"
                : !canAfford
                  ? "Insufficient VC"
                  : "Reserve Pass"}
            </button>
          </div>
        </div>
      </div>

      {detailModalOpen && (
        <BenefitDetailModal
          benefit={benefit}
          onClose={() => setDetailModalOpen(false)}
        />
      )}

      {reserveModalOpen && primaryVariant && (
        <ReserveBenefitDialog
          benefit={benefit}
          variant={primaryVariant}
          memberAvailableVc={memberAvailableVc}
          onClose={() => setReserveModalOpen(false)}
          onSuccess={() => {
            setReserveModalOpen(false);
            if (onReserved) onReserved();
          }}
        />
      )}
    </>
  );
}
