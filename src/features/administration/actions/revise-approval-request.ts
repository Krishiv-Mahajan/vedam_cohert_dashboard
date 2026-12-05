"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity/queries/get-user-authorization";
import { isAuthorizedForApprovals } from "../utils/approvals-authorization";
import {
  validateReviseInput,
  type ActionResult,
  type ReviseApprovalRequestInput,
} from "../types/approvals";

/**
 * Server Action for revising an operational approval request when changes were requested.
 *
 * Enforces PostgreSQL database authority:
 * - Invokes public.revise_approval_request(...) RPC.
 * - Enforces that caller is the original requester (or governance/platform_admin).
 * - Enforces that request is currently in 'changes_requested' status.
 * - Increments request_version by 1 (causing any pending/stale decisions to fail).
 * - Resets status to 'submitted'.
 * - Records append-only audit event 'approval.revised'.
 * - Revalidates /approvals and /approvals/[id] upon success.
 */
export async function reviseApprovalRequest(
  input: ReviseApprovalRequestInput,
): Promise<ActionResult> {
  const validation = validateReviseInput(input);
  if (!validation.valid || !validation.data) {
    return {
      success: false,
      fieldErrors: validation.fieldErrors,
      error: validation.error ?? "Invalid revision parameters.",
    };
  }

  const { requestId, title, summary, payload, reason } = validation.data;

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
          "Authentication required. Please sign in to revise this request.",
      };
    }

    const authResult = await getUserAuthorization(supabase, user.id);
    if (!isAuthorizedForApprovals(authResult)) {
      return {
        success: false,
        error:
          "Permission denied: Only authorized staff members can revise operational approval requests.",
      };
    }

    const { data: updatedId, error: rpcError } = await supabase.rpc(
      "revise_approval_request",
      {
        p_request_id: requestId,
        p_title: title,
        p_summary:
          summary && summary.trim().length > 0 ? summary.trim() : undefined,
        p_payload: (payload ?? {}) as import("@/types/database").Json,
        p_reason: reason,
      },
    );

    if (rpcError) {
      const msg = rpcError.message || "";
      const code = rpcError.code || "";

      if (code === "42501" || msg.includes("Only the requester")) {
        return {
          success: false,
          error:
            "Permission denied: Only the requester can submit a revision for this approval request.",
        };
      }

      if (msg.includes("Only approval requests with changes requested")) {
        return {
          success: false,
          error:
            "This request cannot be revised because it is not in 'Changes Requested' status.",
        };
      }

      if (msg.includes("not found")) {
        return {
          success: false,
          error: "The specified approval request could not be found.",
        };
      }

      return {
        success: false,
        error:
          msg ||
          "An unexpected error occurred while revising your request. Please try again.",
      };
    }

    revalidatePath("/approvals");
    revalidatePath(`/approvals/${requestId}`);

    return {
      success: true,
      data: { id: updatedId as string },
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
