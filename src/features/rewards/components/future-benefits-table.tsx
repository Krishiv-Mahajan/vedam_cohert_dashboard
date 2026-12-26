"use client";

import React, { useState } from "react";
import type {
  FutureBenefitItem,
  BenefitOfferTerms,
  BenefitVariantItem,
} from "../types/benefits";
import { CancelBenefitOfferForm } from "./cancel-benefit-offer-form";
import { ConfirmBenefitDialog } from "./confirm-benefit-dialog";
import { PublishBenefitDialog } from "./publish-benefit-dialog";

interface FutureBenefitsTableProps {
  benefits: FutureBenefitItem[];
  approvedTerms: BenefitOfferTerms[];
  allTerms?: BenefitOfferTerms[];
  isD05Resolved: boolean;
  canManage: boolean;
  onRefresh?: () => void;
}

export function FutureBenefitsTable({
  benefits,
  approvedTerms,
  allTerms = [],
  isD05Resolved,
  canManage,
  onRefresh,
}: FutureBenefitsTableProps) {
  const [confirmTarget, setConfirmTarget] = useState<{
    item: FutureBenefitItem;
    variant: BenefitVariantItem;
  } | null>(null);

  const [publishTarget, setPublishTarget] = useState<FutureBenefitItem | null>(
    null,
  );

  return (
    <>
      <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-card">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-muted/75 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
              <tr>
                <th className="px-5 py-3.5">Benefit Offer / SKU</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-4 py-3.5">Provider Rights</th>
                <th className="px-4 py-3.5 text-right">VC Price</th>
                <th className="px-4 py-3.5 text-right">Confirmed Allotment</th>
                <th className="px-4 py-3.5 text-right">Reserved / Remaining</th>
                <th className="px-4 py-3.5">Terms Version</th>
                {canManage && (
                  <th className="px-5 py-3.5 text-right">Actions</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {benefits.length === 0 ? (
                <tr>
                  <td
                    colSpan={canManage ? 8 : 7}
                    className="py-12 text-center text-xs text-muted-foreground"
                  >
                    No future benefits or sponsored passes found.
                  </td>
                </tr>
              ) : (
                benefits.map((item) => {
                  const variant = item.variants[0];
                  const isConfirmed = item.providerConfirmedBy !== null;
                  const isPublished = item.status === "published";

                  return (
                    <tr
                      key={item.id}
                      className="transition-colors hover:bg-muted/50"
                    >
                      {/* Name / SKU */}
                      <td className="px-5 py-4">
                        <div className="font-bold text-foreground">
                          {item.name}
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                          {variant?.sku || "NO-SKU"} •{" "}
                          {variant?.label || "Pass"}
                        </div>
                      </td>

                      {/* Status */}
                      <td className="px-4 py-4">
                        {item.status === "published" && (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                            Published
                          </span>
                        )}
                        {item.status === "confirmed" && (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700 ring-1 ring-blue-200">
                            <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
                            Confirmed (Unpublished)
                          </span>
                        )}
                        {(item.status === "proposed" ||
                          item.status === "draft") && (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700 ring-1 ring-amber-200">
                            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                            {item.status === "proposed"
                              ? "Proposed (Disabled)"
                              : "Draft"}
                          </span>
                        )}
                        {item.status === "retired" && (
                          <span className="inline-flex items-center rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
                            Retired
                          </span>
                        )}
                      </td>

                      {/* Provider Confirmation */}
                      <td className="px-4 py-4">
                        {isConfirmed ? (
                          <div>
                            <span className="font-medium text-foreground">
                              Verified
                            </span>
                            <div className="text-[11px] text-muted-foreground">
                              By {item.providerConfirmedByName || "Staff"}
                            </div>
                          </div>
                        ) : (
                          <span className="font-medium text-amber-600">
                            Pending Confirmation
                          </span>
                        )}
                      </td>

                      {/* VC Price */}
                      <td className="px-4 py-4 text-right font-semibold text-foreground">
                        {variant?.vcPrice ?? "--"} VC
                      </td>

                      {/* Confirmed Allotment */}
                      <td className="px-4 py-4 text-right font-medium text-foreground">
                        {variant?.receivedQty || 0}
                      </td>

                      {/* Reserved / Remaining */}
                      <td className="px-4 py-4 text-right">
                        <span className="font-semibold text-foreground">
                          {variant?.availableQty ?? 0}
                        </span>
                        <span className="text-muted-foreground">
                          {" "}
                          ({variant?.reservedQty ?? 0} held)
                        </span>
                      </td>

                      {/* Terms */}
                      <td className="px-4 py-4">
                        {item.terms ? (
                          <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 font-mono text-[11px] font-medium text-emerald-800">
                            v{item.terms.versionNumber} (Linked)
                          </span>
                        ) : (
                          (() => {
                            const scopedApproved = approvedTerms.find(
                              (t) => t.benefitItemId === item.id,
                            );
                            if (scopedApproved) {
                              return (
                                <span className="rounded-md bg-sky-50 px-1.5 py-0.5 font-mono text-[11px] font-medium text-sky-800">
                                  v{scopedApproved.versionNumber} (Approved)
                                </span>
                              );
                            }
                            const scopedDraft = allTerms.find(
                              (t) =>
                                t.benefitItemId === item.id &&
                                t.status === "draft",
                            );
                            if (scopedDraft) {
                              return (
                                <span className="rounded-md bg-amber-50 px-1.5 py-0.5 font-mono text-[11px] font-medium text-amber-800">
                                  v{scopedDraft.versionNumber} (Draft)
                                </span>
                              );
                            }
                            return (
                              <span className="text-muted-foreground">
                                Not Linked
                              </span>
                            );
                          })()
                        )}
                      </td>

                      {/* Actions */}
                      {canManage && (
                        <td className="px-5 py-4 text-right">
                          <div className="flex items-center justify-end gap-2">
                            {!isConfirmed && variant && (
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmTarget({ item, variant })
                                }
                                className="rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 transition-colors hover:bg-emerald-100"
                              >
                                Confirm Capacity
                              </button>
                            )}

                            {isConfirmed && item.status === "confirmed" && (
                              <button
                                type="button"
                                onClick={() => setPublishTarget(item)}
                                className="rounded-lg bg-gray-900 px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-gray-800"
                              >
                                Publish Offer
                              </button>
                            )}

                            {isPublished && (
                              <>
                                <span className="text-[11px] font-medium text-emerald-600">
                                  Published
                                </span>
                                <button
                                  type="button"
                                  className="text-[11px] underline"
                                  onClick={() => setPublishTarget(item)}
                                >
                                  Review terms rollover
                                </button>
                              </>
                            )}
                          </div>
                          {isPublished && (
                            <div className="mt-2 flex justify-end">
                              <CancelBenefitOfferForm
                                itemId={item.id}
                                itemName={item.name}
                                onSuccess={() => onRefresh?.()}
                              />
                            </div>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {confirmTarget && (
        <ConfirmBenefitDialog
          item={confirmTarget.item}
          variant={confirmTarget.variant}
          onClose={() => setConfirmTarget(null)}
          onSuccess={() => {
            setConfirmTarget(null);
            if (onRefresh) onRefresh();
          }}
        />
      )}

      {publishTarget && (
        <PublishBenefitDialog
          item={publishTarget}
          approvedTerms={approvedTerms.filter(
            (terms) =>
              !terms.benefitItemId || terms.benefitItemId === publishTarget.id,
          )}
          isD05Resolved={isD05Resolved}
          onClose={() => setPublishTarget(null)}
          onSuccess={() => {
            setPublishTarget(null);
            if (onRefresh) onRefresh();
          }}
        />
      )}
    </>
  );
}
