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
 * Fetches historical role grants (active, rejected, revoked, expired).
 *
 * Security:
 * - Uses the authenticated server Supabase client.
 * - Under RLS, regular users only read their own grants; governance/platform_admin read all.
 * - Computes dynamic expiration indicators based on `valid_until <= now()`.
 * - Paginates results to prevent unbounded queries.
 */
export async function getRoleGrantHistory(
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

  let query = supabase.from("role_grants").select(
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
      decider:profiles!role_grants_decided_by_fkey ( id, full_name, display_name ),
      revoker:profiles!role_grants_revoked_by_fkey ( id, full_name, display_name )
    `,
    { count: "exact" },
  );

  // Status filtering
  if (options.status === "expired") {
    query = query.eq("status", "active").lte("valid_until", now);
  } else if (options.status && options.status !== "all") {
    query = query.eq("status", options.status);
  }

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

  const total = count ?? 0;
  const totalPages = Math.ceil(total / limit);
  const nowMs = Date.now();

  const mappedItems: RoleGrantItem[] = data.map((row) => {
    const isExpired =
      row.status === "active" &&
      Boolean(row.valid_until && new Date(row.valid_until).getTime() <= nowMs);

    return {
      ...row,
      grantee: Array.isArray(row.grantee) ? row.grantee[0] : row.grantee,
      requester: Array.isArray(row.requester)
        ? row.requester[0]
        : row.requester,
      decider: Array.isArray(row.decider) ? row.decider[0] : row.decider,
      revoker: Array.isArray(row.revoker) ? row.revoker[0] : row.revoker,
      isExpired,
    };
  });

  const items = await enrichRoleGrantScopeLabels(supabase, mappedItems);

  return {
    items,
    total,
    page,
    limit,
    totalPages,
  };
}
