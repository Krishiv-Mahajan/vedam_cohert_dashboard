import { createClient } from "@/lib/supabase/server";
import type { MemberSearchResult } from "../types/roles";

/**
 * Searches members/profiles to select a candidate for a role grant.
 *
 * Security:
 * - Uses the authenticated server Supabase client.
 * - Under RLS, callers can only read permitted profile records.
 * - Returns ONLY minimal public profile information (id, full_name, display_name, avatar_url).
 * - Never returns contact details (phone, email) or confidential application records.
 * - Clamps limit between 1 and 50 to prevent unbounded result sets.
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

  // Sanitize search query to prevent ILIKE pattern injection
  const safeQuery = sanitized.replace(/[%_\\]/g, "\\$&");

  const { data, error } = await supabase
    .from("profiles")
    .select("id, full_name, display_name, avatar_url")
    .or(`full_name.ilike.%${safeQuery}%,display_name.ilike.%${safeQuery}%`)
    .order("full_name", { ascending: true })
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
