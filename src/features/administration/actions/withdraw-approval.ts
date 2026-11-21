"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity/queries/get-user-authorization";
import { isAuthorizedForApprovals } from "../utils/approvals-authorization";
import {
  validateWithdrawInput,
  type ActionResult,
  type WithdrawApprovalInput,
} from "../types/approvals";

/**
 * Server Action for withdrawing an approval request.
 *
 * Enforces PostgreSQL database authority:
 * - Invokes public.withdraw_approval_request(...) RPC.
 * - Enforces that caller is either the requester or holds governance/platform_admin.
 * - Enforces that the request is in 'submitted' or 'changes_requested' status.
 * - Records an immutable audit event in audit_events.
 * - Revalidates application routes upon successful withdrawal.
 */
export async function withdrawApproval(
  input: WithdrawApprovalInput,
): Promise<ActionResult> {
  // 1. Validate input structure
  const validation = validateWithdrawInput(input);
  if (!validation.valid || !validation.data) {
    return {
      success: false,
      fieldErrors: validation.fieldErrors,
      error: validation.error ?? "Invalid withdrawal parameters.",
    };
  }

  const { requestId, reason } = validation.data;

  try {
    const supabase = await createClient();

    // 2. Authenticate caller
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return {
        success: false,
        error:
          "Authentication required. Please sign in to withdraw this request.",
      };
    }

    const authResult = await getUserAuthorization(supabase, user.id);
    if (!isAuthorizedForApprovals(authResult)) {
      return {
        success: false,
        error:
          "Permission denied: Only authorized staff members can withdraw operational approval requests.",
      };
    }

    // 3. Invoke database command RPC
    const { data: withdrawnId, error: rpcError } = await supabase.rpc(
      "withdraw_approval_request",
      {
        p_request_id: requestId,
        p_reason: reason,
      },
    );

    if (rpcError) {
      const msg = rpcError.message || "";
      const code = rpcError.code || "";

      if (code === "42501" || msg.includes("Not authorized")) {
        return {
          success: false,
          error:
            "You are not authorized to withdraw this request. Only the requester or governance staff can withdraw.",
        };
      }

      if (msg.includes("already") && msg.includes("cannot be withdrawn")) {
        return {
          success: false,
          error:
            "This approval request has already been decided or withdrawn and cannot be withdrawn.",
        };
      }

      if (msg.includes("not found")) {
        return {
          success: false,
          error: "The requested approval request could not be found.",
        };
      }

      return {
        success: false,
        error:
          "An unexpected error occurred while withdrawing your request. Please try again.",
      };
    }

    // 4. Revalidate cache
    revalidatePath("/approvals");
    revalidatePath(`/approvals/${requestId}`);

    return {
      success: true,
      data: { id: withdrawnId },
    };
  } catch {
    return {
      success: false,
      error: "Unable to connect to the database. Please check your connection.",
    };
  }
}
