import { procurementHref } from "@/features/rewards/procurement/navigation";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity/queries/get-user-authorization";
import {
  isAuthorizedForApprovals,
  canDecideApprovalRequest,
} from "../utils/approvals-authorization";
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

    const authResult = await getUserAuthorization(supabase, user.id);
    if (!isAuthorizedForApprovals(authResult)) {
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

    const payload = (request.payload as Record<string, unknown>) ?? {};
    let stockVariantSku: string | undefined;
    if (
      request.kind === "stock_exception" &&
      request.subject_table === "stock_adjustments" &&
      request.subject_id &&
      typeof payload.variant_id === "string"
    ) {
      const { data: adjustment } = await supabase
        .from("stock_adjustments")
        .select(
          "variant_id,variant:reward_variants!stock_adjustments_variant_id_fkey(sku)",
        )
        .eq("id", request.subject_id)
        .eq("approval_request_id", request.id)
        .maybeSingle();
      if (adjustment?.variant_id === payload.variant_id)
        stockVariantSku = adjustment.variant?.sku;
    }

    let procurementRevisionHref: string | undefined;
    if (
      request.requested_by === user.id &&
      request.status === "changes_requested" &&
      request.subject_id
    ) {
      if (
        request.kind === "budget" &&
        request.subject_table === "budget_lines"
      ) {
        const { data: budget } = await supabase
          .from("budget_lines")
          .select("id")
          .eq("id", request.subject_id)
          .eq("approval_request_id", request.id)
          .not("proposal_revision", "is", null)
          .maybeSingle();
        if (budget) procurementRevisionHref = procurementHref(budget.id);
      } else if (
        request.kind === "quote" &&
        request.subject_table === "quotes"
      ) {
        const { data: quote } = await supabase
          .from("quotes")
          .select("id,budget_line_id")
          .eq("id", request.subject_id)
          .eq("approval_request_id", request.id)
          .not("proposal_revision", "is", null)
          .maybeSingle();
        if (quote)
          procurementRevisionHref = procurementHref(quote.budget_line_id, {
            quote: quote.id,
          });
      } else if (
        request.kind === "commitment" &&
        request.subject_table === "commitment_requests"
      ) {
        const { data: spendingRequest } = await supabase
          .from("commitment_requests")
          .select("budget_line_id,quote_id")
          .eq("id", request.subject_id)
          .eq("approval_request_id", request.id)
          .maybeSingle();
        if (spendingRequest)
          procurementRevisionHref = procurementHref(
            spendingRequest.budget_line_id,
            { quote: spendingRequest.quote_id },
          );
      }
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

    // 3. Compute decision and withdrawal eligibility based on authResult & scope invariants
    const isRequester = user.id === request.requested_by;

    const isGovOrAdmin = (authResult.activeRoles ?? []).some(
      (g) => g.role === "governance" || g.role === "platform_admin",
    );

    // In PostgreSQL withdraw_approval_request RPC:
    // Caller must be requester OR hold active governance or platform_admin role
    const canWithdraw =
      (isRequester || isGovOrAdmin) &&
      ["submitted", "changes_requested"].includes(request.status);

    // Separation of duties & scope checks enforced via canDecideApprovalRequest
    const decisionCheck = canDecideApprovalRequest(
      authResult,
      {
        requested_by: request.requested_by,
        approver_role: request.approver_role,
        cohort_id: request.cohort_id,
      },
      user.id,
    );
    const canDecide = request.status === "submitted" && decisionCheck.canDecide;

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
      payload,
      stockVariantSku,
      procurementRevisionHref,
      decisions,
      canDecide,
      canWithdraw,
      isRequester,
    };
  } catch {
    return null;
  }
}
