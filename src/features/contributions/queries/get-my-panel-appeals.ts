import { createClient } from "@/lib/supabase/server";

export interface PanelAppeal {
  appealId: string;
  claimId: string;
  status: string;
  grounds: string;
  additionalEvidence: string | null;
  submittedAt: string | null;
  decidedOutcome: string | null;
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

    const { data: decisions } = await supabase
      .from("appeal_decisions")
      .select("appeal_id, outcome")
      .in("appeal_id", appealIds);

    const outcomeByAppeal = new Map(
      (decisions ?? []).map((row) => [row.appeal_id, row.outcome as string]),
    );

    return {
      appeals: (appeals ?? []).map((row) => ({
        appealId: row.id,
        claimId: row.claim_id,
        status: row.status,
        grounds: row.grounds,
        additionalEvidence: row.additional_evidence ?? null,
        submittedAt: row.submitted_at ?? null,
        decidedOutcome: outcomeByAppeal.get(row.id) ?? null,
      })),
    };
  } catch (err) {
    console.error("[PANEL_APPEALS_UNEXPECTED]", err);
    return { appeals: [], error: "Could not load your appeals just now." };
  }
}
