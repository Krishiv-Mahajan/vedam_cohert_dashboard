import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity/queries/get-user-authorization";
import { AccessDeniedState, ErrorState } from "@/components/shared";
import { getClaimAward } from "@/features/contributions/queries/get-claim-award";
import { IssueAwardForm } from "@/features/contributions/components/issue-award-form";
import { CorrectAwardForm } from "@/features/contributions/components/correct-award-form";

export const metadata: Metadata = {
  title: "Decide a Contribution Claim (F15) | Vedam Cohort Dashboard",
  description:
    "Issue one attributable award for a verified pull request, or correct an issued award.",
};

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function ClaimAwardPage({
  params,
}: {
  params: Promise<{ claimId: string }>;
}) {
  const { claimId } = await params;

  if (!UUID_PATTERN.test(claimId)) {
    notFound();
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect(`/login?returnTo=/work/awards/${claimId}`);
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
          message="Issuing and correcting contribution awards is restricted to verification leads."
        />
      </main>
    );
  }

  const { award, error } = await getClaimAward(claimId);

  if (error) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <ErrorState title="Unable to load the award" message={error} />
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <div className="mb-6">
        <Link
          href="/work/awards"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Awards
        </Link>
        <h1 className="mt-2 font-heading text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          {award ? "Correct the award" : "Decide this claim"}
        </h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          {award
            ? "A correction appends reversal entries. Nothing already posted is edited."
            : "Approving issues one award for this pull request; declining records a decision the member can appeal."}
        </p>
      </div>

      {award ? (
        <section className="space-y-4">
          <div className="rounded-2xl border border-border bg-card p-5 shadow-xs">
            <p className="text-xs font-semibold tracking-wide text-secondary-foreground uppercase">
              Award · {award.tier}
            </p>
            <p className="mt-1 text-sm text-foreground">
              {award.totalXp} XP and {award.totalVc} VC across{" "}
              {award.shares.length}{" "}
              {award.shares.length === 1 ? "author" : "authors"}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Issued {new Date(award.issuedAt).toLocaleDateString()}
            </p>
            {award.corrections.length > 0 && (
              <div className="mt-3 space-y-1 rounded-lg border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
                <p className="font-semibold text-foreground">Corrections</p>
                {award.corrections.map((correction) => (
                  <p key={correction.id}>
                    {correction.reason} ·{" "}
                    {new Date(correction.createdAt).toLocaleDateString()}
                  </p>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-border bg-card p-5 shadow-xs">
            <CorrectAwardForm
              awardId={award.awardId}
              currentTier={award.tier}
            />
          </div>
        </section>
      ) : (
        <div className="rounded-2xl border border-border bg-card p-5 shadow-xs">
          <IssueAwardForm claimId={claimId} />
        </div>
      )}
    </main>
  );
}
