"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import React, { useState } from "react";
import { useRouter } from "next/navigation";
import type {
  FutureBenefitItem,
  BenefitOfferTerms,
  BenefitReservationItem,
  MemberWalletBalance,
} from "../types/benefits";
import { BenefitOptionForm } from "./benefit-option-form";
import { BenefitTermsDesk } from "./benefit-terms-desk";
import { BenefitCard } from "./benefit-card";
import { FutureBenefitsTable } from "./future-benefits-table";
import { MemberReservationsList } from "./member-reservations-list";
import { ProposeBenefitDialog } from "./propose-benefit-dialog";

interface RewardsHubProps {
  wallet: MemberWalletBalance | null;
  publishedBenefits: FutureBenefitItem[];
  allBenefits: FutureBenefitItem[];
  approvedTerms: BenefitOfferTerms[];
  allTerms: BenefitOfferTerms[];
  viewerId: string;
  canDraftTerms: boolean;
  canApproveTerms: boolean;
  canReleaseBenefit: boolean;
  canRefundBenefit: boolean;
  memberReservations: BenefitReservationItem[];
  allReservations: BenefitReservationItem[];
  isD05Resolved: boolean;
  canManage: boolean;
  canFulfill?: boolean;
  isMember: boolean;
  userRoleLabels: string[];
}

export function RewardsHub({
  wallet,
  publishedBenefits,
  allBenefits,
  approvedTerms,
  allTerms,
  viewerId,
  canDraftTerms,
  canApproveTerms,
  canReleaseBenefit,
  canRefundBenefit,
  memberReservations,
  allReservations,
  isD05Resolved,
  canManage,
  canFulfill = false,
  isMember,
  userRoleLabels,
}: RewardsHubProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<
    "catalogue" | "reservations" | "management"
  >("catalogue");
  const [proposeModalOpen, setProposeModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const availableVc = wallet?.vcAvailable ?? 0;

  // Filter published benefits by search
  const filteredPublished = publishedBenefits.filter(
    (b) =>
      b.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      b.description?.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Future Benefits & Rewards
            </h1>
            {userRoleLabels.length > 0 && (
              <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                {userRoleLabels.join(", ")}
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Activate future passes and sponsored benefits only after real
            rights, quantities, and terms are confirmed.
          </p>
        </div>

        {canDraftTerms && (
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setProposeModalOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-gray-900 px-4 py-2 text-xs font-semibold text-white shadow-card transition-colors hover:bg-gray-800"
            >
              + Propose Future Benefit
            </button>
          </div>
        )}
      </div>

      <Button asChild variant="outline" className="min-h-11">
        <Link href="/rewards/catalogue">Browse all rewards &amp; sizes</Link>
      </Button>

      <Button asChild variant="outline" className="min-h-11">
        <Link href="/rewards/reservations">My reservation requests</Link>
      </Button>

      {canFulfill && (
        <Button asChild variant="outline" className="min-h-11">
          <Link href="/rewards/fulfillment">Reward fulfillment desk</Link>
        </Button>
      )}
      {/* Wallet Balance Cards (Feature F17 / F18 / F37) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-border bg-card p-5 shadow-card">
          <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
            <span>Your credits</span>
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-foreground">
            {availableVc}{" "}
            <span className="text-xs font-bold text-muted-foreground">VC</span>
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">
            Available to spend on passes and rewards
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card p-5 shadow-card">
          <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
            <span>On hold</span>
            <span className="h-2 w-2 rounded-full bg-amber-500" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-foreground">
            {wallet?.vcHeld ?? 0}{" "}
            <span className="text-xs font-bold text-muted-foreground">VC</span>
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">
            Reserved while your reward request is fulfilled
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card p-5 shadow-card">
          <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
            <span>Total earned</span>
            <span className="h-2 w-2 rounded-full bg-blue-500" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-foreground">
            {wallet?.vcPosted ?? 0}{" "}
            <span className="text-xs font-bold text-muted-foreground">VC</span>
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">
            Total credits earned from verified contributions
          </p>
        </div>
      </div>

      {isMember && (wallet?.vcPosted ?? 0) === 0 && (
        <div className="rounded-2xl border border-border bg-muted/50 p-4 text-xs text-muted-foreground">
          <p className="font-semibold text-foreground">
            How to earn your first credits
          </p>
          <p className="mt-1">
            Pick an eligible repository in the{" "}
            <Link
              href="/app/issues"
              className="font-medium text-primary underline underline-offset-2"
            >
              Issue Bank
            </Link>
            , merge a pull request, and file a claim in{" "}
            <Link
              href="/app/contributions"
              className="font-medium text-primary underline underline-offset-2"
            >
              My Contributions
            </Link>
            . Once verified, your credits appear here.
          </p>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="border-b border-border">
        <nav className="flex gap-4">
          <button
            type="button"
            onClick={() => setActiveTab("catalogue")}
            className={`border-b-2 pb-3 text-xs font-semibold transition-colors ${
              activeTab === "catalogue"
                ? "border-gray-900 text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            Confirmed Passes
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("reservations")}
            className={`border-b-2 pb-3 text-xs font-semibold transition-colors ${
              activeTab === "reservations"
                ? "border-gray-900 text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            My Reservations ({memberReservations.length})
          </button>

          {canManage && (
            <button
              type="button"
              onClick={() => setActiveTab("management")}
              className={`flex items-center gap-1.5 border-b-2 pb-3 text-xs font-semibold transition-colors ${
                activeTab === "management"
                  ? "border-gray-900 text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-purple-500" />
              Partnerships Workspace
            </button>
          )}
        </nav>
      </div>

      {/* Tab 1: Member Catalogue (S12) */}
      {activeTab === "catalogue" && (
        <div className="space-y-6">
          <div className="flex items-center justify-between gap-4">
            <div className="relative w-full max-w-sm">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search confirmed passes and benefits..."
                className="w-full rounded-xl border border-border bg-card px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-gray-900 focus:outline-hidden"
              />
            </div>
            <span className="text-xs text-muted-foreground">
              Showing {filteredPublished.length} confirmed offer
              {filteredPublished.length === 1 ? "" : "s"}
            </span>
          </div>

          {filteredPublished.length === 0 ? (
            <div className="rounded-2xl border border-border bg-card p-12 text-center text-xs text-muted-foreground shadow-card">
              {searchQuery
                ? "No confirmed offers matched your search."
                : "No confirmed passes are currently published. Check back soon as organizer agreements are confirmed."}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {filteredPublished.map((benefit) => (
                <BenefitCard
                  key={benefit.id}
                  benefit={benefit}
                  memberAvailableVc={availableVc}
                  isMember={isMember}
                  onReserved={() => router.refresh()}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Member Reservations */}
      {activeTab === "reservations" && (
        <div className="space-y-4">
          <div>
            <h2 className="text-sm font-bold text-foreground">
              Your Pass & Benefit Reservations
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Active holds remain open until confirmed fulfillment. In the event
              of event cancellation or provider failure, your VC is restored in
              full.
            </p>
          </div>

          <MemberReservationsList
            reservations={memberReservations}
            canManage={false}
          />
        </div>
      )}

      {/* Tab 3: Staff Management Workspace (W09) */}
      {activeTab === "management" && canManage && (
        <div className="space-y-8">
          {/* Governance Notice Banner */}
          {!isD05Resolved ? (
            <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5 shadow-card">
              <div className="flex items-center gap-2 text-sm font-bold text-amber-950">
                <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-amber-500" />
                Governance Gate: Decision D05 is Open
              </div>
              <p className="mt-1 text-xs leading-relaxed text-amber-900">
                Decision D05 (Reward offer publication without terms) is
                currently open in governance. In accordance with the Feature
                Book, benefits can be proposed, provider rights verified, and
                capacity confirmed; however, live publication remains blocked
                until an approved policy version ratifies D05.
              </p>
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs text-emerald-900 shadow-card">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              <span>
                <strong>Decision D05 Resolved:</strong> Publication of confirmed
                offers with approved terms is fully operational.
              </span>
            </div>
          )}

          {/* Offers Table */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-foreground">
                  Future Benefits Lifecycle
                </h2>
                <p className="text-xs text-muted-foreground">
                  Manage proposed passes, confirm provider capacity, and link
                  approved offer terms.
                </p>
              </div>
              <span className="text-xs text-muted-foreground">
                {allBenefits.length} total benefit record
                {allBenefits.length === 1 ? "" : "s"}
              </span>
            </div>

            {canDraftTerms && (
              <BenefitOptionForm
                benefits={allBenefits}
                onRefresh={() => router.refresh()}
              />
            )}
            <BenefitTermsDesk
              benefits={allBenefits}
              terms={allTerms}
              viewerId={viewerId}
              canDraft={canDraftTerms}
              canApprove={canApproveTerms}
              onRefresh={() => router.refresh()}
            />
            <FutureBenefitsTable
              benefits={allBenefits}
              approvedTerms={approvedTerms}
              allTerms={allTerms}
              isD05Resolved={isD05Resolved}
              canManage={canDraftTerms}
              onRefresh={() => router.refresh()}
            />
          </div>

          {/* All Reservations & Traceable Failure Reconcile */}
          <div className="space-y-3 border-t border-border pt-4">
            <div>
              <h2 className="text-sm font-bold text-foreground">
                All Benefit Reservations & Provider Reconcile
              </h2>
              <p className="text-xs text-muted-foreground">
                Inspect reservations across all members. Authorize traceable
                refunds and hold releases on organizer or provider failure.
              </p>
            </div>

            <MemberReservationsList
              reservations={allReservations}
              canManage={canManage}
              canFulfill={canFulfill}
              canReleaseBenefit={canReleaseBenefit}
              canRefundBenefit={canRefundBenefit}
              viewerId={viewerId}
              onRefresh={() => router.refresh()}
            />
          </div>
        </div>
      )}

      {/* Propose Modal */}
      {proposeModalOpen && (
        <ProposeBenefitDialog
          onClose={() => setProposeModalOpen(false)}
          onSuccess={() => {
            setProposeModalOpen(false);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}
