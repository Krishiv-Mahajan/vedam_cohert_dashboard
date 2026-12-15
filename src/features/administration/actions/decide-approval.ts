"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity/queries/get-user-authorization";
import { isAuthorizedForApprovals } from "../utils/approvals-authorization";
import {
  validateDecideInput,
  type ActionResult,
  type DecideApprovalInput,
} from "../types/approvals";

/**
 * Server Action for deciding an approval request (approved, declined, or changes_requested).
 *
 * Enforces PostgreSQL database authority:
 * - Invokes public.decide_approval_request(...) RPC.
 * - Enforces separation of duties (requester cannot decide).
 * - Enforces request version matching to prevent stale decisions.
 * - Verifies caller holds the required role grant for the request's cohort scope.
 * - Revalidates application routes upon successful decision.
 */
export async function decideApproval(
  input: DecideApprovalInput,
): Promise<ActionResult> {
  // 1. Validate input structure
  const validation = validateDecideInput(input);
  if (!validation.valid || !validation.data) {
    return {
      success: false,
      fieldErrors: validation.fieldErrors,
      error: validation.error ?? "Invalid decision parameters.",
    };
  }

  const { requestId, requestVersion, decision, reason } = validation.data;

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
          "Authentication required. Please sign in to decide this request.",
      };
    }

    const authResult = await getUserAuthorization(supabase, user.id);
    if (!isAuthorizedForApprovals(authResult)) {
      return {
        success: false,
        error:
          "Permission denied: Only authorized staff members can decide approval requests.",
      };
    }

    // 3. Invoke database command RPC
    const { data: decisionId, error: rpcError } = await supabase.rpc(
      "decide_approval_request",
      {
        p_request_id: requestId,
        p_request_version: requestVersion,
        p_decision: decision,
        p_reason: reason,
      },
    );

    if (rpcError) {
      const msg = rpcError.message || "";
      const code = rpcError.code || "";

      if (
        msg.includes("Separation of duties") ||
        msg.includes("requesters must recuse")
      ) {
        return {
          success: false,
          error:
            "Separation of duties: requesters must recuse from deciding their own approval requests.",
        };
      }

      if (
        msg.includes("Stale request") ||
        msg.includes("reviewed but the current version is")
      ) {
        return {
          success: false,
          error:
            "Stale request version: the request details were revised while you were reviewing. Please refresh and review the latest version.",
        };
      }

      if (msg.includes("is not awaiting a decision")) {
        return {
          success: false,
          error:
            "This approval request is no longer awaiting a decision. It may have already been resolved or withdrawn.",
        };
      }

      if (
        code === "42501" ||
        msg.includes("Not authorized") ||
        msg.includes("requires an active")
      ) {
        return {
          success: false,
          error:
            "You are not authorized to make this decision. An active grant for the designated approver role and scope is required.",
        };
      }

      return {
        success: false,
        error:
          "An unexpected error occurred while recording your decision. Please try again.",
      };
    }

    // 4. Revalidate cache
    revalidatePath("/approvals");
    revalidatePath(`/approvals/${requestId}`);

    return {
      success: true,
      data: { id: decisionId },
    };
  } catch {
    return {
      success: false,
      error: "Unable to connect to the database. Please check your connection.",
    };
  }
}
