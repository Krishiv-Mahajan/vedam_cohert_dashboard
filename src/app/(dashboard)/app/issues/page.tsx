import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
// Direct query import keeps the dependency surface minimal across module boundaries.
import { getUserAuthorization } from "@/features/identity/queries/get-user-authorization";
import { AccessDeniedState, ErrorState } from "@/components/shared";
import {
  IssueBankWorkspace,
  canAccessIssueBank,
  canClaimIssues,
  deriveW05Permissions,
  getCuratedIssues,
} from "@/features/contributions";

export const metadata: Metadata = {
  title: "Issue Bank (S08 / F11) | Vedam Cohort Dashboard",
  description:
    "Discover scoped open-source contribution opportunities, verify repository eligibility dates, and coordinate local issue claims.",
};

export default async function LearnerIssueBankPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?returnTo=/app/issues");
  }

  const auth = await getUserAuthorization(supabase, user.id);

  if (auth.error) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <ErrorState
          title="Unable to verify cohort access"
          message="A temporary error occurred while verifying your cohort authorization. Please refresh the page to try again."
        />
      </main>
    );
  }

  if (!canAccessIssueBank(auth)) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <AccessDeniedState
          title="Active enrolment required"
          message="The Issue Bank (S08) is for actively enrolled students, and for authorized issue curators within their assigned scope. Claiming an issue requires active enrolment."
          actionHref="/apply"
          actionLabel="View Application"
        />
      </main>
    );
  }

  const callerMembershipIds = auth.cohortMemberships.map((m) => m.id);
  // Claiming is a member action, so it needs active enrolment even for a
  // curator who is only browsing.
  const hasActiveMembership = canClaimIssues(auth);
  const w05Perms = deriveW05Permissions(auth.activeRoles);

  const issueBankData = await getCuratedIssues(
    callerMembershipIds,
    hasActiveMembership,
  );

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold tracking-wide text-secondary-foreground uppercase">
            Issue Bank (S08 · F11)
          </p>
          <h1 className="mt-1 font-heading text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Find Suitable Issues
          </h1>
          <p className="mt-1.5 max-w-3xl text-sm text-muted-foreground">
            Browse curated open-source issues with clear scope, setup notes, and
            repository eligibility status. Practice repositories are for
            learning only and never promise VC.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {w05Perms.canAccessW05 && (
            <Link
              href="/work/repositories"
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-secondary/70 px-3 py-1.5 text-xs font-semibold text-secondary-foreground hover:bg-secondary"
            >
              <ShieldCheck className="size-3.5" aria-hidden="true" />
              Repository Governance (W05)
            </Link>
          )}
          <Link
            href="/welcome"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            Dashboard
          </Link>
        </div>
      </div>

      <IssueBankWorkspace initialData={issueBankData} />
    </main>
  );
}
