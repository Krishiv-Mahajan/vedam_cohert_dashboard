import React from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getDashboardIdentity } from "@/features/identity/queries/get-dashboard-identity";
import { getPendingApprovals } from "@/features/administration/queries/get-pending-approvals";
import { getMySubmittedRequests } from "@/features/administration/queries/get-my-submitted-requests";
import { getApprovalHistory } from "@/features/administration/queries/get-approval-history";
import { ApprovalsInbox } from "@/features/administration/components/approvals-inbox";
import {
  VALID_STATUSES,
  type ApprovalKind,
  type ApprovalStatus,
} from "@/features/administration/types/approvals";
import { isAuthorizedForApprovals } from "@/features/administration/utils/approvals-authorization";

export const metadata: Metadata = {
  title: "Operational Approvals (F38) | Vedam School of Technology",
  description:
    "Review desk for operational approvals, financial commitments, and policy exceptions.",
};

const VALID_KINDS: ApprovalKind[] = [
  "budget",
  "quote",
  "commitment",
  "stock_exception",
  "policy_exception",
  "emergency_exception",
];

interface ApprovalsPageProps {
  searchParams: Promise<{
    tab?: string;
    page?: string;
    kind?: string;
    status?: string;
    cohortId?: string;
  }>;
}

export default async function ApprovalsPage({
  searchParams,
}: ApprovalsPageProps) {
  const identity = await getDashboardIdentity();
  if (!identity) {
    redirect("/login");
  }
  const { authResult } = identity;

  if (!isAuthorizedForApprovals(authResult)) {
    redirect("/access-denied");
  }

  const resolvedParams = await searchParams;

  const rawTab = resolvedParams.tab;
  const activeTab: "pending" | "mine" | "history" =
    rawTab === "mine" || rawTab === "history" ? rawTab : "pending";

  const rawPage = parseInt(resolvedParams.page ?? "1", 10);
  const page = isNaN(rawPage) || rawPage < 1 ? 1 : rawPage;

  const rawKind = resolvedParams.kind as ApprovalKind | undefined;
  const kind = rawKind && VALID_KINDS.includes(rawKind) ? rawKind : undefined;

  const rawStatus = resolvedParams.status as ApprovalStatus | undefined;
  const status =
    rawStatus && VALID_STATUSES.includes(rawStatus) ? rawStatus : undefined;

  const cohortId = resolvedParams.cohortId;

  const filterOptions = {
    page,
    limit: 15,
    kind,
    status,
    cohortId,
  };

  let result;
  if (activeTab === "mine") {
    result = await getMySubmittedRequests(filterOptions);
  } else if (activeTab === "history") {
    result = await getApprovalHistory(filterOptions);
  } else {
    result = await getPendingApprovals(filterOptions);
  }

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      {/* Page Header */}
      <section className="flex flex-col gap-1">
        <span className="text-xs font-semibold tracking-wider text-primary uppercase">
          Operations · Approvals
        </span>
        <h1 className="font-heading text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
          Operational Approvals
        </h1>
        <p className="text-sm text-muted-foreground sm:text-base">
          Review and resolve operational approvals, financial commitments, and
          policy exceptions with separation of duties.
        </p>
      </section>

      <ApprovalsInbox
        activeTab={activeTab}
        result={result}
        selectedKind={kind}
        selectedStatus={status}
      />
    </div>
  );
}
