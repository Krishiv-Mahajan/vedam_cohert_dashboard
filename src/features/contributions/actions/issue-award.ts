"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";

export interface IssueAwardState {
  status: "idle" | "issued" | "declined" | "error";
  message?: string;
}

/**
 * Finalises a contribution claim: a declined decision, or an approved one that
 * issues the award.
 *
 * Everything that decides the outcome is the command's: the review gates, the
 * rubric, the tier's policy version, the first-merge bonus and the separation of
 * duties. This action carries the words and an idempotency key, so a double
 * submit returns the award that already exists instead of issuing a second one.
 */
export async function issueAward(
  _previous: IssueAwardState,
  formData: FormData,
): Promise<IssueAwardState> {
  const claimId = String(formData.get("claimId") ?? "").trim();
  const decision = String(formData.get("decision") ?? "").trim();
  const tier = String(formData.get("tier") ?? "").trim();
  const rationale = String(formData.get("rationale") ?? "").trim();
  const safeExplanation = String(formData.get("safeExplanation") ?? "").trim();
  const requestId = String(formData.get("requestId") ?? "").trim();

  if (!claimId) {
    return { status: "error", message: "Choose the claim you are deciding." };
  }

  if (decision !== "approved" && decision !== "declined") {
    return { status: "error", message: "Choose approved or declined." };
  }

  if (decision === "approved" && tier.length === 0) {
    return { status: "error", message: "An approved award needs a tier." };
  }

  if (rationale.length === 0) {
    return { status: "error", message: "Give the internal rationale." };
  }

  if (safeExplanation.length === 0) {
    return {
      status: "error",
      message: "Give the member-facing explanation.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { status: "error", message: "Sign in to decide a claim." };
  }

  const { error } = await supabase.rpc("finalize_contribution_claim", {
    p_claim_id: claimId,
    p_decision: decision,
    p_rationale: rationale,
    p_safe_explanation: safeExplanation,
    p_request_id: requestId.length > 0 ? requestId : randomUUID(),
    p_tier:
      decision === "approved" ? (tier as "B1" | "B2" | "B3" | "B4") : undefined,
  });

  if (error) {
    console.error("[ISSUE_AWARD_ERROR]", error.code, error.message);
    return { status: "error", message: awardFailureMessage(error.message) };
  }

  revalidatePath("/work/contributions");
  revalidatePath("/app/contributions");

  return decision === "approved"
    ? {
        status: "issued",
        message: "Award issued and posted to the member's wallet.",
      }
    : {
        status: "declined",
        message: "Claim declined. The member sees the explanation.",
      };
}

/** Turns a command refusal into a sentence, without echoing database detail. */
function awardFailureMessage(message: string): string {
  if (
    message.includes("Missing required role") ||
    message.includes("Authentication required") ||
    message.includes("not authorized")
  ) {
    return "Only a Verification Lead for this cohort can issue or decline an award.";
  }

  if (message.includes("senior review")) {
    return "Tier B4 requires at least one senior review.";
  }

  if (message.includes("required reviews") || message.includes("review")) {
    return "The claim does not have the reviews the policy requires yet.";
  }

  if (message.includes("exceeds the lowest independent recommendation")) {
    return "The selected tier exceeds the lowest independent reviewer recommendation.";
  }

  if (message.includes("D01")) {
    return "A B1 award is blocked until decision D01 is resolved.";
  }

  if (message.includes("D11")) {
    return "This repository has a revocation classification and is blocked until decision D11 is resolved.";
  }

  if (message.includes("Separation of duties")) {
    return "You cannot decide a claim you are conflicted on.";
  }

  if (message.includes("before the claimant joined")) {
    return "This pull request was merged before the claimant joined the cohort.";
  }

  if (message.includes("not verified on the merge date")) {
    return "The repository was not verified on the pull request's merge date.";
  }

  if (message.includes("evidence checks must pass")) {
    return "All five evidence checks must pass before an award can be approved.";
  }

  if (message.includes("without merge evidence")) {
    return "A claim without merge evidence cannot be approved.";
  }

  if (message.includes("policy")) {
    return "An active contribution awards policy version with this tier's XP and VC values is required.";
  }

  if (message.includes("Shares must list")) {
    return "Award share allocations must include every verified author and total 100%.";
  }

  if (message.includes("was declined")) {
    return "This claim was declined; only a changed appeal outcome reopens it.";
  }

  if (message.includes("cannot be finalized")) {
    return "This claim is no longer open for a decision.";
  }

  if (message.includes("not found")) {
    return "This claim could not be found.";
  }

  return "Could not record the decision. Try again in a moment.";
}
