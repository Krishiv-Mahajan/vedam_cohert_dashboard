import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, GitPullRequest } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity/queries/get-user-authorization";
import { AccessDeniedState, EmptyState, ErrorState } from "@/components/shared";
import {
  ContributionList,
  canAccessMyContributions,
  getMyClaims,
} from "@/features/contributions";
import { getMyAwards } from "@/features/contributions/queries/get-my-awards";
import { ContributionAwardCard } from "@/features/contributions/components/contribution-award-card";

export const metadata: Metadata = {
  title: "My Contributions (S09 / F12) | Vedam Cohort Dashboard",
  description:
    "Track your own contribution claims, their verification status, and the pull request behind each one.",
};

export default async function MyContributionsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?returnTo=/app/contributions");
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

  if (!canAccessMyContributions(auth)) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <AccessDeniedState
          title="Active enrolment required"
          message="My Contributions (S09) is for actively enrolled students and shows only your own claims. Staff review claims in the verification workspace."
        />
      </main>
    );
  }

  const { claims, error } = await getMyClaims(user.id);
  const { awards } = await getMyAwards();

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold tracking-wide text-secondary-foreground uppercase">
            My Contributions (S09 · F12)
          </p>
          <h1 className="mt-1 font-heading text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Contribution Claims
          </h1>
          <p className="mt-1.5 max-w-3xl text-sm text-muted-foreground">
            Every claim you have recorded, with its verification status. A
            tracked pull request earns nothing until it is merged and verified.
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
        <ErrorState title="Unable to load your contributions" message={error} />
      ) : claims.length === 0 ? (
        <EmptyState
          icon={GitPullRequest}
          title="No contributions recorded yet"
          description="When you record a merged pull request against a curated issue, it appears here with its verification status."
        />
      ) : (
        <ContributionList claims={claims} />
      )}

      {awards.length > 0 && (
        <section className="mt-10">
          <h2 className="font-heading text-lg font-semibold text-foreground">
            Awards
          </h2>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
            One award per verified pull request. A shared award pays each author
            their own share, and a correction appends a linked reversal rather
            than changing what was posted.
          </p>
          <div className="mt-4 space-y-4">
            {awards.map((award) => (
              <ContributionAwardCard key={award.awardId} award={award} />
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
