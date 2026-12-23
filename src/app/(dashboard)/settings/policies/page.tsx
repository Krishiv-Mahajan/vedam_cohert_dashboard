import React from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getDashboardIdentity } from "@/features/identity/queries/get-dashboard-identity";
import { getPolicies } from "@/features/administration/queries/get-policies";
import { getActivePolicyVersions } from "@/features/administration/queries/get-active-policy-versions";
import { getPolicyVersions } from "@/features/administration/queries/get-policy-versions";
import { getPolicyDecisions } from "@/features/administration/queries/get-policy-decisions";
import { PoliciesInbox } from "@/features/administration/components/policies-inbox";
import {
  POLICY_VERSION_STATUSES,
  type PolicyVersionStatus,
} from "@/features/administration/types/policies";
import { canAccessPoliciesAdmin } from "@/features/administration/utils/admin-authorization";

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
  const identity = await getDashboardIdentity();
  if (!identity) {
    redirect("/login");
  }
  const { authResult } = identity;

  if (!canAccessPoliciesAdmin(authResult)) {
    redirect("/access-denied");
  }

  const isGovernance = authResult.activeRoles.some(
    (r) => r.role === "governance" && r.scope_type === "global",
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
    <div className="flex flex-col gap-6">
      {/* Page Header */}
      <section className="flex flex-col gap-1">
        <span className="text-xs font-semibold tracking-wider text-primary uppercase">
          Settings · Policies
        </span>
        <h1 className="font-heading text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
          Policies &amp; Governance
        </h1>
        <p className="text-sm text-muted-foreground sm:text-base">
          Maintain explicit, versioned, and effective-dated policy rules,
          conduct governance reviews, and manage the launch decisions register.
        </p>
      </section>

      {/* Governance Authority Notice if not governance */}
      {!isGovernance && (
        <div className="rounded-xl border border-[#fef3c7] bg-[#fef3c7] p-4 text-xs font-medium text-[#92400e]">
          <span className="font-semibold">Notice:</span> You are viewing the
          policy catalogue under read-only permissions. Creating policy drafts,
          submitting reviews, approving versions, and recording comments require
          an active <strong>governance</strong> role grant.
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
    </div>
  );
}
