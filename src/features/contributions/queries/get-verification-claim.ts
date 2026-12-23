import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database";
import { evidenceCheckStanding } from "../types/verification";

type ClaimStatus = Database["public"]["Enums"]["contribution_claim_status"];

export interface VerificationClaimDetail {
  claimId: string;
  status: ClaimStatus;
  submittedAt: string | null;
  safeExplanation: string | null;
  issueContext: string | null;
  testNotes: string | null;
  attributionNotes: string | null;
  claimantName: string;
  cohortCode: string;
  repositoryFullName: string;
  pullRequestNumber: number;
  pullRequestTitle: string;
  pullRequestUrl: string;
  pullRequestState: string;
  authors: Array<{ name: string; role: string }>;
  evidenceChecks: Array<{
    checkType: string;
    result: string;
    notes: string | null;
    checkedAt: string;
  }>;
  missingChecks: string[];
  failedChecks: string[];
  assignments: Array<{
    assignmentId: string;
    reviewerId: string;
    reviewerName: string;
    reviewKind: string;
    assignedAt: string;
    endedAt: string | null;
  }>;
  reviews: Array<{
    reviewId: string;
    reviewerName: string;
    reviewKind: string;
    totalScore: number;
    passThreshold: number;
    passed: boolean;
    recommendation: string;
    recommendedTier: string | null;
    rationale: string;
    submittedAt: string;
  }>;
  decisions: Array<{
    decisionId: string;
    decision: string;
    tier: string | null;
    rationale: string;
    safeExplanation: string;
    decidedAt: string;
  }>;
}

/**
 * The claimant is the claim's author. Reading it through the membership row
 * would blank the name for a verification lead, who may read profiles but not
 * another member's membership.
 */
function claimantName(
  authors: DetailRow["contribution_claim_authors"],
): string {
  const list = authors ?? [];
  const primary = list.find((author) => author.role === "author") ?? list[0];

  return primary?.profiles?.full_name ?? "Member without a name";
}

export type VerificationClaimResult =
  { ok: true; claim: VerificationClaimDetail } | { ok: false; message: string };

interface DetailRow {
  id: string;
  status: ClaimStatus;
  submitted_at: string | null;
  safe_explanation: string | null;
  issue_context: string | null;
  test_notes: string | null;
  attribution_notes: string | null;
  pull_requests: {
    number: number;
    title: string;
    html_url: string;
    state: string;
    repositories: { full_name: string } | null;
  } | null;
  cohorts: { code: string } | null;
  contribution_claim_authors: Array<{
    role: string;
    profiles: { full_name: string | null } | null;
  }> | null;
  claim_evidence_checks: Array<{
    check_type: string;
    result: string;
    notes: string | null;
    created_at: string;
  }> | null;
  claim_reviewer_assignments: Array<{
    id: string;
    reviewer_id: string;
    review_kind: string;
    assigned_at: string;
    ended_at: string | null;
    profiles: { full_name: string | null } | null;
  }> | null;
  claim_reviews: Array<{
    id: string;
    review_kind: string;
    total_score: number;
    pass_threshold: number;
    passed: boolean;
    recommendation: string;
    recommended_tier: string | null;
    rationale: string;
    created_at: string;
    profiles: { full_name: string | null } | null;
  }> | null;
  claim_decisions: Array<{
    id: string;
    decision: string;
    tier: string | null;
    rationale: string;
    safe_explanation: string;
    created_at: string;
  }> | null;
}

/**
 * One claim as contribution staff see it (F13 / W05): the evidence, who is
 * assigned, what reviewers decided and the decision history.
 *
 * Row level security decides whether the caller may read this at all; a claim
 * outside the caller's cohorts reads as missing rather than as an error.
 */
export async function getVerificationClaim(
  claimId: string,
): Promise<VerificationClaimResult> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("contribution_claims")
    .select(
      `
      id,
      status,
      submitted_at,
      safe_explanation,
      issue_context,
      test_notes,
      attribution_notes,
      pull_requests ( number, title, html_url, state, repositories ( full_name ) ),
      cohorts ( code ),
      contribution_claim_authors ( role, profiles!contribution_claim_authors_user_id_fkey ( full_name ) ),
      claim_evidence_checks ( check_type, result, notes, created_at ),
      claim_reviewer_assignments ( id, reviewer_id, review_kind, assigned_at, ended_at, profiles!claim_reviewer_assignments_reviewer_id_fkey ( full_name ) ),
      claim_reviews ( id, review_kind, total_score, pass_threshold, passed, recommendation, recommended_tier, rationale, created_at, profiles ( full_name ) ),
      claim_decisions ( id, decision, tier, rationale, safe_explanation, created_at )
    `,
    )
    .eq("id", claimId)
    .maybeSingle();

  if (error) {
    return { ok: false, message: "Could not load this claim just now." };
  }

  if (!data) {
    return {
      ok: false,
      message: "This claim is not in your verification scope.",
    };
  }

  const row = data as unknown as DetailRow;
  const authorCount = row.contribution_claim_authors?.length ?? 1;
  const standing = evidenceCheckStanding(
    (row.claim_evidence_checks ?? []).map((check) => ({
      checkType: check.check_type as never,
      result: check.result as never,
    })),
    authorCount,
  );

  return {
    ok: true,
    claim: {
      claimId: row.id,
      status: row.status,
      submittedAt: row.submitted_at,
      safeExplanation: row.safe_explanation,
      issueContext: row.issue_context,
      testNotes: row.test_notes,
      attributionNotes: row.attribution_notes,
      claimantName: claimantName(row.contribution_claim_authors),
      cohortCode: row.cohorts?.code ?? "—",
      repositoryFullName: row.pull_requests?.repositories?.full_name ?? "—",
      pullRequestNumber: row.pull_requests?.number ?? 0,
      pullRequestTitle: row.pull_requests?.title ?? "Pull request",
      pullRequestUrl: row.pull_requests?.html_url ?? "",
      pullRequestState: row.pull_requests?.state ?? "unknown",
      authors: (row.contribution_claim_authors ?? []).map((author) => ({
        name: author.profiles?.full_name ?? "Member without a name",
        role: author.role,
      })),
      evidenceChecks: (row.claim_evidence_checks ?? []).map((check) => ({
        checkType: check.check_type,
        result: check.result,
        notes: check.notes,
        checkedAt: check.created_at,
      })),
      missingChecks: standing.missing,
      failedChecks: standing.failed,
      assignments: (row.claim_reviewer_assignments ?? []).map((assignment) => ({
        assignmentId: assignment.id,
        reviewerId: assignment.reviewer_id,
        reviewerName: assignment.profiles?.full_name ?? "Member without a name",
        reviewKind: assignment.review_kind,
        assignedAt: assignment.assigned_at,
        endedAt: assignment.ended_at,
      })),
      reviews: (row.claim_reviews ?? []).map((review) => ({
        reviewId: review.id,
        reviewerName: review.profiles?.full_name ?? "Member without a name",
        reviewKind: review.review_kind,
        totalScore: Number(review.total_score),
        passThreshold: Number(review.pass_threshold),
        passed: review.passed,
        recommendation: review.recommendation,
        recommendedTier: review.recommended_tier,
        rationale: review.rationale,
        submittedAt: review.created_at,
      })),
      decisions: (row.claim_decisions ?? []).map((decision) => ({
        decisionId: decision.id,
        decision: decision.decision,
        tier: decision.tier,
        rationale: decision.rationale,
        safeExplanation: decision.safe_explanation,
        decidedAt: decision.created_at,
      })),
    },
  };
}
