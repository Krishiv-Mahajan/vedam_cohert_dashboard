import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import { canAccessRolesAdmin } from "../utils/admin-authorization";
import { enrichRoleGrantScopeLabels } from "../utils/role-scope-labels";
import type {
  RoleGrantsPaginatedResult,
  RoleGrantItem,
  RoleGrantsFilterOptions,
} from "../types/roles";

/**
 * Fetches active unexpired role grants.
 *
 * Security:
 * - Uses the authenticated server Supabase client.
 * - Under RLS, regular users only see their own grants; governance/platform_admin see all.
 * - Strictly filters `status = 'active'`, `valid_from <= now`, and `valid_until > now` (or null).
 * - Paginates results to prevent unbounded queries.
 */
export async function getActiveRoleGrants(
  options: RoleGrantsFilterOptions = {},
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

  const now = new Date().toISOString();

  let query = supabase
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
      requester:profiles!role_grants_requested_by_fkey ( id, full_name, display_name ),
      decider:profiles!role_grants_decided_by_fkey ( id, full_name, display_name )
    `,
      { count: "exact" },
    )
    .eq("status", "active")
    .lte("valid_from", now)
    .or(`valid_until.is.null,valid_until.gt.${now}`);

  // Optional filters
  if (options.role) {
    query = query.eq("role", options.role);
  }
  if (options.scopeType) {
    query = query.eq("scope_type", options.scopeType);
  }
  if (options.scopeId) {
    query = query.eq("scope_id", options.scopeId);
  }
  if (options.userId) {
    query = query.eq("user_id", options.userId);
  }

  const { data, count, error } = await query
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

  const seenGrantKeys = new Set<string>();
  const dedupedRows = data.filter((row) => {
    const key = `${row.user_id}:${row.role}:${row.scope_type}:${row.scope_id ?? "global"}`;
    if (seenGrantKeys.has(key)) return false;
    seenGrantKeys.add(key);
    return true;
  });

  const total =
    dedupedRows.length < data.length ? dedupedRows.length : (count ?? 0);
  const totalPages = Math.ceil(total / limit);

  const mappedItems: RoleGrantItem[] = dedupedRows.map((row) => ({
    ...row,
    grantee: Array.isArray(row.grantee) ? row.grantee[0] : row.grantee,
    requester: Array.isArray(row.requester) ? row.requester[0] : row.requester,
    decider: Array.isArray(row.decider) ? row.decider[0] : row.decider,
    revoker: null,
    isExpired: false,
  }));

  const items = await enrichRoleGrantScopeLabels(supabase, mappedItems);

  return {
    items,
    total,
    page,
    limit,
    totalPages,
  };
}
