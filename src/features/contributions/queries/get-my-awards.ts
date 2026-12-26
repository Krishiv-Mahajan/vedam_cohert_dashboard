import { createClient } from "@/lib/supabase/server";

export interface MyAward {
  awardId: string;
  claimId: string;
  tier: string;
  totalXp: number;
  totalVc: number;
  myShareBps: number;
  myXp: number;
  myVc: number;
  issuedAt: string;
  sourceUrl: string | null;
  sourceNumber: number | null;
  corrections: Array<{ id: string; reason: string; createdAt: string }>;
}

/**
 * The caller's own awards, with their share and any corrections.
 *
 * A shared award pays each author their own share, so the share is what the
 * member sees, next to the award's total so the split is visible rather than
 * implied.
 */
export async function getMyAwards(): Promise<{
  awards: MyAward[];
  error?: string;
}> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { awards: [], error: "Sign in to see your awards." };
    }

    const { data, error } = await supabase
      .from("contribution_awards")
      .select(
        "id, claim_id, tier, total_xp, total_vc, issued_at, pull_requests(number, html_url), contribution_award_shares(user_id, share_bps, xp_amount, vc_amount), award_corrections(id, reason, created_at)",
      )
      .order("issued_at", { ascending: false });

    if (error) {
      console.error("[MY_AWARDS_ERROR]", error.code);
      return { awards: [], error: "Could not load your awards just now." };
    }

    const awards = (data ?? []).map((row) => {
      const source = Array.isArray(row.pull_requests)
        ? row.pull_requests[0]
        : row.pull_requests;

      const mine = (row.contribution_award_shares ?? []).find(
        (share) => share.user_id === user.id,
      );

      return {
        awardId: row.id,
        claimId: row.claim_id,
        tier: row.tier,
        totalXp: row.total_xp,
        totalVc: row.total_vc,
        myShareBps: mine?.share_bps ?? 0,
        myXp: mine?.xp_amount ?? 0,
        myVc: mine?.vc_amount ?? 0,
        issuedAt: row.issued_at,
        sourceUrl: source?.html_url ?? null,
        sourceNumber: source?.number ?? null,
        corrections: (row.award_corrections ?? []).map((correction) => ({
          id: correction.id,
          reason: correction.reason,
          createdAt: correction.created_at,
        })),
      };
    });

    return { awards };
  } catch (err) {
    console.error("[MY_AWARDS_UNEXPECTED]", err);
    return { awards: [], error: "Could not load your awards just now." };
  }
}
