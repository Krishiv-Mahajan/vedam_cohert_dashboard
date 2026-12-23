"use server";

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";

export interface CorrectAwardState {
  status: "idle" | "corrected" | "error";
  message?: string;
}

/**
 * Corrects an issued award.
 *
 * The command appends reversal entries and a correction row; nothing already
 * posted is edited. What it refuses is a correction by one of the claim's own
 * authors, not by the lead who issued the award: a lead may correct an award
 * they issued themselves.
 *
 * The tier is required. The command reverses every posting and re-credits only
 * when it is given a tier, so a correction with no tier would leave the member at
 * zero; the form always sends one, defaulting to the award's current tier.
 */
export async function correctAward(
  _previous: CorrectAwardState,
  formData: FormData,
): Promise<CorrectAwardState> {
  const awardId = String(formData.get("awardId") ?? "").trim();
  const reason = String(formData.get("reason") ?? "").trim();
  const newTier = String(formData.get("newTier") ?? "").trim();
  const appealDecisionId = String(
    formData.get("appealDecisionId") ?? "",
  ).trim();

  if (!awardId) {
    return { status: "error", message: "Choose the award you are correcting." };
  }

  if (reason.length === 0) {
    return { status: "error", message: "Give the reason for the correction." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { status: "error", message: "Sign in to correct an award." };
  }

  const { error } = await supabase.rpc("correct_contribution_award", {
    p_award_id: awardId,
    p_reason: reason,
    p_appeal_decision_id:
      appealDecisionId.length > 0 ? appealDecisionId : undefined,
    p_new_tier:
      newTier.length > 0 ? (newTier as "B1" | "B2" | "B3" | "B4") : undefined,
  });

  if (error) {
    console.error("[CORRECT_AWARD_ERROR]", error.code);
    return {
      status: "error",
      message: correctionFailureMessage(error.message),
    };
  }

  revalidatePath("/work/contributions");
  revalidatePath("/app/contributions");
  return { status: "corrected", message: "Correction recorded and posted." };
}

function correctionFailureMessage(message: string): string {
  if (message.includes("Separation of duties")) {
    return "You cannot correct an award on a claim you are an author of.";
  }

  if (message.includes("changed outcome")) {
    return "A correction needs a changed appeal decision for this claim.";
  }

  if (message.includes("D01")) {
    return "A B1 correction is blocked until decision D01 is resolved.";
  }

  return "Could not record the correction. Try again in a moment.";
}
