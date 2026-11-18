import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  getPendingApprovals,
  getMySubmittedRequests,
  getApprovalHistory,
  ApprovalsInbox,
  VALID_STATUSES,
} from "@/features/administration";
import type { ApprovalKind, ApprovalStatus } from "@/features/administration";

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
    <div className="min-h-screen bg-[#FAF8FF]">
      {/* Top Header */}
      <header className="border-b border-purple-100 bg-white/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <Link href="/welcome">
              <Image
                src="/brand/vedam-logo.png"
                alt="Vedam School of Technology"
                width={140}
                height={40}
                className="h-8 w-auto object-contain"
                priority
              />
            </Link>
            <span className="text-gray-300">|</span>
            <span className="text-xs font-semibold tracking-wide text-purple-900 uppercase">
              Operations & Governance (F38)
            </span>
          </div>

          <div className="flex items-center gap-4">
            <Link
              href="/welcome"
              className="text-xs font-medium text-purple-600 hover:text-purple-700"
            >
              &larr; Back to Dashboard
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
        <ApprovalsInbox
          activeTab={activeTab}
          result={result}
          selectedKind={kind}
          selectedStatus={status}
        />
      </main>
    </div>
  );
}
