"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity/queries/get-user-authorization";
import { isAuthorizedForApprovals } from "../utils/approvals-authorization";
import {
  validateSubmitInput,
  type ActionResult,
  type SubmitApprovalRequestInput,
} from "../types/approvals";

/**
 * Server Action for submitting an operational approval request.
 *
 * Enforces PostgreSQL database authority:
 * - Invokes public.submit_approval_request(...) RPC.
 * - Enforces that caller is an authorized staff member.
 * - Routes to the designated authority per kind:
 *   - budget, quote, commitment -> finance_lead
 *   - stock_exception -> rewards_custodian
 *   - policy_exception, emergency_exception -> governance
 * - Initial state: 'submitted', request_version: 1.
 * - Records append-only audit event 'approval.submitted'.
 * - Revalidates /approvals upon success.
 */
export async function submitApprovalRequest(
  input: SubmitApprovalRequestInput,
): Promise<ActionResult> {
  const validation = validateSubmitInput(input);
  if (!validation.valid || !validation.data) {
    return {
      success: false,
      fieldErrors: validation.fieldErrors,
      error: validation.error ?? "Invalid approval request parameters.",
    };
  }

  const { kind, title, summary, cohortId, payload, subjectTable, subjectId } =
    validation.data;

  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return {
        success: false,
        error:
          "Authentication required. Please sign in to submit an approval request.",
      };
    }

    const authResult = await getUserAuthorization(supabase, user.id);
    if (!isAuthorizedForApprovals(authResult)) {
      return {
        success: false,
        error:
          "Permission denied: Only authorized staff members can submit operational approval requests.",
      };
    }

    const { data: requestId, error: rpcError } = await supabase.rpc(
      "submit_approval_request",
      {
        p_kind: kind,
        p_title: title,
        p_summary:
          summary && summary.trim().length > 0 ? summary.trim() : undefined,
        p_cohort_id:
          cohortId && cohortId.trim().length > 0 ? cohortId : undefined,
        p_payload: (payload ?? {}) as import("@/types/database").Json,
        p_subject_table:
          subjectTable && subjectTable.trim().length > 0
            ? subjectTable.trim()
            : undefined,
        p_subject_id:
          subjectId && subjectId.trim().length > 0 ? subjectId : undefined,
      },
    );

    if (rpcError) {
      const msg = rpcError.message || "";
      const code = rpcError.code || "";

      if (code === "42501" || msg.includes("Only authorized staff")) {
        return {
          success: false,
          error:
            "Permission denied: Only authorized staff members can submit operational approval requests.",
        };
      }

      if (msg.includes("Subject table and subject ID must both")) {
        return {
          success: false,
          error:
            "Subject table and subject ID must both be specified or both be empty.",
        };
      }

      if (msg.includes("does not exist")) {
        return {
          success: false,
          error: "The referenced cohort does not exist.",
        };
      }

      return {
        success: false,
        error:
          msg ||
          "An unexpected error occurred while submitting your approval request. Please try again.",
      };
    }

    revalidatePath("/approvals");

    return {
      success: true,
      data: { id: requestId as string },
    };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Internal server error occurred.";
    return {
      success: false,
      error: message,
    };
  }
}
