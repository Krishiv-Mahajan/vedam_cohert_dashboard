import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getDashboardIdentity } from "@/features/identity/queries/get-dashboard-identity";
import { ErrorState } from "@/components/shared";
import { getVerificationClaim } from "@/features/contributions/queries/get-verification-claim";
import { getActiveRubric } from "@/features/contributions/queries/get-active-rubric";
import { VerificationClaimActions } from "@/features/contributions/components/verification-claim-actions";
import { getClaimAward } from "@/features/contributions/queries/get-claim-award";
import {
  normalizeOptionalNote,
  parseClaimIssueContext,
} from "@/features/contributions/types/claims";
import { IssueAwardForm } from "@/features/contributions/components/issue-award-form";
import { CorrectAwardForm } from "@/features/contributions/components/correct-award-form";

export const metadata: Metadata = {
  title: "Scoring and award case | Vedam School of Technology",
};

/**
 * One claim under verification and its award (F13 / F14 / F15, page W07).
 *
 * Security: verification_lead or governance for the claim's cohort, decided by
 * the row policies; a claim outside that scope reads as missing.
 */
export default async function VerificationClaimPage({
  params,
}: {
  params: Promise<{ claimId: string }>;
}) {
  const { claimId } = await params;
  const identity = await getDashboardIdentity();
  if (!identity) {
    redirect(`/login?returnTo=/work/contributions/${claimId}`);
  }
  const { user, authResult: auth } = identity;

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
    redirect("/access-denied");
  }

  const result = await getVerificationClaim(claimId);

  const { award } = result.ok ? await getClaimAward(claimId) : { award: null };

  if (!result.ok) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <ErrorState title="Claim unavailable" message={result.message} />
      </main>
    );
  }

  const claim = result.claim;
  const rubric = await getActiveRubric();
  const submittedContext = parseClaimIssueContext(claim.issueContext);
  const submittedTestNotes = normalizeOptionalNote(claim.testNotes);
  const submittedAttributionNotes = normalizeOptionalNote(
    claim.attributionNotes,
  );
  const hasSubmissionNotes = Boolean(
    submittedContext.linkedIssueUrl ||
    submittedContext.summary ||
    submittedTestNotes ||
    submittedAttributionNotes,
  );

  // The reviewer scores through their own assignment; a verifier who is not
  // assigned sees the evidence and status actions only.
  const ownAssignment = claim.assignments.find(
    (assignment) =>
      assignment.endedAt === null && assignment.reviewerId === user.id,
  );
  const canScore = Boolean(ownAssignment) && rubric.criteria.length > 0;

  return (
    <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
      <Link
        href="/work/contributions"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-3.5" aria-hidden="true" />
        Verification queue
      </Link>

      <h1 className="mt-4 font-heading text-2xl font-bold tracking-tight text-foreground">
        {claim.repositoryFullName} #{claim.pullRequestNumber}
      </h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {claim.pullRequestTitle} · {claim.claimantName} · {claim.cohortCode} ·
        status {claim.status.replace(/_/g, " ")}
      </p>

      <section className="mt-6 rounded-xl border border-border p-4">
        <h2 className="text-sm font-semibold text-foreground">
          Submitted claim notes
        </h2>
        {!hasSubmissionNotes ? (
          <p className="mt-2 text-xs text-muted-foreground">
            No submission notes recorded by the member.
          </p>
        ) : (
          <dl className="mt-3 space-y-3 text-xs">
            {submittedContext.linkedIssueUrl ? (
              <div>
                <dt className="font-semibold text-muted-foreground">
                  Linked issue
                </dt>
                <dd className="mt-0.5">
                  <a
                    className="break-all text-primary underline underline-offset-2 hover:opacity-80"
                    href={submittedContext.linkedIssueUrl}
                    rel="noreferrer"
                    target="_blank"
                  >
                    {submittedContext.linkedIssueUrl}
                  </a>
                </dd>
              </div>
            ) : null}
            {submittedContext.summary ? (
              <div>
                <dt className="font-semibold text-muted-foreground">
                  Summary &amp; issue context
                </dt>
                <dd className="mt-0.5 break-words whitespace-pre-wrap text-foreground">
                  {submittedContext.summary}
                </dd>
              </div>
            ) : null}
            {submittedTestNotes ? (
              <div>
                <dt className="font-semibold text-muted-foreground">
                  Verification &amp; test notes
                </dt>
                <dd className="mt-0.5 break-words whitespace-pre-wrap text-foreground">
                  {submittedTestNotes}
                </dd>
              </div>
            ) : null}
            {submittedAttributionNotes ? (
              <div>
                <dt className="font-semibold text-muted-foreground">
                  Co-author / attribution notes
                </dt>
                <dd className="mt-0.5 break-words whitespace-pre-wrap text-foreground">
                  {submittedAttributionNotes}
                </dd>
              </div>
            ) : null}
          </dl>
        )}
      </section>

      <section className="mt-4 rounded-xl border border-border p-4">
        <h2 className="text-sm font-semibold text-foreground">Evidence</h2>
        {claim.missingChecks.length > 0 && (
          <p className="mt-1 text-xs text-amber-700">
            Outstanding: {claim.missingChecks.join(", ")}
          </p>
        )}
        {claim.failedChecks.length > 0 && (
          <p className="mt-1 text-xs text-red-700">
            Failed: {claim.failedChecks.join(", ")}
          </p>
        )}
        <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
          {claim.evidenceChecks.length === 0 ? (
            <li>No checks recorded yet.</li>
          ) : (
            claim.evidenceChecks.map((check) => (
              <li key={`${check.checkType}-${check.checkedAt}`}>
                {check.checkType.replace(/_/g, " ")}: {check.result}
                {check.notes ? ` — ${check.notes}` : ""}
              </li>
            ))
          )}
        </ul>
      </section>

      <section className="mt-4 rounded-xl border border-border p-4">
        <h2 className="text-sm font-semibold text-foreground">Reviewers</h2>
        <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
          {claim.assignments.length === 0 ? (
            <li>Nobody is assigned yet.</li>
          ) : (
            claim.assignments.map((assignment) => (
              <li key={assignment.assignmentId}>
                {assignment.reviewerName} · {assignment.reviewKind}
                {assignment.endedAt ? " · ended" : " · active"}
              </li>
            ))
          )}
        </ul>
        <ul className="mt-3 space-y-2 text-xs text-muted-foreground">
          {claim.reviews.map((review) => (
            <li key={review.reviewId}>
              {review.reviewerName} scored {review.totalScore} of{" "}
              {review.passThreshold} ({review.reviewKind},{" "}
              {review.passed ? "passed" : "did not pass"},{" "}
              {review.recommendation.replace(/_/g, " ")}
              {review.recommendedTier ? `, ${review.recommendedTier}` : ""})
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-4 rounded-xl border border-border p-4">
        <h2 className="text-sm font-semibold text-foreground">Authors</h2>
        <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
          {claim.authors.map((author) => (
            <li key={`${author.name}-${author.role}`}>
              {author.name} · {author.role}
            </li>
          ))}
        </ul>
      </section>

      <VerificationClaimActions
        claimId={claim.claimId}
        assignmentId={ownAssignment?.assignmentId ?? null}
        rubric={rubric.criteria}
        canScore={canScore}
      />

      {claim.decisions.length > 0 && (
        <section className="mt-4 rounded-xl border border-border p-4">
          <h2 className="text-sm font-semibold text-foreground">Decisions</h2>
          <ul className="mt-2 space-y-2 text-xs text-muted-foreground">
            {claim.decisions.map((decision) => (
              <li key={decision.decisionId}>
                {decision.decision}
                {decision.tier ? ` at ${decision.tier}` : ""} —{" "}
                {decision.safeExplanation}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-4 rounded-xl border border-border p-4">
        <h2 className="text-sm font-semibold text-foreground">
          {award ? "Correct the award" : "Finalise the award"}
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          {award
            ? "A correction appends a linked reversal and re-credits at the tier you choose. Nothing already posted is edited."
            : "Approving issues one award for this pull request and splits it across the verified authors; declining records a decision the member can appeal."}
        </p>

        {award ? (
          <div className="mt-4 space-y-4">
            <div className="rounded-lg border border-border bg-muted/40 p-3 text-xs">
              <p className="font-semibold text-foreground">
                Award · {award.tier}
              </p>
              <p className="mt-1 text-muted-foreground">
                {award.totalXp} XP and {award.totalVc} VC across{" "}
                {award.shares.length}{" "}
                {award.shares.length === 1 ? "author" : "authors"} · issued{" "}
                {new Date(award.issuedAt).toLocaleDateString()}
              </p>
              {award.corrections.length > 0 && (
                <ul className="mt-2 space-y-1 text-muted-foreground">
                  {award.corrections.map((correction) => (
                    <li key={correction.id}>
                      {correction.reason} ·{" "}
                      {new Date(correction.createdAt).toLocaleDateString()}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <CorrectAwardForm
              awardId={award.awardId}
              currentTier={award.tier}
            />
          </div>
        ) : (
          <div className="mt-4">
            <IssueAwardForm claimId={claimId} />
          </div>
        )}
      </section>
    </main>
  );
}
