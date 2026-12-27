import { createClient } from "@/lib/supabase/server";
import { mapClaimRow, type ClaimRowInput, type MyClaim } from "../types/claims";
import type { RepositoryClassificationWindow } from "../types/recorded-pull-requests";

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
      issue_context,
      test_notes,
      attribution_notes,
      pull_request_id,
      curated_issues ( title, html_url ),
      pull_requests ( repository_id, number, title, html_url, state, merged_at ),
      claim_status_events ( id, to_status, safe_explanation, created_at )
    `,
    )
    .in("claimant_membership_id", membershipIds)
    .order("created_at", { ascending: false });

  if (error) {
    return { claims: [], error: "Could not load your contributions just now." };
  }

  const rows = (data ?? []) as unknown as ClaimRowInput[];
  const repoIds = Array.from(
    new Set(
      rows
        .map((row) => row.pull_requests?.repository_id)
        .filter((id): id is string => Boolean(id)),
    ),
  );

  let byRepo: Map<string, RepositoryClassificationWindow[]> | null = null;
  if (repoIds.length > 0) {
    const { data: classifications, error: classificationsError } =
      await supabase
        .from("repository_classifications")
        .select("repository_id, category, effective_period")
        .in("repository_id", repoIds);

    if (!classificationsError) {
      byRepo = new Map<string, RepositoryClassificationWindow[]>();
      for (const c of classifications ?? []) {
        const list = byRepo.get(c.repository_id) ?? [];
        list.push({
          repositoryId: c.repository_id,
          category: c.category,
          effectivePeriod: String(c.effective_period),
        });
        byRepo.set(c.repository_id, list);
      }
    }
  }

  return {
    claims: rows.map((row) => {
      const repoId = row.pull_requests?.repository_id;
      const windows = byRepo && repoId ? (byRepo.get(repoId) ?? []) : undefined;
      return mapClaimRow(row, windows);
    }),
    error: null,
  };
}
