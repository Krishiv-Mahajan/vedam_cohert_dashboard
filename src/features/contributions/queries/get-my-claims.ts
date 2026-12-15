import { createClient } from "@/lib/supabase/server";
import { mapClaimRow, type ClaimRowInput, type MyClaim } from "../types/claims";

export interface MyClaimsResult {
  claims: MyClaim[];
  error: string | null;
}

/**
 * The member's own claims (F12 / S09). The row policies already limit this to
 * the claimant, so the membership filter here is for a cheap, explicit scope
 * rather than for security.
 *
 * Tier is not read here on purpose: claim_decisions is readable by contribution
 * staff only, so the member sees the decision through the claim status and its
 * safe explanation.
 */
export async function getMyClaims(userId?: string): Promise<MyClaimsResult> {
  const supabase = await createClient();

  // The page has already resolved the caller, so it passes the id in and this
  // query does not repeat the auth round trip. Called without one, it resolves
  // the caller itself.
  let callerId = userId ?? null;

  if (!callerId) {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { claims: [], error: "Sign in to see your contributions." };
    }

    callerId = user.id;
  }

  const { data: memberships, error: membershipError } = await supabase
    .from("cohort_memberships")
    .select("id")
    .eq("user_id", callerId);

  if (membershipError) {
    return {
      claims: [],
      error: "Could not load your cohort membership just now.",
    };
  }

  const membershipIds = (memberships ?? []).map((row) => row.id);
  if (membershipIds.length === 0) {
    return { claims: [], error: null };
  }

  const { data, error } = await supabase
    .from("contribution_claims")
    .select(
      `
      id,
      status,
      submitted_at,
      created_at,
      safe_explanation,
      pull_request_id,
      curated_issues ( title, html_url ),
      pull_requests ( number, title, html_url, state ),
      claim_status_events ( id, to_status, safe_explanation, created_at )
    `,
    )
    .in("claimant_membership_id", membershipIds)
    .order("created_at", { ascending: false });

  if (error) {
    return { claims: [], error: "Could not load your contributions just now." };
  }

  const rows = (data ?? []) as unknown as ClaimRowInput[];

  return { claims: rows.map(mapClaimRow), error: null };
}
