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
 * posted is edited. Self-correction and a correction with no changed appeal
 * decision behind it are both refused there, not here.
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

  revalidatePath("/work/awards");
  revalidatePath("/app/contributions");
  return { status: "corrected", message: "Correction recorded and posted." };
}

function correctionFailureMessage(message: string): string {
  if (message.includes("Separation of duties")) {
    return "You cannot correct an award on your own claim.";
  }

  if (message.includes("changed outcome")) {
    return "A correction needs a changed appeal decision for this claim.";
  }

  if (message.includes("D01")) {
    return "A B1 correction is blocked until decision D01 is resolved.";
  }

  return "Could not record the correction. Try again in a moment.";
}
