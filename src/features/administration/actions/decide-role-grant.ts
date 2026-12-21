"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import {
  validateDecideRoleGrantInput,
  type DecideRoleGrantInput,
  type RoleActionResult,
} from "../types/roles";

/**
 * Server Action for deciding a pending role grant request (approve or reject).
 *
 * Enforces PostgreSQL database authority:
 * - Invokes public.decide_role_grant(...) command RPC.
 * - Caller must hold an active 'governance' grant (platform admins cannot decide).
 * - Enforces separation of duties (neither the grantee nor the requester can decide).
 * - Requires a non-empty decision reason.
 */
export async function decideRoleGrant(
  input: DecideRoleGrantInput,
): Promise<RoleActionResult> {
  // 1. Validate input structure
  const validation = validateDecideRoleGrantInput(input);
  if (!validation.valid || !validation.data) {
    return {
      success: false,
      fieldErrors: validation.fieldErrors,
      error: validation.error ?? "Invalid role grant decision parameters.",
    };
  }

  const { grantId, approve, reason } = validation.data;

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
          "Authentication required. Please sign in to decide this role grant.",
      };
    }

    const authResult = await getUserAuthorization(supabase, user.id);
    const isGovernance = (authResult.activeRoles || []).some(
      (r) => r.role === "governance" && r.scope_type === "global",
    );
    if (!isGovernance) {
      return {
        success: false,
        error:
          "Permission denied: Only governance members can decide role grants. Platform administrators receive no implicit decision authority.",
      };
    }

    // 3. Invoke database command RPC
    const { error: rpcError } = await supabase.rpc("decide_role_grant", {
      p_grant_id: grantId,
      p_approve: approve,
      p_reason: reason,
    });

    if (rpcError) {
      const msg = rpcError.message || "";
      const code = rpcError.code || "";

      if (
        msg.includes("Separation of duties") ||
        msg.includes("grantee or requester cannot decide")
      ) {
        return {
          success: false,
          error:
            "Separation of duties: neither the grantee nor the requester can decide this role grant. An independent governance member must decide.",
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
            "Not authorized to decide role grants. Requires an active governance grant. Platform administrators receive no implicit decision authority.",
        };
      }

      if (msg.includes("is not awaiting approval")) {
        return {
          success: false,
          error:
            "This role grant request is no longer awaiting approval. It may have already been resolved or revoked.",
        };
      }

      return {
        success: false,
        error:
          "An unexpected error occurred while recording the role grant decision. Please try again.",
      };
    }

    // 4. Revalidate cache
    revalidatePath("/settings/roles");
    revalidatePath("/admin/roles");

    return {
      success: true,
      data: {
        id: grantId,
        status: approve ? "active" : "rejected",
      },
    };
  } catch {
    return {
      success: false,
      error: "Unable to connect to the database. Please check your connection.",
    };
  }
}
