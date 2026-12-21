import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import { canAccessAuditAdmin } from "../utils/admin-authorization";
import type {
  AuditEventDetail,
  AuditEventItem,
  SourceDecisionInfo,
  LinkedCorrectionInfo,
} from "../types/audit";
import { sanitizeAuditMetadata } from "../utils/audit-sanitizer";

interface RawDetailRow {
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

export async function getAuditEventDetail(
  eventId: string,
): Promise<AuditEventDetail | null> {
  try {
    const numId = parseInt(eventId, 10);
    if (isNaN(numId) || numId <= 0) {
      return null;
    }

    const supabase = await createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return null;
    }

    const authResult = await getUserAuthorization(supabase, user.id);
    if (!canAccessAuditAdmin(authResult)) {
      return null;
    }

    // 1. Fetch audit event with RLS
    const { data: eventData, error: eventError } = await supabase
      .from("audit_events")
      .select(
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
      )
      .eq("id", numId)
      .maybeSingle();

    if (eventError || !eventData) {
      return null;
    }

    const row = eventData as unknown as RawDetailRow;

    const eventItem: AuditEventItem = {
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
    };

    // 2. Fetch linked source decision if applicable
    let sourceDecision: SourceDecisionInfo | null = null;

    if (row.policy_version_id) {
      const { data: pvData } = await supabase
        .from("policy_versions")
        .select("id, version_number, status, approved_at, drafted_by")
        .eq("id", row.policy_version_id)
        .maybeSingle();

      if (pvData) {
        sourceDecision = {
          type: "policy_version",
          id: pvData.id,
          status: pvData.status,
          decidedAt: pvData.approved_at,
          versionNumber: pvData.version_number,
        };
      }
    } else if (row.entity_table === "role_grants" && row.entity_id) {
      const { data: rgData } = await supabase
        .from("role_grants")
        .select("id, status, decided_at, reason")
        .eq("id", row.entity_id)
        .maybeSingle();

      if (rgData) {
        sourceDecision = {
          type: "role_grant",
          id: rgData.id,
          status: rgData.status,
          decidedAt: rgData.decided_at,
          reason: rgData.reason,
        };
      }
    }

    // 3. Fetch linked correction if applicable
    let linkedCorrection: LinkedCorrectionInfo | null = null;

    if (row.entity_table === "award_corrections" && row.entity_id) {
      const { data: acData } = await supabase
        .from("award_corrections")
        .select("id, award_id, reason, created_at")
        .eq("id", row.entity_id)
        .maybeSingle();

      if (acData) {
        linkedCorrection = {
          type: "award_correction",
          originalId: acData.award_id,
          targetId: acData.id,
          reason: acData.reason,
          occurredAt: acData.created_at,
        };
      }
    } else if (
      row.action.includes("reversal") ||
      row.action.includes("corrected")
    ) {
      linkedCorrection = {
        type: "reversal",
        originalId: row.entity_id ?? undefined,
        reason: row.reason,
        occurredAt: row.occurred_at,
      };
    }

    return {
      event: eventItem,
      sourceDecision,
      linkedCorrection,
      canViewRecord: true,
    };
  } catch (err: unknown) {
    console.error("[GET_AUDIT_EVENT_DETAIL_UNEXPECTED]", err);
    return null;
  }
}
