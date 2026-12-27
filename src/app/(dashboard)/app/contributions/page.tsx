import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, GitPullRequest } from "lucide-react";
import { getDashboardIdentity } from "@/features/identity/queries/get-dashboard-identity";
import { AccessDeniedState, EmptyState, ErrorState } from "@/components/shared";
import { ContributionList } from "@/features/contributions/components/contribution-list";
import { RecordedPullRequestList } from "@/features/contributions/components/recorded-pull-request-list";
import { canAccessMyContributions } from "@/features/contributions/types/access";
import { CONTRIBUTION_TIME_ZONE_LABEL } from "@/features/contributions/types/claims";
import { getMyClaims } from "@/features/contributions/queries/get-my-claims";
import { getMyRecordedPullRequests } from "@/features/contributions/queries/get-my-recorded-pull-requests";
import { getMyClaimDecisions } from "@/features/contributions/queries/get-my-claim-decisions";
import { AppealDecisionCard } from "@/features/contributions/components/appeal-decision-card";

export const metadata: Metadata = {
  title: "My Contributions | Vedam School of Technology",
  description:
    "Track your pull request contribution claims, their verification status, and the pull request behind each one.",
};

export default async function MyContributionsPage() {
  const identity = await getDashboardIdentity();
  if (!identity) {
    redirect("/login?returnTo=/app/contributions");
  }
  const { user, authResult: auth } = identity;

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
          message="My Contributions is for actively enrolled students and shows only your own claims. Staff review claims in the verification workspace."
        />
      </main>
    );
  }

  const [{ claims, error }, { pullRequests, error: pullRequestsError }] =
    await Promise.all([
      getMyClaims(user.id),
      getMyRecordedPullRequests(user.id),
    ]);
  const { decisions } = await getMyClaimDecisions();

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold tracking-wider text-primary uppercase">
            My Contributions
          </p>
          <h1 className="mt-1 font-heading text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
            Pull Request Claims
          </h1>
          <p className="mt-1.5 max-w-3xl text-sm text-muted-foreground">
            Every pull request claim you have filed, with its verification
            status. A tracked pull request earns nothing until it is merged and
            verified. Local Issue Bank work-intent claims are tracked separately
            on{" "}
            <Link
              href="/app/issues?status=my_claims"
              className="font-semibold text-primary underline"
            >
              My Issue Bank claims
            </Link>
            .
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/app/contributions/pull-requests"
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground shadow-card transition-colors hover:bg-primary/90"
          >
            <GitPullRequest className="size-3.5" aria-hidden="true" />
            Record a Pull Request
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

      <p className="mb-4 text-xs text-muted-foreground">
        {CONTRIBUTION_TIME_ZONE_LABEL}
      </p>

      {error ? (
        <ErrorState title="Unable to load your contributions" message={error} />
      ) : claims.length === 0 ? (
        <EmptyState
          icon={GitPullRequest}
          title="No pull request claims filed yet"
          description={
            pullRequests.length > 0
              ? "Your recorded pull requests are listed below. Filing a claim on one starts verification. Issue Bank work-intent claims are shown separately on the Issue Bank."
              : "When you record a pull request and file a claim on it, it appears here with its verification status. Issue Bank work-intent claims are shown separately on the Issue Bank."
          }
        />
      ) : (
        <ContributionList claims={claims} />
      )}

      <section className="mt-10">
        <h2 className="font-heading text-lg font-semibold text-foreground">
          Recorded pull requests
        </h2>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
          Every pull request recorded against your linked GitHub account,
          whether or not you have filed a claim for it. A claim is what starts
          verification.
        </p>

        <div className="mt-4">
          {pullRequestsError ? (
            <ErrorState
              title="Unable to load your recorded pull requests"
              message={pullRequestsError}
            />
          ) : pullRequests.length === 0 ? (
            <EmptyState
              icon={GitPullRequest}
              title="No pull requests recorded yet"
              description="Record a merged pull request from the issue bank, and it appears here even before you file a claim."
            />
          ) : (
            <RecordedPullRequestList pullRequests={pullRequests} />
          )}
        </div>
      </section>

      <p className="mt-8 text-sm text-muted-foreground">
        Awards for these claims, with your share and any correction history, are
        in your{" "}
        <Link
          href="/rewards/wallet"
          className="font-semibold text-primary underline"
        >
          wallet
        </Link>
        .
      </p>

      {decisions.length > 0 && (
        <section className="mt-10">
          <h2 className="font-heading text-lg font-semibold text-foreground">
            Decisions you can appeal
          </h2>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
            A decision can be appealed once, inside the window the programme
            sets. A filed appeal goes to the panel, and its outcome appears
            here.
          </p>
          <div className="mt-4 space-y-4">
            {decisions.map((decision) => (
              <AppealDecisionCard
                key={decision.decisionId}
                decision={decision}
              />
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
