import { createClient } from "@/lib/supabase/server";
import type { PortfolioCandidate } from "../types/portfolio";

/**
 * The work a member is allowed to put on their portfolio. The guard on
 * portfolio_items accepts exactly these four sources and proves ownership, so
 * the picker offers nothing the database would refuse.
 *
 * Projects are left out of this first slice: membership is checked by a private
 * helper, and the read path for a member's own projects needs confirming
 * before the picker can offer them honestly.
 */
export async function getPortfolioCandidates(
  addedSourceIds: string[],
): Promise<{ candidates: PortfolioCandidate[]; error: string | null }> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { candidates: [], error: "Sign in to see your evidence." };
  }

  const { data: memberships, error: membershipError } = await supabase
    .from("cohort_memberships")
    .select("id")
    .eq("user_id", user.id);

  if (membershipError) {
    return {
      candidates: [],
      error: "Could not load your membership just now.",
    };
  }

  const membershipIds = (memberships ?? []).map((row) => row.id);
  if (membershipIds.length === 0) {
    return { candidates: [], error: null };
  }

  const added = new Set(addedSourceIds);

  const [learning, assessments, awards] = await Promise.all([
    supabase
      .from("learning_submissions")
      .select("id, accepted_at, missions ( code, day_number )")
      .in("membership_id", membershipIds)
      .eq("status", "accepted")
      .order("accepted_at", { ascending: false })
      .limit(50),
    supabase
      .from("assessment_submissions")
      .select(
        "id, attempt_number, assessment_definitions ( title, day_number )",
      )
      .in("membership_id", membershipIds)
      .eq("status", "evaluated")
      .limit(25),
    supabase
      .from("contribution_award_shares")
      .select(
        "award_id, contribution_awards ( tier, pull_requests ( number, title ) )",
      )
      .eq("user_id", user.id)
      .limit(50),
  ]);

  const candidates: PortfolioCandidate[] = [];

  for (const row of (learning.data ?? []) as unknown as Array<{
    id: string;
    missions: { code: string; day_number: number } | null;
  }>) {
    candidates.push({
      sourceType: "learning_submission",
      sourceId: row.id,
      title: row.missions
        ? `${row.missions.code} · day ${row.missions.day_number}`
        : "Learning evidence",
      detail: "Accepted learning evidence",
      added: added.has(row.id),
    });
  }

  for (const row of (assessments.data ?? []) as unknown as Array<{
    id: string;
    attempt_number: number;
    assessment_definitions: { title: string; day_number: number } | null;
  }>) {
    candidates.push({
      sourceType: "assessment",
      sourceId: row.id,
      title: row.assessment_definitions?.title ?? "Assessment submission",
      detail: `Attempt ${row.attempt_number}`,
      added: added.has(row.id),
    });
  }

  for (const row of (awards.data ?? []) as unknown as Array<{
    award_id: string;
    contribution_awards: {
      tier: string;
      pull_requests: { number: number; title: string } | null;
    } | null;
  }>) {
    const pullRequest = row.contribution_awards?.pull_requests;
    candidates.push({
      sourceType: "contribution_award",
      sourceId: row.award_id,
      title: pullRequest
        ? `#${pullRequest.number} ${pullRequest.title}`
        : "Contribution award",
      detail: row.contribution_awards
        ? `Verified contribution, tier ${row.contribution_awards.tier}`
        : "Verified contribution",
      added: added.has(row.award_id),
    });
  }

  return { candidates, error: null };
}
