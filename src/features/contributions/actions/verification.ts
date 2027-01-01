"use server";

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

type EvidenceCheckType = Database["public"]["Enums"]["evidence_check_type"];
type EvidenceCheckResult = Database["public"]["Enums"]["evidence_check_result"];
type ReviewKind = Database["public"]["Enums"]["review_kind"];
type ReviewRecommendation =
  Database["public"]["Enums"]["review_recommendation"];
type ContributionTier = Database["public"]["Enums"]["contribution_tier"];
type ClaimStatus = Database["public"]["Enums"]["contribution_claim_status"];

export interface VerificationActionResult {
  ok: boolean;
  message: string;
}

const EVIDENCE_TYPES: EvidenceCheckType[] = [
  "membership",
  "merge",
  "repository_eligibility",
  "authenticity",
  "duplicate",
  "attribution",
];

const EVIDENCE_RESULTS: EvidenceCheckResult[] = [
  "pass",
  "fail",
  "needs_evidence",
];

const REVIEW_KINDS: ReviewKind[] = ["primary", "independent", "senior"];

const RECOMMENDATIONS: ReviewRecommendation[] = [
  "recommend_award",
  "recommend_decline",
  "needs_evidence",
];

const TIERS: ContributionTier[] = ["B1", "B2", "B3", "B4"];

/** The statuses a verifier may set by hand, each with a member-facing reason. */
const VERIFIER_STATUSES: ClaimStatus[] = [
  "evidence_checks",
  "in_review",
  "needs_evidence",
  "held",
];

function refusal(message: string): VerificationActionResult {
  return { ok: false, message };
}

async function callerOrNull() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return user ? { supabase, user } : null;
}

function refreshClaim(claimId: string) {
  revalidatePath("/work/contributions");
  revalidatePath(`/work/contributions/${claimId}`);
}

/**
 * Records one evidence check on a claim.
 *
 * The row policy already requires the caller to be verification staff for the
 * claim's cohort, to not be a party to it, and to name themselves as the
 * checker, so this passes the caller's own id rather than trusting the form.
 */
export async function recordEvidenceCheck(input: {
  claimId: string;
  checkType: string;
  result: string;
  notes: string;
}): Promise<VerificationActionResult> {
  const caller = await callerOrNull();

  if (!caller) {
    return refusal("Sign in again to record a check.");
  }

  if (!EVIDENCE_TYPES.includes(input.checkType as EvidenceCheckType)) {
    return refusal("Choose which check you are recording.");
  }

  if (!EVIDENCE_RESULTS.includes(input.result as EvidenceCheckResult)) {
    return refusal("Choose a result for the check.");
  }

  const notes = input.notes.trim();

  if (notes.length > 5000) {
    return refusal("Keep the notes under 5000 characters.");
  }

  const { error } = await caller.supabase.from("claim_evidence_checks").insert({
    claim_id: input.claimId,
    check_type: input.checkType as EvidenceCheckType,
    result: input.result as EvidenceCheckResult,
    notes: notes.length > 0 ? notes : null,
    checked_by: caller.user.id,
  });

  if (error) {
    return refusal(
      "Could not record that check. You may not have verification access to this claim.",
    );
  }

  refreshClaim(input.claimId);

  return { ok: true, message: "Evidence check recorded." };
}

/**
 * Moves a claim to a status a verifier owns, always with the reason the member
 * will read. The command re-checks the grant and records the change.
 */
export async function setClaimVerificationStatus(input: {
  claimId: string;
  status: string;
  safeExplanation: string;
  internalNote: string;
}): Promise<VerificationActionResult> {
  const caller = await callerOrNull();

  if (!caller) {
    return refusal("Sign in again to change the status.");
  }

  if (!VERIFIER_STATUSES.includes(input.status as ClaimStatus)) {
    return refusal("That status is not one a verifier sets by hand.");
  }

  const safeExplanation = input.safeExplanation.trim();

  if (safeExplanation.length < 1) {
    return refusal("Write the reason the member will read.");
  }

  if (safeExplanation.length > 2000) {
    return refusal("Keep the member-facing reason under 2000 characters.");
  }

  const internalNote = input.internalNote.trim();

  const { error } = await caller.supabase.rpc("set_claim_status", {
    p_claim_id: input.claimId,
    p_status: input.status as ClaimStatus,
    p_safe_explanation: safeExplanation,
    p_internal_note: internalNote.length > 0 ? internalNote : undefined,
  });

  if (error) {
    return refusal(
      "Could not change the status. You may not have verification access to this claim.",
    );
  }

  refreshClaim(input.claimId);

  return { ok: true, message: "Claim status updated." };
}

/**
 * Assigns a reviewer. The reviewer is named by their member id: a verification
 * lead cannot list other people's role grants, so the queue does not pretend to
 * offer a picker it cannot fill. The command re-checks that the reviewer is
 * eligible and that the assigner is not the reviewer.
 */
export async function assignClaimReviewer(input: {
  claimId: string;
  reviewerId: string;
  reviewKind: string;
}): Promise<VerificationActionResult> {
  const caller = await callerOrNull();

  if (!caller) {
    return refusal("Sign in again to assign a reviewer.");
  }

  if (!REVIEW_KINDS.includes(input.reviewKind as ReviewKind)) {
    return refusal("Choose the kind of review.");
  }

  const reviewerId = input.reviewerId.trim();

  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      reviewerId,
    )
  ) {
    return refusal("That is not a member id.");
  }

  const { error } = await caller.supabase.rpc("assign_claim_reviewer", {
    p_claim_id: input.claimId,
    p_reviewer_id: reviewerId,
    p_kind: input.reviewKind as ReviewKind,
  });

  if (error) {
    const msg = error.message || "";
    if (msg.includes("Missing role") || msg.includes("verification_lead")) {
      return refusal(
        "Only a staff member with an active verification_lead role grant for this cohort can assign reviewers.",
      );
    }
    if (msg.includes("claim_reviewer_assignments_not_self_check")) {
      return refusal(
        "Separation of duties: you cannot assign yourself as the reviewer.",
      );
    }
    if (msg.includes("authors cannot route their own claim")) {
      return refusal(
        "Separation of duties: claim authors cannot assign reviewers to their own claim.",
      );
    }
    if (msg.includes("not an eligible, unconflicted")) {
      return refusal(
        "That member is not an eligible, unconflicted scorer for this review kind in this claim's cohort/repository (senior reviews require an is_senior scorer grant).",
      );
    }
    return refusal(
      msg ||
        "Could not assign that reviewer. They may not be eligible for this claim.",
    );
  }

  refreshClaim(input.claimId);

  return { ok: true, message: "Reviewer assigned." };
}

/**
 * Submits the caller's own review against the approved rubric.
 *
 * The scores must cover exactly the rubric criteria; the command enforces the
 * maxima, the pass threshold and the reviewer's eligibility, so this only
 * shapes the input.
 */
export async function submitVerificationReview(input: {
  claimId: string;
  assignmentId: string;
  scores: Record<string, { score: number; reason: string }>;
  recommendation: string;
  rationale: string;
  recommendedTier: string;
  criticalFailure: boolean;
  criticalFailureNotes: string;
}): Promise<VerificationActionResult> {
  const caller = await callerOrNull();

  if (!caller) {
    return refusal("Sign in again to submit the review.");
  }

  if (!RECOMMENDATIONS.includes(input.recommendation as ReviewRecommendation)) {
    return refusal("Choose a recommendation.");
  }

  const rationale = input.rationale.trim();

  if (rationale.length < 1) {
    return refusal("Write the rationale for the review.");
  }

  const recommendedTier = input.recommendedTier.trim();

  if (
    recommendedTier.length > 0 &&
    !TIERS.includes(recommendedTier as ContributionTier)
  ) {
    return refusal("That is not a contribution tier.");
  }

  if (
    input.recommendation === "recommend_award" &&
    recommendedTier.length === 0
  ) {
    return refusal(
      "Choose a recommended tier (B1–B4) when recommending an award.",
    );
  }

  if (
    input.recommendation !== "recommend_award" &&
    recommendedTier.length > 0
  ) {
    return refusal(
      "Leave the recommended tier blank unless you are recommending an award.",
    );
  }

  const scores: Record<string, { score: number; reason: string }> = {};

  for (const [key, entry] of Object.entries(input.scores)) {
    if (!Number.isFinite(entry.score) || entry.score < 0) {
      return refusal("Every criterion needs a score of zero or more.");
    }

    const criterionReason = entry.reason.trim() || rationale;
    scores[key] = {
      score: entry.score,
      reason: criterionReason.slice(0, 5000),
    };
  }

  if (Object.keys(scores).length === 0) {
    return refusal("Score at least one criterion.");
  }

  const { error } = await caller.supabase.rpc("submit_claim_review", {
    p_assignment_id: input.assignmentId,
    p_scores: scores,
    p_recommendation: input.recommendation as ReviewRecommendation,
    p_rationale: rationale,
    p_recommended_tier:
      recommendedTier.length > 0
        ? (recommendedTier as ContributionTier)
        : undefined,
    p_critical_failure: input.criticalFailure,
    p_critical_failure_notes:
      input.criticalFailure && input.criticalFailureNotes.trim().length > 0
        ? input.criticalFailureNotes.trim()
        : undefined,
  });

  if (error) {
    const msg = error.message || "";
    if (msg.includes("claim_reviews_tier_check")) {
      return refusal(
        "A recommended tier (B1–B4) is required when recommending an award, and must be blank otherwise.",
      );
    }
    if (msg.includes("claim_reviews_award_requires_pass_check")) {
      return refusal(
        "You can only recommend an award when the total score meets the pass threshold and there is no critical failure.",
      );
    }
    if (msg.includes("claim_reviews_critical_notes_check")) {
      return refusal(
        "Add notes explaining what failed when marking a critical failure.",
      );
    }
    if (msg.includes("exceeds its maximum")) {
      return refusal(msg);
    }
    if (
      msg.includes("active assignment") ||
      msg.includes("Stale authorization")
    ) {
      return refusal(msg);
    }
    return refusal(
      msg ||
        "Could not submit the review. Check your scores, tier, and rationale.",
    );
  }

  refreshClaim(input.claimId);

  return { ok: true, message: "Review submitted." };
}
