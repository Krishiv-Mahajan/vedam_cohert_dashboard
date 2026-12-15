import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import { canAccessRolesAdmin } from "../utils/admin-authorization";
import type { RoleGrantsPaginatedResult, RoleGrantItem } from "../types/roles";

export interface PendingGrantsQueryOptions {
  page?: number;
  limit?: number;
}

/**
 * Fetches pending role grant requests awaiting governance decision.
 *
 * Security:
 * - Uses the authenticated server Supabase client.
 * - Under RLS, only users with 'governance' or 'platform_admin' role can read pending grants of all users.
 * - Paginates results to prevent unbounded queries.
 */
export async function getPendingRoleGrants(
  options: PendingGrantsQueryOptions = {},
): Promise<RoleGrantsPaginatedResult> {
  const page = Math.max(1, Math.floor(options.page ?? 1));
  const limit = Math.min(100, Math.max(1, Math.floor(options.limit ?? 20)));
  const offset = (page - 1) * limit;

  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      items: [],
      total: 0,
      page,
      limit,
      totalPages: 0,
    };
  }

  const authResult = await getUserAuthorization(supabase, user.id);
  if (!canAccessRolesAdmin(authResult)) {
    return {
      items: [],
      total: 0,
      page,
      limit,
      totalPages: 0,
    };
  }

  const { data, count, error } = await supabase
    .from("role_grants")
    .select(
      `
      id,
      user_id,
      role,
      scope_type,
      scope_id,
      is_senior,
      status,
      reason,
      valid_from,
      valid_until,
      requested_by,
      decided_by,
      decided_at,
      decision_reason,
      revoked_by,
      revoked_at,
      revoke_reason,
      created_at,
      updated_at,
      grantee:profiles!role_grants_user_id_fkey ( id, full_name, display_name, avatar_url ),
      requester:profiles!role_grants_requested_by_fkey ( id, full_name, display_name )
    `,
      { count: "exact" },
    )
    .eq("status", "pending_approval")
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(offset, offset + limit - 1);

  if (error || !data) {
    return {
      items: [],
      total: 0,
      page,
      limit,
      totalPages: 0,
    };
  }

  const total = count ?? 0;
  const totalPages = Math.ceil(total / limit);

  const items: RoleGrantItem[] = data.map((row) => ({
    ...row,
    grantee: Array.isArray(row.grantee) ? row.grantee[0] : row.grantee,
    requester: Array.isArray(row.requester) ? row.requester[0] : row.requester,
    decider: null,
    revoker: null,
    isExpired: false,
  }));

  return {
    items,
    total,
    page,
    limit,
    totalPages,
  };
}
