import React from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  getPendingApprovals,
  getMySubmittedRequests,
  getApprovalHistory,
  ApprovalsInbox,
  VALID_STATUSES,
  isAuthorizedForApprovals,
} from "@/features/administration";
import type { ApprovalKind, ApprovalStatus } from "@/features/administration";
import { getUserAuthorization } from "@/features/identity/queries/get-user-authorization";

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
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const authResult = await getUserAuthorization(supabase, user.id);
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
    <main className="mx-auto max-w-6xl">
      <ApprovalsInbox
        activeTab={activeTab}
        result={result}
        selectedKind={kind}
        selectedStatus={status}
      />
    </main>
  );
}
