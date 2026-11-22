import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, GitBranch } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
// Direct query import keeps the dependency surface minimal across module boundaries.
import { getUserAuthorization } from "@/features/identity/queries/get-user-authorization";
import { AccessDeniedState, ErrorState } from "@/components/shared";
import {
  RepositoryGovernanceWorkspace,
  getRepositoriesGovernance,
} from "@/features/contributions";

export const metadata: Metadata = {
  title: "Repository Governance (W05 / F11) | Vedam Cohort Dashboard",
  description:
    "Manage repository eligibility classifications, review revocation history, and curate issues for the Learner Issue Bank.",
};

/**
 * Staff Repository & Issue Governance page (W05 / F11 scope).
 *
 * Security: URL prefix (/work/*) does NOT grant staff authorization.
 * Authorization is verified server-side via active scoped role_grants
 * (technical_lead, track_lead, verification_lead) and enforced in Postgres
 * via RLS and public.classify_repository().
 *
 * Cross-module note: Student project incubation/admission (F23) belongs to
 * Module 07 (Anuruddha) and is intentionally excluded here.
 */
export default async function StaffRepositoryGovernancePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?returnTo=/work/repositories");
  }

  const auth = await getUserAuthorization(supabase, user.id);

  if (auth.error) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <ErrorState
          title="Unable to verify staff authorization"
          message="A temporary error occurred while verifying your staff grants. Please refresh the page to try again."
        />
      </main>
    );
  }

  const governanceData = await getRepositoriesGovernance(auth.activeRoles);

  if (!governanceData.permissions.canAccessW05) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <AccessDeniedState
          title="Staff repository governance access required"
          message="This workspace (W05) requires an active technical_lead, verification_lead, or track_lead role grant."
          actionHref="/app/issues"
          actionLabel="Go to Learner Issue Bank"
        />
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold tracking-wide text-secondary-foreground uppercase">
            Repository Governance (W05 · F11)
          </p>
          <h1 className="mt-1 font-heading text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Repository &amp; Issue Governance
          </h1>
          <p className="mt-1.5 max-w-3xl text-sm text-muted-foreground">
            Review registered repositories, maintain non-retroactive
            effective-dated eligibility classifications, inspect revocation
            history, and curate scoped issues within your authorized tracks and
            repositories.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/app/issues"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
          >
            <GitBranch className="size-3.5" aria-hidden="true" />
            Learner Issue Bank (S08)
          </Link>
          <Link
            href="/welcome"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            Dashboard
          </Link>
        </div>
      </div>

      <RepositoryGovernanceWorkspace initialData={governanceData} />
    </main>
  );
}
