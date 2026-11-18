import { createClient } from "@/lib/supabase/server";
import type {
  ApprovalDecisionItem,
  ApprovalRequestDetail,
} from "../types/approvals";

/**
 * Retrieves the complete details, untrusted payload, and append-only decision
 * timeline for an approval request under RLS.
 *
 * Enforces RLS:
 * - Requesters read their own requests.
 * - Scoped approvers and governance read requests matching their authority.
 * - Decision records are viewable by readers of the request.
 */
export async function getApprovalRequestDetail(
  requestId: string,
): Promise<ApprovalRequestDetail | null> {
  if (!requestId || typeof requestId !== "string") {
    return null;
  }

  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return null;
    }

    // 1. Fetch approval request
    const { data: request, error: requestError } = await supabase
      .from("approval_requests")
      .select(
        `
        id,
        kind,
        title,
        summary,
        subject_table,
        subject_id,
        cohort_id,
        approver_role,
        payload,
        request_version,
        status,
        requested_by,
        created_at,
        updated_at,
        cohorts ( name ),
        profiles:approval_requests_requested_by_fkey ( full_name, display_name )
      `,
      )
      .eq("id", requestId)
      .maybeSingle();

    if (requestError || !request) {
      return null;
    }

    // 2. Fetch decision history
    const { data: decisionsData } = await supabase
      .from("approval_decisions")
      .select(
        `
        id,
        request_id,
        request_version,
        decision,
        reason,
        decided_by,
        created_at,
        profiles:approval_decisions_decided_by_fkey ( full_name, display_name )
      `,
      )
      .eq("request_id", requestId)
      .order("created_at", { ascending: true });

    // 3. Fetch caller role grants to determine decision eligibility (presentation hint)
    const { data: userGrants } = await supabase
      .from("role_grants")
      .select(
        "role, scope_type, scope_id, status, valid_from, valid_until, revoked_at",
      )
      .eq("user_id", user.id)
      .eq("status", "active");

    const now = new Date();
    const hasActiveGrant = (userGrants ?? []).some((grant) => {
      // Must not be revoked
      if (grant.revoked_at) return false;
      // Must be within valid time window
      if (grant.valid_from && new Date(grant.valid_from) > now) return false;
      if (grant.valid_until && new Date(grant.valid_until) <= now) return false;

      // In PostgreSQL decide_approval_request RPC:
      // v_actor := private.require_role(array[v_request.approver_role], v_request.cohort_id);
      // Caller must hold the exact approver_role configured on the request.
      if (grant.role !== request.approver_role) return false;

      // Scope verification: global grant satisfies any cohort; cohort grant must match request.cohort_id
      if (grant.scope_type === "global") return true;
      if (
        request.cohort_id &&
        grant.scope_type === "cohort" &&
        grant.scope_id === request.cohort_id
      ) {
        return true;
      }
      return false;
    });

    const isRequester = user.id === request.requested_by;

    // In PostgreSQL withdraw_approval_request RPC:
    // Caller must be requester OR hold active governance or platform_admin role
    const isGovOrAdmin = (userGrants ?? []).some((g) => {
      if (g.revoked_at) return false;
      if (g.valid_from && new Date(g.valid_from) > now) return false;
      if (g.valid_until && new Date(g.valid_until) <= now) return false;
      return g.role === "governance" || g.role === "platform_admin";
    });

    // Presentation hints only: RPCs enforce authoritative authorization on mutation
    const canWithdraw =
      (isRequester || isGovOrAdmin) &&
      ["submitted", "changes_requested"].includes(request.status);

    // Separation of duties: requesters must recuse from deciding their own request
    const canDecide =
      !isRequester && request.status === "submitted" && hasActiveGrant;

    const cohort = Array.isArray(request.cohorts)
      ? request.cohorts[0]
      : request.cohorts;
    const profile = Array.isArray(request.profiles)
      ? request.profiles[0]
      : request.profiles;

    interface DecisionRow {
      id: string;
      request_id: string;
      request_version: number;
      decision: ApprovalDecisionItem["decision"];
      reason: string;
      decided_by: string;
      created_at: string;
      profiles?:
        | { full_name: string | null; display_name: string | null }
        | { full_name: string | null; display_name: string | null }[]
        | null;
    }

    const decisions: ApprovalDecisionItem[] = (
      (decisionsData ?? []) as unknown as DecisionRow[]
    ).map((d) => {
      const decider = Array.isArray(d.profiles) ? d.profiles[0] : d.profiles;
      return {
        id: d.id,
        request_id: d.request_id,
        request_version: d.request_version,
        decision: d.decision,
        reason: d.reason,
        decided_by: d.decided_by,
        decider_name: decider?.display_name || decider?.full_name || null,
        created_at: d.created_at,
      };
    });

    return {
      id: request.id,
      kind: request.kind,
      title: request.title,
      summary: request.summary,
      subject_table: request.subject_table,
      subject_id: request.subject_id,
      cohort_id: request.cohort_id,
      cohort_name: cohort?.name ?? null,
      approver_role: request.approver_role,
      request_version: request.request_version,
      status: request.status,
      requested_by: request.requested_by,
      requester_name: profile?.display_name || profile?.full_name || null,
      created_at: request.created_at,
      updated_at: request.updated_at,
      payload: (request.payload as Record<string, unknown>) ?? {},
      decisions,
      canDecide,
      canWithdraw,
      isRequester,
    };
  } catch {
    return null;
  }
}
