import React from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminSubNav } from "@/components/layout";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import {
  getPolicies,
  getActivePolicyVersions,
  getPolicyVersions,
  getPolicyDecisions,
  PoliciesInbox,
  POLICY_VERSION_STATUSES,
  canAccessPoliciesAdmin,
  getAdminSubNavCapabilities,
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
  if (!canAccessPoliciesAdmin(authResult)) {
    redirect("/access-denied");
  }

  const isPlatformAdmin = authResult.activeRoles.some(
    (r) => r.role === "platform_admin",
  );
  const isGovernance =
    isPlatformAdmin ||
    authResult.activeRoles.some((r) => r.role === "governance");
  const navCapabilities = getAdminSubNavCapabilities(authResult);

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
    <div className="py-6 sm:py-8">
      {/* Main Content Area */}
      <main className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <AdminSubNav className="mb-6" capabilities={navCapabilities} />

        {/* Title */}
        <div className="mb-6">
          <h1 className="font-heading text-xl font-bold tracking-tight text-foreground sm:text-2xl">
            Policy Versioning &amp; Approvals (F32)
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Maintain explicit, versioned, and effective-dated policy rules,
            conduct governance reviews, and manage the launch decisions
            register.
          </p>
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
