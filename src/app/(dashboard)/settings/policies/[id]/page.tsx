import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { redirect } from "next/navigation";
import { ArrowLeft, Inbox } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import {
  getPolicies,
  getPolicyVersions,
  getPolicyVersionDetail,
  getPolicyDecisions,
  PolicyDetailView,
  type PolicyItem,
  type PolicyVersionItem,
  type PolicyVersionDetail,
} from "@/features/administration";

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
    title: `${policy.title} | Policy Management (F32)`,
    description: policy.description ?? "Inspect policy versioning and rules.",
  };
}

export default async function PolicyDetailPage({
  params,
  searchParams,
}: PolicyDetailPageProps) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { id } = await params;
  const resolvedSearchParams = await searchParams;
  const requestedVersionId = resolvedSearchParams.version;

  // 1. Evaluate user authorization
  const authResult = await getUserAuthorization(supabase, user.id);
  const isGovernance = authResult.activeRoles.some(
    (r) => r.role === "governance",
  );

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
      <div className="min-h-screen bg-[#FAF8FF]">
        <header className="border-b border-purple-100 bg-white/80 backdrop-blur-md">
          <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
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
                href="/settings/policies"
                className="text-xs font-medium text-purple-600 hover:text-purple-700"
              >
                &larr; Back to Policies
              </Link>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-xl px-4 py-16 text-center sm:px-6">
          <div className="rounded-xl border border-border bg-card p-10 shadow-xs">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-muted">
              <Inbox className="h-6 w-6 text-muted-foreground" />
            </div>
            <h1 className="mt-4 text-lg font-bold text-foreground">
              Policy Not Found
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              The requested policy identifier does not exist or your account
              does not have authorization to view it.
            </p>
            <div className="mt-6">
              <Link
                href="/settings/policies"
                className="inline-flex items-center rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-primary/90"
              >
                Return to Policy Catalogue
              </Link>
            </div>
          </div>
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
              href="/settings/policies"
              className="flex items-center gap-1.5 text-xs font-medium text-gray-600 hover:text-purple-900"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Policy Catalogue</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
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
