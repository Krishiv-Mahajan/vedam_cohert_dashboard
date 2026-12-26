"use server";

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";

export interface DecideAppealState {
  status: "idle" | "decided" | "error";
  message?: string;
}

/**
 * Records a panelist's decision on an appeal.
 *
 * Eligibility, independence and the appeal's own state are all checked by the
 * command; this action only carries the words and the outcome.
 */
export async function decideAppeal(
  _previous: DecideAppealState,
  formData: FormData,
): Promise<DecideAppealState> {
  const appealId = String(formData.get("appealId") ?? "").trim();
  const outcome = String(formData.get("outcome") ?? "").trim();
  const reason = String(formData.get("reason") ?? "").trim();
  const remedySummary = String(formData.get("remedySummary") ?? "").trim();

  if (!appealId) {
    return { status: "error", message: "Choose the appeal you are deciding." };
  }

  if (outcome !== "upheld" && outcome !== "changed") {
    return { status: "error", message: "Choose upheld or changed." };
  }

  if (reason.length === 0) {
    return { status: "error", message: "Give the reason for the decision." };
  }

  if (outcome === "changed" && remedySummary.length === 0) {
    return {
      status: "error",
      message: "A changed decision needs a summary of the remedy.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { status: "error", message: "Sign in to decide an appeal." };
  }

  const { error } = await supabase.rpc("decide_appeal", {
    p_appeal_id: appealId,
    p_outcome: outcome as "upheld" | "changed",
    p_reason: reason,
    p_remedy_summary: remedySummary.length > 0 ? remedySummary : undefined,
  });

  if (error) {
    console.error("[DECIDE_APPEAL_ERROR]", error.code);
    return {
      status: "error",
      message: error.message.includes("only an eligible, independent panelist")
        ? "You are not an eligible panelist for this appeal."
        : error.message.includes("not ready for a decision")
          ? "This appeal is not open for a decision yet."
          : "Could not record the decision. Try again in a moment.",
    };
  }

  revalidatePath("/work/appeals");
  return { status: "decided", message: "Decision recorded." };
}
