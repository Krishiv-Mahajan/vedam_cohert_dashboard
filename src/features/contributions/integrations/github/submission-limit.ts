import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/types/database";
import { submissionWindowStart } from "./shared-quota";

/**
 * Caps how often one member can make the shared GitHub quota pay. The rules
 * themselves live in shared-quota.ts so they can be tested without a database.
 */
export async function countRecentSubmissions(
  supabase: SupabaseClient<Database>,
  userId: string,
  now: Date = new Date(),
): Promise<number> {
  const { data: memberships, error: membershipError } = await supabase
    .from("cohort_memberships")
    .select("id")
    .eq("user_id", userId);

  if (membershipError) {
    throw new Error(membershipError.message);
  }

  const membershipIds = (memberships ?? []).map((row) => row.id);

  if (membershipIds.length === 0) {
    return 0;
  }

  const { count, error } = await supabase
    .from("contribution_claims")
    .select("id", { count: "exact", head: true })
    .in("claimant_membership_id", membershipIds)
    .gte("created_at", submissionWindowStart(now));

  if (error) {
    throw new Error(error.message);
  }

  return count ?? 0;
}
