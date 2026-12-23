"use server";

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";
import { appealFailureMessage } from "../utils/appeal-failure-message";

export interface SubmitAppealState {
  status: "idle" | "submitted" | "error";
  message?: string;
}

/**
 * Files an appeal on one of the caller's own decisions.
 *
 * The window, the ownership check and the duplicate check are all in the
 * command; this action only carries the words. Every refusal comes back as a
 * sentence, because the reasons a member can hit are all things they can act on.
 */
export async function submitAppeal(
  _previous: SubmitAppealState,
  formData: FormData,
): Promise<SubmitAppealState> {
  const decisionId = String(formData.get("decisionId") ?? "").trim();
  const grounds = String(formData.get("grounds") ?? "").trim();
  const additionalEvidence = String(
    formData.get("additionalEvidence") ?? "",
  ).trim();

  if (!decisionId) {
    return {
      status: "error",
      message: "Choose the decision you are appealing.",
    };
  }

  if (grounds.length === 0) {
    return { status: "error", message: "Give the grounds for the appeal." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { status: "error", message: "Sign in to appeal a decision." };
  }

  const { error } = await supabase.rpc("submit_contribution_appeal", {
    p_claim_decision_id: decisionId,
    p_grounds: grounds,
    p_additional_evidence:
      additionalEvidence.length > 0 ? additionalEvidence : undefined,
  });

  if (error) {
    console.error("[SUBMIT_APPEAL_ERROR]", error.code);
    return { status: "error", message: appealFailureMessage(error.message) };
  }

  revalidatePath("/app/contributions");
  return {
    status: "submitted",
    message: "Appeal filed. The panel sees it from here.",
  };
}
