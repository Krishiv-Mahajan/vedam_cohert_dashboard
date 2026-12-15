import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import { canAccessAuditAdmin } from "../utils/admin-authorization";
import {
  auditFilterSchema,
  type AuditFilterInput,
  type AuditTrailResponse,
  type AuditEventItem,
} from "../types/audit";
import { sanitizeAuditMetadata } from "../utils/audit-sanitizer";

interface RawAuditEventRow {
  id: number;
  occurred_at: string;
  actor_id: string | null;
  actor_role: string;
  action: string;
  entity_table: string;
  entity_id: string | null;
  entity_key: string | null;
  cohort_id: string | null;
  reason: string | null;
  policy_version_id: string | null;
  request_id: string | null;
  metadata: Record<string, unknown> | null;
  profiles?: { full_name: string | null; email?: string | null } | null;
  cohorts?: { code: string | null; name: string | null } | null;
  policy_versions?: { version_number: number | null } | null;
}

export async function getAuditEvents(
  input?: Partial<AuditFilterInput>,
): Promise<AuditTrailResponse> {
  try {
    const parseRes = auditFilterSchema.safeParse(input ?? {});
    const filters = parseRes.success
      ? parseRes.data
      : { page: 1, pageSize: 25 };

    const page = Math.max(1, filters.page);
    const pageSize = Math.min(100, Math.max(10, filters.pageSize));
    const offset = (page - 1) * pageSize;

    const supabase = await createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return {
        events: [],
        totalCount: 0,
        page,
        pageSize,
        totalPages: 0,
        canExport: false,
        currentUserRole: null,
      };
    }

    const authResult = await getUserAuthorization(supabase, user.id);
    if (!canAccessAuditAdmin(authResult)) {
      return {
        events: [],
        totalCount: 0,
        page,
        pageSize,
        totalPages: 0,
        canExport: false,
        currentUserRole: null,
      };
    }

    if (!user) {
      return {
        events: [],
        totalCount: 0,
        page,
        pageSize,
        totalPages: 0,
        canExport: false,
        currentUserRole: null,
      };
    }

    // Evaluate auditor role (governance or platform_admin)
    const now = new Date();
    const nowIso = now.toISOString();

    const { data: roleGrants } = await supabase
      .from("role_grants")
      .select("role, scope_type, scope_id, valid_until, revoked_at")
      .eq("user_id", user.id)
      .eq("status", "active")
      .is("revoked_at", null)
      .in("role", ["governance", "platform_admin"])
      .or(`valid_until.is.null,valid_until.gt.${nowIso}`);

    const activeGrant = (roleGrants || []).find((g) => {
      if (g.revoked_at) return false;
      if (g.valid_until && new Date(g.valid_until) <= now) return false;
      return true;
    });

    if (!activeGrant) {
      // Fail-closed: not authorized to inspect audit logs
      return {
        events: [],
        totalCount: 0,
        page,
        pageSize,
        totalPages: 0,
        canExport: false,
        currentUserRole: null,
      };
    }

    // Build query with RLS enforcement
    let query = supabase.from("audit_events").select(
      `
        id,
        occurred_at,
        actor_id,
        actor_role,
        action,
        entity_table,
        entity_id,
        entity_key,
        cohort_id,
        reason,
        policy_version_id,
        request_id,
        metadata,
        profiles:actor_id ( full_name ),
        cohorts:cohort_id ( code, name ),
        policy_versions:policy_version_id ( version_number )
      `,
      { count: "exact" },
    );

    // Apply filters
    if (filters.cohortId) {
      query = query.eq("cohort_id", filters.cohortId);
    }
    if (filters.entityTable) {
      query = query.eq("entity_table", filters.entityTable);
    }
    if (filters.entityId) {
      query = query.eq("entity_id", filters.entityId);
    }
    if (filters.actorId) {
      query = query.eq("actor_id", filters.actorId);
    }
    if (filters.action) {
      query = query.ilike("action", `%${filters.action}%`);
    }
    if (filters.startDate) {
      query = query.gte("occurred_at", filters.startDate);
    }
    if (filters.endDate) {
      query = query.lte("occurred_at", filters.endDate);
    }
    if (filters.searchQuery) {
      const q = filters.searchQuery.trim();
      query = query.or(
        `action.ilike.%${q}%,entity_table.ilike.%${q}%,reason.ilike.%${q}%,entity_key.ilike.%${q}%`,
      );
    }

    // Deterministic ordering: occurred_at DESC, id DESC
    query = query
      .order("occurred_at", { ascending: false })
      .order("id", { ascending: false })
      .range(offset, offset + pageSize - 1);

    const { data, count, error } = await query;

    if (error) {
      console.error("[GET_AUDIT_EVENTS_ERROR]", error.message);
      return {
        events: [],
        totalCount: 0,
        page,
        pageSize,
        totalPages: 0,
        canExport: false,
        currentUserRole: activeGrant.role,
      };
    }

    const totalCount = count ?? 0;
    const totalPages = Math.ceil(totalCount / pageSize);

    const events: AuditEventItem[] = (
      (data as unknown as RawAuditEventRow[]) || []
    ).map((row) => ({
      id: String(row.id),
      occurredAt: row.occurred_at,
      actorId: row.actor_id,
      actorName: row.profiles?.full_name ?? "System / Worker",
      actorEmail: null, // Keep confidential; only expose name in standard viewer
      actorRole: row.actor_role,
      action: row.action,
      entityTable: row.entity_table,
      entityId: row.entity_id,
      entityKey: row.entity_key,
      cohortId: row.cohort_id,
      cohortCode: row.cohorts?.code ?? null,
      cohortName: row.cohorts?.name ?? null,
      reason: row.reason,
      policyVersionId: row.policy_version_id,
      policyVersionNumber: row.policy_versions?.version_number ?? null,
      requestId: row.request_id,
      metadata: sanitizeAuditMetadata(row.metadata ?? {}),
    }));

    return {
      events,
      totalCount,
      page,
      pageSize,
      totalPages,
      canExport: true,
      currentUserRole: activeGrant.role,
    };
  } catch (err: unknown) {
    console.error("[GET_AUDIT_EVENTS_UNEXPECTED]", err);
    return {
      events: [],
      totalCount: 0,
      page: 1,
      pageSize: 25,
      totalPages: 0,
      canExport: false,
      currentUserRole: null,
    };
  }
}
