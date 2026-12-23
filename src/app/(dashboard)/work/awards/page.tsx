import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, Award } from "lucide-react";

import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity/queries/get-user-authorization";
import { AccessDeniedState, EmptyState, ErrorState } from "@/components/shared";
import { getClaimsAwaitingAward } from "@/features/contributions/queries/get-claims-awaiting-award";

export const metadata: Metadata = {
  title: "Contribution Awards (F15) | Vedam Cohort Dashboard",
  description:
    "Issue one attributable award per verified pull request, and correct an issued award with a linked reversal.",
};

export default async function AwardsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?returnTo=/work/awards");
  }

  const auth = await getUserAuthorization(supabase, user.id);

  if (auth.error) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <ErrorState
          title="Unable to verify access"
          message="A temporary error occurred while verifying your authorization. Please refresh the page to try again."
        />
      </main>
    );
  }

  const isVerificationLead = auth.activeRoles.some(
    (grant) => grant.role === "verification_lead",
  );

  if (!isVerificationLead) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <AccessDeniedState
          title="Verification leads only"
          message="Issuing and correcting contribution awards is restricted to verification leads. Members see their own awards on their contributions page."
        />
      </main>
    );
  }

  const { claims, error } = await getClaimsAwaitingAward();

  return (
    <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold tracking-wide text-secondary-foreground uppercase">
            Contribution awards (F15)
          </p>
          <h1 className="mt-1 font-heading text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Claims awaiting a decision
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">
            One award per pull request. A shared award splits equally across the
            verified authors, and a retried decision resolves to the award that
            already exists.
          </p>
        </div>

        <Link
          href="/welcome"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Dashboard
        </Link>
      </div>

      {error ? (
        <ErrorState title="Unable to load claims" message={error} />
      ) : claims.length === 0 ? (
        <EmptyState
          icon={Award}
          title="No claims awaiting a decision"
          description="Claims that are still open and have no award yet appear here."
        />
      ) : (
        <ul className="divide-y divide-border rounded-2xl border border-border bg-card">
          {claims.map((claim) => (
            <li key={claim.claimId}>
              <Link
                href={`/work/awards/${claim.claimId}`}
                className="flex flex-wrap items-center justify-between gap-3 p-4 transition-colors hover:bg-muted/40"
              >
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-foreground">
                    {claim.pullRequestNumber
                      ? `#${claim.pullRequestNumber} ${claim.pullRequestTitle ?? ""}`
                      : "Claim"}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {claim.status.replace("_", " ")}
                    {claim.submittedAt
                      ? ` · submitted ${new Date(claim.submittedAt).toLocaleDateString()}`
                      : ""}
                  </span>
                </span>
                <span className="text-xs font-semibold text-primary">
                  Decide
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
