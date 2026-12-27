"use server";

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";
import {
  decideAppealFailureMessage,
  parseDecideAppealFormData,
} from "../utils/appeal-decision";

export interface DecideAppealState {
  status: "idle" | "decided" | "error";
  message?: string;
}

/**
 * Records a panelist's decision on an appeal.
 *
 * Eligibility, independence, the appeal's own state, and any award correction
 * on a changed outcome are all executed atomically by `public.decide_appeal`.
 */
export async function decideAppeal(
  _previous: DecideAppealState,
  formData: FormData,
): Promise<DecideAppealState> {
  const parsed = parseDecideAppealFormData(formData);
  if (!parsed.ok) {
    return { status: "error", message: parsed.message };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { status: "error", message: "Sign in to decide an appeal." };
  }

  const { error } = await supabase.rpc("decide_appeal", {
    p_appeal_id: parsed.appealId,
    p_outcome: parsed.outcome,
    p_reason: parsed.reason,
    p_remedy_summary: parsed.remedySummary ?? undefined,
    p_new_tier: parsed.newTier ?? undefined,
  });

  if (error) {
    console.error("[DECIDE_APPEAL_ERROR]", error.code);
    return {
      status: "error",
      message: decideAppealFailureMessage(error.message),
    };
  }

  revalidatePath("/work/appeals");
  revalidatePath("/work/contributions");
  revalidatePath("/app/contributions");
  revalidatePath("/rewards/wallet");
  return {
    status: "decided",
    message:
      parsed.outcome === "changed" && parsed.hasExistingAward
        ? "Decision and award correction recorded."
        : "Decision recorded.",
  };
}
