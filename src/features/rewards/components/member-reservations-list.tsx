"use client";

import Link from "next/link";
import React, { useState } from "react";
import type { BenefitReservationItem } from "../types/benefits";
import { BenefitReservationReference } from "./benefit-reservation-reference";
import { ProviderFailureDialog } from "./provider-failure-dialog";

interface MemberReservationsListProps {
  reservations: BenefitReservationItem[];
  canManage: boolean;
  canFulfill?: boolean;
  canReleaseBenefit?: boolean;
  canRefundBenefit?: boolean;
  viewerId?: string;
  onRefresh?: () => void;
}

export function MemberReservationsList({
  reservations,
  canManage,
  canFulfill = false,
  canReleaseBenefit = false,
  canRefundBenefit = false,
  viewerId,
  onRefresh,
}: MemberReservationsListProps) {
  const [refundTarget, setRefundTarget] =
    useState<BenefitReservationItem | null>(null);

  if (reservations.length === 0) {
    return (
      <div className="rounded-2xl border border-border bg-card p-8 text-center text-xs text-muted-foreground shadow-card">
        No benefit reservations found. Browse available passes above to reserve.
      </div>
    );
  }

  return (
    <>
      <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-card">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-muted/75 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
              <tr>
                <th className="px-5 py-3.5">Benefit Pass</th>
                {canManage && <th className="px-4 py-3.5">Member</th>}
                <th className="px-4 py-3.5">Status</th>
                <th className="px-4 py-3.5 text-right">VC Cost</th>
                <th className="px-4 py-3.5">Date Reserved</th>
                <th className="px-4 py-3.5">Resolution Notes</th>
                {canManage && (
                  <th className="px-5 py-3.5 text-right">Staff Action</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {reservations.map((r) => {
                const canRefund =
                  (canReleaseBenefit &&
                    (r.status === "reserved" ||
                      r.status === "ready_for_collection")) ||
                  (canRefundBenefit &&
                    r.status === "fulfilled" &&
                    viewerId !== r.userId &&
                    viewerId !== r.fulfilledBy);

                return (
                  <tr
                    key={r.id}
                    className="transition-colors hover:bg-muted/50"
                  >
                    <td className="px-5 py-4">
                      <div className="font-bold text-foreground">
                        {canManage && !canFulfill ? (
                          r.itemName
                        ) : (
                          <Link
                            className="underline"
                            href={
                              canManage
                                ? `/rewards/fulfillment?reservation=${encodeURIComponent(r.id)}`
                                : `/rewards/reservations/manage?reservation=${encodeURIComponent(r.id)}`
                            }
                          >
                            {r.itemName}
                          </Link>
                        )}
                      </div>
                      <div className="mt-0.5 text-[11px] text-muted-foreground">
                        <BenefitReservationReference reservation={r} />
                      </div>
                    </td>

                    {canManage && (
                      <td className="px-4 py-4 font-medium text-foreground">
                        {r.userName || "Cohort Student"}
                      </td>
                    )}

                    <td className="px-4 py-4">
                      {r.status === "reserved" && (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700 ring-1 ring-blue-200">
                          <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
                          VC Held (Reserved)
                        </span>
                      )}
                      {r.status === "ready_for_collection" && (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-purple-50 px-2 py-0.5 text-[11px] font-semibold text-purple-700 ring-1 ring-purple-200">
                          <span className="h-1.5 w-1.5 rounded-full bg-purple-500" />
                          Ready for Issuance
                        </span>
                      )}
                      {r.status === "fulfilled" && (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                          Fulfilled (Issued)
                        </span>
                      )}
                      {r.status === "cancelled" && (
                        <span className="inline-flex items-center rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
                          Cancelled
                        </span>
                      )}
                      {r.status === "expired" && <span>Expired</span>}
                      {r.status === "failed" && (
                        <span className="inline-flex items-center rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700 ring-1 ring-rose-200">
                          {r.closeReason?.startsWith("Provider failure: ")
                            ? "Provider failed"
                            : "Delivery failed"}
                        </span>
                      )}
                      {r.status === "refunded" && (
                        <span className="inline-flex items-center rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700 ring-1 ring-amber-200">
                          Refunded
                        </span>
                      )}
                    </td>

                    <td className="px-4 py-4 text-right font-semibold text-foreground">
                      {r.vcPrice} VC
                    </td>

                    <td className="px-4 py-4 text-muted-foreground">
                      {new Date(r.createdAt).toLocaleDateString()}
                    </td>

                    <td className="max-w-xs truncate px-4 py-4 text-muted-foreground">
                      {r.closeReason || (
                        <span className="text-muted-foreground">--</span>
                      )}
                    </td>

                    {canManage && (
                      <td className="px-5 py-4 text-right">
                        {canRefund && (
                          <button
                            type="button"
                            onClick={() => setRefundTarget(r)}
                            className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 transition-colors hover:bg-rose-100"
                          >
                            Reconcile Failure
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {refundTarget && (
        <ProviderFailureDialog
          reservation={refundTarget}
          onClose={() => setRefundTarget(null)}
          onSuccess={() => {
            setRefundTarget(null);
            if (onRefresh) onRefresh();
          }}
        />
      )}
    </>
  );
}
