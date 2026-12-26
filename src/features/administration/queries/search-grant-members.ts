"use server";

import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import type { MemberSearchResult } from "../types/roles";

/**
 * Searches members/profiles to select a candidate for a role grant.
 *
 * Security:
 * - Uses the authenticated server Supabase client.
 * - Restricted to staff holding 'governance' or 'platform_admin' role (defense-in-depth against enumeration).
 * - Under RLS, callers can only read permitted profile records.
 * - Returns ONLY minimal public profile information (id, full_name, display_name, avatar_url).
 * - Never returns contact details (phone, email) or confidential application records.
 * - Clamps limit between 1 and 50 to prevent unbounded result sets.
 * - Deterministic ordering by full_name and id.
 */
export async function searchGrantMembers(
  searchQuery: string,
  limit = 10,
): Promise<MemberSearchResult[]> {
  const sanitized = searchQuery.trim();
  if (sanitized.length === 0) {
    return [];
  }

  const clampedLimit = Math.min(50, Math.max(1, Math.floor(limit)));

  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return [];
  }

  // Authorization check: Only governance or platform_admin can search candidates for role grants
  const authResult = await getUserAuthorization(supabase, user.id);
  const isAuthorizedAdmin = authResult.activeRoles.some(
    (r) => r.role === "governance" || r.role === "platform_admin",
  );

  if (!isAuthorizedAdmin) {
    return [];
  }

  // Sanitize search query to prevent ILIKE pattern or PostgREST .or() syntax injection
  const safeQuery = sanitized
    .replace(/[%_\\]/g, "\\$&")
    .replace(/[(),]/g, " ")
    .trim();
  if (!safeQuery) {
    return [];
  }

  const { data, error } = await supabase
    .from("profiles")
    .select("id, full_name, display_name, avatar_url")
    .or(`full_name.ilike.%${safeQuery}%,display_name.ilike.%${safeQuery}%`)
    .order("full_name", { ascending: true })
    .order("id", { ascending: true })
    .limit(clampedLimit);

  if (error || !data) {
    return [];
  }

  return data.map((profile) => ({
    id: profile.id,
    full_name: profile.full_name,
    display_name: profile.display_name,
    avatar_url: profile.avatar_url,
  }));
}
