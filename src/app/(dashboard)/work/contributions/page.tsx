import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getDashboardIdentity } from "@/features/identity/queries/get-dashboard-identity";
import { AccessDeniedState, ErrorState } from "@/components/shared";
import { getVerificationQueue } from "@/features/contributions/queries/get-verification-queue";
import {
  QUEUE_BUCKET_LABELS,
  type QueueBucket,
} from "@/features/contributions/types/verification";

export const metadata: Metadata = {
  title: "Verification queue | Vedam Cohort Dashboard",
  description:
    "Verify contribution claims: evidence checks, reviewer assignment and the review queue.",
};

const BUCKET_ORDER: QueueBucket[] = [
  "new",
  "checking",
  "reviewing",
  "signoff",
  "waiting_on_member",
  "held",
];

/**
 * Staff contribution verification queue (F13 / W06).
 *
 * Security: the /work/* prefix grants nothing. The page requires an active
 * verification_lead or governance grant, the same pair the claim row policies
 * use, and every read below runs under row level security.
 */
export default async function VerificationQueuePage() {
  const identity = await getDashboardIdentity();
  if (!identity) {
    redirect("/login?returnTo=/work/contributions");
  }
  const { authResult: auth } = identity;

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

  const isVerifier = auth.activeRoles.some(
    (grant) =>
      grant.role === "verification_lead" || grant.role === "governance",
  );

  if (!isVerifier) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <AccessDeniedState
          title="Verification staff only"
          message="This queue lists contribution claims for verification staff. Your account does not hold that grant, so there is nothing here to review."
        />
      </main>
    );
  }

  const queue = await getVerificationQueue();

  if (queue.error) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <ErrorState title="Unable to load the queue" message={queue.error} />
      </main>
    );
  }

  const grouped = BUCKET_ORDER.map((bucket) => ({
    bucket,
    items: queue.items.filter((item) => item.bucket === bucket),
  })).filter((group) => group.items.length > 0);

  const canGovernRepositories = auth.activeRoles.some(
    (grant) =>
      grant.role === "technical_lead" ||
      grant.role === "verification_lead" ||
      grant.role === "track_lead",
  );

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold tracking-wide text-secondary-foreground uppercase">
            Verification queue
          </p>
          <h1 className="mt-1 font-heading text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Contribution verification
          </h1>
          <p className="mt-1.5 max-w-3xl text-sm text-muted-foreground">
            Claims waiting on evidence checks, reviewer assignment and sign-off,
            limited to the cohorts you hold a verification grant for.
          </p>
        </div>
        {canGovernRepositories && (
          <Link
            href="/work/repositories"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            Repository governance
          </Link>
        )}
      </div>

      {queue.items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border px-6 py-12 text-center">
          <p className="text-sm font-medium text-foreground">
            Nothing is waiting on verification.
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Claims appear here once a member submits one.
          </p>
        </div>
      ) : (
        <div className="space-y-8">
          {grouped.map((group) => (
            <section
              key={group.bucket}
              aria-label={QUEUE_BUCKET_LABELS[group.bucket]}
            >
              <h2 className="mb-3 text-sm font-semibold text-foreground">
                {QUEUE_BUCKET_LABELS[group.bucket]}{" "}
                <span className="font-normal text-muted-foreground">
                  ({group.items.length})
                </span>
              </h2>
              <ul className="divide-y divide-border rounded-xl border border-border">
                {group.items.map((item) => (
                  <li key={item.claimId} className="px-4 py-3">
                    <Link
                      href={`/work/contributions/${item.claimId}`}
                      className="flex flex-wrap items-baseline justify-between gap-2 hover:underline"
                    >
                      <span className="text-sm font-medium text-foreground">
                        {item.repositoryFullName} #{item.pullRequestNumber}{" "}
                        <span className="font-normal text-muted-foreground">
                          {item.pullRequestTitle}
                        </span>
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {item.claimantName} · {item.cohortCode}
                      </span>
                    </Link>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {item.missingChecks > 0
                        ? `${item.missingChecks} evidence check${item.missingChecks === 1 ? "" : "s"} outstanding`
                        : "All required evidence checks recorded"}
                      {item.failedChecks > 0
                        ? ` · ${item.failedChecks} failed`
                        : ""}
                      {item.authorCount > 1
                        ? ` · ${item.authorCount} authors`
                        : ""}
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </main>
  );
}
