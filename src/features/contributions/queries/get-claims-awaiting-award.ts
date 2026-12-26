import { createClient } from "@/lib/supabase/server";

export interface ClaimAwaitingAward {
  claimId: string;
  status: string;
  submittedAt: string | null;
  pullRequestNumber: number | null;
  pullRequestTitle: string | null;
  pullRequestUrl: string | null;
}

const OPEN_CLAIM_STATUSES = [
  "submitted",
  "evidence_checks",
  "in_review",
  "awaiting_signoff",
  "needs_evidence",
  "held",
] as const;

/**
 * Claims that are still open and have no award yet.
 *
 * A claim that already carries an award is not listed: the award is unique per
 * pull request, so there is nothing left to issue and the correction path owns it
 * from then on.
 */
export async function getClaimsAwaitingAward(): Promise<{
  claims: ClaimAwaitingAward[];
  error?: string;
}> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("contribution_claims")
      .select(
        "id, status, submitted_at, pull_requests(number, title, html_url), contribution_awards(id)",
      )
      .in("status", [...OPEN_CLAIM_STATUSES])
      .order("submitted_at", { ascending: true })
      .limit(100);

    if (error) {
      console.error("[CLAIMS_AWAITING_AWARD_ERROR]", error.code);
      return { claims: [], error: "Could not load claims just now." };
    }

    const claims = (data ?? [])
      .filter(
        (row) =>
          !Array.isArray(row.contribution_awards) ||
          row.contribution_awards.length === 0,
      )
      .map((row) => {
        const pullRequest = Array.isArray(row.pull_requests)
          ? row.pull_requests[0]
          : row.pull_requests;

        return {
          claimId: row.id,
          status: row.status,
          submittedAt: row.submitted_at ?? null,
          pullRequestNumber: pullRequest?.number ?? null,
          pullRequestTitle: pullRequest?.title ?? null,
          pullRequestUrl: pullRequest?.html_url ?? null,
        };
      });

    return { claims };
  } catch (err) {
    console.error("[CLAIMS_AWAITING_AWARD_UNEXPECTED]", err);
    return { claims: [], error: "Could not load claims just now." };
  }
}
