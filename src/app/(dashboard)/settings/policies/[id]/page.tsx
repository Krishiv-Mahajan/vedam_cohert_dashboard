import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Inbox } from "lucide-react";
import { EmptyState } from "@/components/shared/EmptyState";
import { getDashboardIdentity } from "@/features/identity/queries/get-dashboard-identity";
import { getPolicies } from "@/features/administration/queries/get-policies";
import { getPolicyVersions } from "@/features/administration/queries/get-policy-versions";
import { getPolicyVersionDetail } from "@/features/administration/queries/get-policy-version-detail";
import { getPolicyDecisions } from "@/features/administration/queries/get-policy-decisions";
import { PolicyDetailView } from "@/features/administration/components/policy-detail-view";
import { canAccessPoliciesAdmin } from "@/features/administration/utils/admin-authorization";
import type {
  PolicyItem,
  PolicyVersionItem,
  PolicyVersionDetail,
} from "@/features/administration/types/policies";

export const dynamic = "force-dynamic";

interface PolicyDetailPageProps {
  params: Promise<{
    id: string;
  }>;
  searchParams: Promise<{
    version?: string;
  }>;
}

export async function generateMetadata({
  params,
}: PolicyDetailPageProps): Promise<Metadata> {
  const { id } = await params;
  const policies = await getPolicies();
  const policy = policies.find((p) => p.id === id || p.key === id);

  if (!policy) {
    return {
      title: "Policy Not Found | Vedam School of Technology",
    };
  }

  return {
    title: `${policy.title} | Policy Management`,
    description: policy.description ?? "Inspect policy versioning and rules.",
  };
}

export default async function PolicyDetailPage({
  params,
  searchParams,
}: PolicyDetailPageProps) {
  const identity = await getDashboardIdentity();
  if (!identity) {
    redirect("/login");
  }
  const { user, authResult } = identity;

  const { id } = await params;
  const resolvedSearchParams = await searchParams;
  const requestedVersionId = resolvedSearchParams.version;

  if (!canAccessPoliciesAdmin(authResult)) {
    redirect("/access-denied");
  }

  const isPlatformAdmin = authResult.activeRoles.some(
    (r) => r.role === "platform_admin",
  );
  const isGovernance =
    isPlatformAdmin ||
    authResult.activeRoles.some((r) => r.role === "governance");

  // 2. Fetch all policies
  const policies = await getPolicies();
  let targetPolicy: PolicyItem | undefined = policies.find(
    (p) => p.id === id || p.key === id,
  );

  let initialVersionDetail: PolicyVersionDetail | null = null;

  // If id is not a policy, check if id is a version ID
  if (!targetPolicy) {
    const versionLookup = await getPolicyVersionDetail(id);
    if (versionLookup) {
      initialVersionDetail = versionLookup;
      targetPolicy = policies.find((p) => p.id === versionLookup.policy_id);
    }
  }

  if (!targetPolicy) {
    return (
      <div className="py-12">
        <main className="mx-auto max-w-xl px-4 text-center sm:px-6">
          <EmptyState
            icon={Inbox}
            title="Policy Not Found"
            description="The requested policy identifier does not exist or your account does not have authorization to view it."
            action={
              <Link
                href="/settings/policies"
                className="inline-flex items-center rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-primary/90"
              >
                Return to Policy Catalogue
              </Link>
            }
          />
        </main>
      </div>
    );
  }

  // 3. Fetch all versions for this policy and all decisions
  const [versionsResult, decisions] = await Promise.all([
    getPolicyVersions({
      policyId: targetPolicy.id,
      limit: 50,
    }),
    getPolicyDecisions(),
  ]);

  const versions: PolicyVersionItem[] = versionsResult.items;

  // 4. Determine which version to inspect
  let targetVersionId = requestedVersionId;
  if (!targetVersionId && initialVersionDetail) {
    targetVersionId = initialVersionDetail.id;
  }
  if (!targetVersionId && versions.length > 0) {
    // Prefer approved active version, otherwise latest version
    const activeVer = versions.find((v) => v.status === "approved");
    targetVersionId = activeVer ? activeVer.id : versions[0].id;
  }

  let selectedVersion: PolicyVersionDetail | null = null;
  if (targetVersionId) {
    if (initialVersionDetail && initialVersionDetail.id === targetVersionId) {
      selectedVersion = initialVersionDetail;
    } else {
      selectedVersion = await getPolicyVersionDetail(targetVersionId);
    }
  }

  return (
    <div className="py-6 sm:py-8">
      {/* Main Content Area */}
      <main className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <PolicyDetailView
          policy={targetPolicy}
          allPolicies={policies}
          versions={versions}
          selectedVersion={selectedVersion}
          decisions={decisions}
          isGovernance={isGovernance}
          currentUserId={user.id}
        />
      </main>
    </div>
  );
}
