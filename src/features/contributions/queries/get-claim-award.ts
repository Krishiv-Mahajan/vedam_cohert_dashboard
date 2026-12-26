import { createClient } from "@/lib/supabase/server";

export interface ClaimAward {
  awardId: string;
  claimId: string;
  tier: string;
  totalXp: number;
  totalVc: number;
  issuedAt: string;
  shares: Array<{
    userId: string;
    shareBps: number;
    xpAmount: number;
    vcAmount: number;
  }>;
  corrections: Array<{
    id: string;
    reason: string;
    newTier: string | null;
    createdAt: string;
  }>;
}

/**
 * The award on one claim, with its shares and any corrections.
 *
 * Read through the award's own policies: claim staff and finance see it, and a
 * recipient sees their own. Nothing here widens that.
 */
export async function getClaimAward(claimId: string): Promise<{
  award: ClaimAward | null;
  error?: string;
}> {
  try {
    const supabase = await createClient();
    const { data: awardRow, error: awardError } = await supabase
      .from("contribution_awards")
      .select(
        "id, claim_id, tier, total_xp, total_vc, issued_at, contribution_award_shares(user_id, share_bps, xp_amount, vc_amount), award_corrections(id, reason, new_tier, created_at)",
      )
      .eq("claim_id", claimId)
      .maybeSingle();

    if (awardError) {
      console.error("[CLAIM_AWARD_ERROR]", awardError.code);
      return { award: null, error: "Could not load the award just now." };
    }

    if (!awardRow) {
      return { award: null };
    }

    return {
      award: {
        awardId: awardRow.id,
        claimId: awardRow.claim_id,
        tier: awardRow.tier,
        totalXp: awardRow.total_xp,
        totalVc: awardRow.total_vc,
        issuedAt: awardRow.issued_at,
        shares: (awardRow.contribution_award_shares ?? []).map((share) => ({
          userId: share.user_id,
          shareBps: share.share_bps,
          xpAmount: share.xp_amount,
          vcAmount: share.vc_amount,
        })),
        corrections: (awardRow.award_corrections ?? []).map((correction) => ({
          id: correction.id,
          reason: correction.reason,
          newTier: correction.new_tier ?? null,
          createdAt: correction.created_at,
        })),
      },
    };
  } catch (err) {
    console.error("[CLAIM_AWARD_UNEXPECTED]", err);
    return { award: null, error: "Could not load the award just now." };
  }
}
