"use server";

import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import { canAccessAuditAdmin } from "../utils/admin-authorization";
import {
  auditExportSchema,
  type AuditExportInput,
  type AuditExportResult,
  type AuditEventItem,
} from "../types/audit";
import {
  sanitizeAuditMetadata,
  formatAuditEventsAsCSV,
} from "../utils/audit-sanitizer";

interface RawExportRow {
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
  profiles?: { full_name: string | null } | null;
  cohorts?: { code: string | null; name: string | null } | null;
  policy_versions?: { version_number: number | null } | null;
}

export async function exportAuditTrail(
  input: AuditExportInput,
): Promise<AuditExportResult> {
  try {
    const parseRes = auditExportSchema.safeParse(input);
    if (!parseRes.success) {
      return {
        success: false,
        format: input.format ?? "csv",
        fileName: "",
        error: parseRes.error.issues[0]?.message ?? "Invalid export parameters",
      };
    }

    const filters = parseRes.data;
    const limit = Math.min(1000, Math.max(1, filters.limit));

    const supabase = await createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return {
        success: false,
        format: filters.format,
        fileName: "",
        error: "Authentication required",
      };
    }

    const authResult = await getUserAuthorization(supabase, user.id);
    if (!canAccessAuditAdmin(authResult)) {
      return {
        success: false,
        format: filters.format,
        fileName: "",
        error:
          "Permission denied: Only governance or platform admin members can export the audit trail.",
      };
    }

    // Role check: governance or platform_admin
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
      return {
        success: false,
        format: filters.format,
        fileName: "",
        error: "You are not authorized to export the audit trail",
      };
    }

    // Build export query with RLS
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
    );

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
      .limit(limit);

    const { data, error } = await query;

    if (error) {
      console.error("[EXPORT_AUDIT_TRAIL_QUERY_ERROR]", error.message);
      return {
        success: false,
        format: filters.format,
        fileName: "",
        error: "Failed to retrieve audit events for export",
      };
    }

    const events: AuditEventItem[] = (
      (data as unknown as RawExportRow[]) || []
    ).map((row) => ({
      id: String(row.id),
      occurredAt: row.occurred_at,
      actorId: row.actor_id,
      actorName: row.profiles?.full_name ?? "System / Worker",
      actorEmail: null,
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

    const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
    const fileName = `vedam-audit-trail-${timestamp}.${filters.format}`;

    let exportContent = "";
    if (filters.format === "json") {
      exportContent = JSON.stringify(events, null, 2);
    } else {
      exportContent = formatAuditEventsAsCSV(events);
    }

    return {
      success: true,
      format: filters.format,
      fileName,
      data: exportContent,
      rowCount: events.length,
    };
  } catch (err: unknown) {
    console.error("[EXPORT_AUDIT_TRAIL_UNEXPECTED]", err);
    return {
      success: false,
      format: input.format ?? "csv",
      fileName: "",
      error:
        err instanceof Error
          ? err.message
          : "An unexpected error occurred during export",
    };
  }
}
