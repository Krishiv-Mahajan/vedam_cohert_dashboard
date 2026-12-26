import { createClient } from "@/lib/supabase/server";

export interface MyClaimDecision {
  decisionId: string;
  claimId: string;
  decision: "approved" | "declined";
  tier: string | null;
  safeExplanation: string;
  decidedAt: string;
  filingDeadline: string | null;
  appealId: string | null;
  appealStatus: string | null;
  canAppeal: boolean;
}

/**
 * The caller's own contribution decisions, with the deadline they may appeal by.
 *
 * Read through a command rather than a table: decision rationale is staff-only,
 * so a member reaches their own decision through their claim, and the window and
 * the existing appeal come back computed rather than guessed in the interface.
 */
export async function getMyClaimDecisions(): Promise<{
  decisions: MyClaimDecision[];
  error?: string;
}> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("my_claim_decisions");

    if (error) {
      console.error("[GET_MY_CLAIM_DECISIONS_ERROR]", error.message);
      return {
        decisions: [],
        error: "Could not load your decisions just now.",
      };
    }

    const decisions: MyClaimDecision[] = (data ?? []).map((row) => ({
      decisionId: row.decision_id,
      claimId: row.claim_id,
      decision: row.decision,
      tier: row.tier ?? null,
      safeExplanation: row.safe_explanation,
      decidedAt: row.decided_at,
      filingDeadline: row.filing_deadline ?? null,
      appealId: row.appeal_id ?? null,
      appealStatus: row.appeal_status ?? null,
      canAppeal: row.can_appeal,
    }));

    return { decisions };
  } catch (err) {
    console.error("[GET_MY_CLAIM_DECISIONS_UNEXPECTED]", err);
    return { decisions: [], error: "Could not load your decisions just now." };
  }
}
