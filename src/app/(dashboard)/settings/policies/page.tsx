import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { redirect } from "next/navigation";
import {
  ArrowLeft,
  User,
  Shield,
  Layers,
  GraduationCap,
  FileSpreadsheet,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import {
  getPolicies,
  getActivePolicyVersions,
  getPolicyVersions,
  getPolicyDecisions,
  PoliciesInbox,
  POLICY_VERSION_STATUSES,
  type PolicyVersionStatus,
} from "@/features/administration";

export const metadata: Metadata = {
  title: "Policy Management (F32) | Vedam School of Technology",
  description:
    "Authoritative governance policy catalogue, version approvals, and launch decision register.",
};

interface PoliciesPageProps {
  searchParams: Promise<{
    tab?: string;
    page?: string;
    status?: string;
    policyId?: string;
  }>;
}

export default async function SettingsPoliciesPage({
  searchParams,
}: PoliciesPageProps) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  // 1. Evaluate user authorization & governance role
  const authResult = await getUserAuthorization(supabase, user.id);
  const isGovernance = authResult.activeRoles.some(
    (r) => r.role === "governance",
  );

  // 2. Parse query parameters
  const resolvedParams = await searchParams;

  const rawTab = resolvedParams.tab;
  const activeTab: "catalogue" | "versions" | "decisions" =
    rawTab === "versions" || rawTab === "decisions" ? rawTab : "catalogue";

  const rawPage = parseInt(resolvedParams.page ?? "1", 10);
  const page = isNaN(rawPage) || rawPage < 1 ? 1 : rawPage;

  const rawStatus = resolvedParams.status as PolicyVersionStatus | undefined;
  const status =
    rawStatus && POLICY_VERSION_STATUSES.includes(rawStatus)
      ? rawStatus
      : undefined;

  const policyId = resolvedParams.policyId;

  // 3. Fetch data in parallel
  const [policies, activeVersions, versionsResult, decisions] =
    await Promise.all([
      getPolicies(),
      getActivePolicyVersions(),
      getPolicyVersions({
        page,
        limit: 15,
        status,
        policyId: policyId && policyId !== "all" ? policyId : undefined,
      }),
      getPolicyDecisions(),
    ]);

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
              Policy &amp; Governance Desk (A04)
            </span>
          </div>

          <div className="flex items-center gap-4">
            <Link
              href="/welcome"
              className="flex items-center gap-1.5 text-xs font-medium text-gray-600 hover:text-purple-900"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Dashboard</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Navigation Breadcrumb / Settings Navigation */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-gray-200 pb-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-gray-900 sm:text-2xl">
              Policy Versioning &amp; Approvals (F32)
            </h1>
            <p className="mt-1 text-xs text-gray-500">
              Maintain explicit, versioned, and effective-dated policy rules,
              conduct governance reviews, and manage the launch decisions
              register.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/settings/profile"
              className="flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
            >
              <User className="h-3.5 w-3.5 text-gray-500" />
              <span>Profile</span>
            </Link>
            <Link
              href="/settings/roles"
              className="flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
            >
              <Shield className="h-3.5 w-3.5 text-gray-500" />
              <span>Roles &amp; Access</span>
            </Link>
            <Link
              href="/approvals"
              className="flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
            >
              <Layers className="h-3.5 w-3.5 text-gray-500" />
              <span>Approvals</span>
            </Link>
            <Link
              href="/settings/cohorts"
              className="flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
            >
              <GraduationCap className="h-3.5 w-3.5 text-gray-500" />
              <span>Cohorts</span>
            </Link>
            <Link
              href="/settings/imports"
              className="flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-gray-500" />
              <span>Imports</span>
            </Link>
          </div>
        </div>

        {/* Governance Authority Notice if not governance */}
        {!isGovernance && (
          <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-xs text-amber-900">
            <span className="font-semibold">Notice:</span> You are viewing the
            policy catalogue under read-only permissions. Creating policy
            drafts, submitting reviews, approving versions, and recording
            comments require an active <strong>governance</strong> role grant.
          </div>
        )}

        {/* Policies Inbox Desk */}
        <PoliciesInbox
          policies={policies}
          activeVersions={activeVersions}
          versionsResult={versionsResult}
          decisions={decisions}
          activeTab={activeTab}
          selectedStatus={status}
          selectedPolicyId={policyId}
          isGovernance={isGovernance}
        />
      </main>
    </div>
  );
}
