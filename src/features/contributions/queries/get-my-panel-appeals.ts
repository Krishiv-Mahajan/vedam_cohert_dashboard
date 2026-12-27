import { createClient } from "@/lib/supabase/server";

export interface PanelAppealAwardSummary {
  awardId: string;
  tier: string;
  totalXp: number;
  totalVc: number;
}

export interface PanelAppeal {
  appealId: string;
  claimId: string;
  status: string;
  grounds: string;
  additionalEvidence: string | null;
  submittedAt: string | null;
  decidedOutcome: string | null;
  award: PanelAppealAwardSummary | null;
  appliedCorrectionTier: string | null;
  hasAppliedCorrection: boolean;
}

/**
 * Appeals the caller is an active panelist on.
 *
 * Read through two selects rather than a nested one: the assignment is what
 * grants the panelist the read, and the row-level policy on appeals answers with
 * only the appeals that panelist is assigned to.
 */
export async function getMyPanelAppeals(): Promise<{
  appeals: PanelAppeal[];
  error?: string;
}> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { appeals: [], error: "Sign in to review appeals." };
    }

    const { data: assignments, error: assignmentError } = await supabase
      .from("appeal_panel_assignments")
      .select("appeal_id")
      .eq("panelist_id", user.id)
      .is("ended_at", null);

    if (assignmentError) {
      console.error("[PANEL_ASSIGNMENTS_ERROR]", assignmentError.code);
      return { appeals: [], error: "Could not load your appeals just now." };
    }

    const appealIds = (assignments ?? []).map((row) => row.appeal_id);

    if (appealIds.length === 0) {
      return { appeals: [] };
    }

    const { data: appeals, error: appealError } = await supabase
      .from("appeals")
      .select(
        "id, claim_id, status, grounds, additional_evidence, submitted_at",
      )
      .in("id", appealIds)
      .order("submitted_at", { ascending: true });

    if (appealError) {
      console.error("[PANEL_APPEALS_ERROR]", appealError.code);
      return { appeals: [], error: "Could not load your appeals just now." };
    }

    const claimIds = Array.from(
      new Set((appeals ?? []).map((row) => row.claim_id)),
    );

    const [{ data: decisions }, { data: awards }] = await Promise.all([
      supabase
        .from("appeal_decisions")
        .select("id, appeal_id, outcome")
        .in("appeal_id", appealIds),
      claimIds.length > 0
        ? supabase
            .from("contribution_awards")
            .select("id, claim_id, tier, total_xp, total_vc")
            .in("claim_id", claimIds)
        : Promise.resolve({ data: [] }),
    ]);

    const outcomeByAppeal = new Map(
      (decisions ?? []).map((row) => [row.appeal_id, row.outcome as string]),
    );
    const decisionIdByAppeal = new Map(
      (decisions ?? []).map((row) => [row.appeal_id, row.id]),
    );
    const decisionIds = (decisions ?? []).map((row) => row.id);

    const { data: corrections } =
      decisionIds.length > 0
        ? await supabase
            .from("award_corrections")
            .select("appeal_decision_id, new_tier")
            .in("appeal_decision_id", decisionIds)
        : { data: [] };

    const correctionByDecisionId = new Map<string, string | null>();
    for (const row of corrections ?? []) {
      if (row.appeal_decision_id) {
        correctionByDecisionId.set(
          row.appeal_decision_id,
          row.new_tier ?? null,
        );
      }
    }

    const awardByClaim = new Map<string, PanelAppealAwardSummary>();
    for (const row of awards ?? []) {
      awardByClaim.set(row.claim_id, {
        awardId: row.id,
        tier: row.tier,
        totalXp: row.total_xp,
        totalVc: row.total_vc,
      });
    }

    return {
      appeals: (appeals ?? []).map((row) => {
        const decisionId = decisionIdByAppeal.get(row.id);
        const hasAppliedCorrection =
          decisionId !== undefined && correctionByDecisionId.has(decisionId);
        return {
          appealId: row.id,
          claimId: row.claim_id,
          status: row.status,
          grounds: row.grounds,
          additionalEvidence: row.additional_evidence ?? null,
          submittedAt: row.submitted_at ?? null,
          decidedOutcome: outcomeByAppeal.get(row.id) ?? null,
          award: awardByClaim.get(row.claim_id) ?? null,
          appliedCorrectionTier: hasAppliedCorrection
            ? (correctionByDecisionId.get(decisionId) ?? null)
            : null,
          hasAppliedCorrection,
        };
      }),
    };
  } catch (err) {
    console.error("[PANEL_APPEALS_UNEXPECTED]", err);
    return { appeals: [], error: "Could not load your appeals just now." };
  }
}
