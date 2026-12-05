"use client";

import React from "react";
import type { FutureBenefitItem } from "../types/benefits";

interface BenefitDetailModalProps {
  benefit: FutureBenefitItem;
  onClose: () => void;
}

export function BenefitDetailModal({
  benefit,
  onClose,
}: BenefitDetailModalProps) {
  const terms = benefit.terms;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-2xl border border-gray-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between">
          <div>
            <span className="inline-flex items-center rounded-full bg-purple-50 px-2.5 py-0.5 text-xs font-semibold text-purple-700 ring-1 ring-purple-200">
              Future Benefit Policy & Terms
            </span>
            <h2 className="mt-2 text-lg font-bold text-gray-900">
              {benefit.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
          >
            ✕
          </button>
        </div>

        <div className="mt-5 space-y-4 text-xs text-gray-600">
          {/* Provider confirmation provenance */}
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 text-emerald-900">
            <h4 className="flex items-center gap-1.5 font-bold">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              Confirmed Provider Rights & Capacity
            </h4>
            <p className="mt-1 text-xs leading-relaxed text-emerald-800">
              Organizer and provider capacity confirmed on{" "}
              {benefit.providerConfirmedAt
                ? new Date(benefit.providerConfirmedAt).toLocaleDateString()
                : "Record"}{" "}
              under authoritative partner agreement.
            </p>
          </div>

          {/* Terms snapshot */}
          {terms ? (
            <div className="space-y-3 rounded-xl border border-gray-200 bg-gray-50/70 p-4">
              <div className="flex items-center justify-between border-b border-gray-200 pb-2">
                <span className="font-semibold text-gray-900">
                  Approved Terms Version
                </span>
                <span className="font-mono text-gray-700">
                  v{terms.versionNumber}
                </span>
              </div>

              <div>
                <span className="font-semibold text-gray-900">
                  Hold Duration:
                </span>
                <p className="mt-0.5 text-gray-700">{terms.holdDuration}</p>
              </div>

              <div>
                <span className="font-semibold text-gray-900">
                  Collection & Transfer Window:
                </span>
                <p className="mt-0.5 text-gray-700">{terms.collectionWindow}</p>
              </div>

              <div>
                <span className="font-semibold text-gray-900">
                  Cancellation Policy:
                </span>
                <p className="mt-0.5 text-gray-700">
                  {terms.cancellationTerms}
                </p>
              </div>

              <div>
                <span className="font-semibold text-gray-900">
                  Exchange & Substitution Rules:
                </span>
                <p className="mt-0.5 text-gray-700">{terms.exchangeRules}</p>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-800">
              Standard terms apply: Cancellation restores original VC.
              Replacement requires member agreement.
            </div>
          )}

          {/* Feature Book Rule Reminders */}
          <div className="space-y-1.5 text-[11px] text-gray-500">
            <p>• Core learning cannot be gated behind VC.</p>
            <p>
              • Cancellation restores original VC automatically. Replacements
              require your explicit agreement.
            </p>
            <p>
              • Provider failure produces a traceable append-only refund to your
              wallet.
            </p>
          </div>
        </div>

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-gray-200 bg-white px-4 py-2 text-xs font-semibold text-gray-700 shadow-2xs transition-colors hover:bg-gray-50"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
