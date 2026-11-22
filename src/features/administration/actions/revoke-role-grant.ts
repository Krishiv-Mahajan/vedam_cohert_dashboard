"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import { canAccessRolesAdmin } from "../utils/admin-authorization";
import {
  validateRevokeRoleGrantInput,
  type RevokeRoleGrantInput,
  type RoleActionResult,
} from "../types/roles";

/**
 * Server Action for revoking an active role grant.
 *
 * Enforces PostgreSQL database authority:
 * - Invokes public.revoke_role_grant(...) command RPC.
 * - Caller must hold an active 'governance' or 'platform_admin' grant.
 * - Enforces separation of duties (a user cannot revoke their own grant).
 * - Target grant must be currently in 'active' status.
 */
export async function revokeRoleGrant(
  input: RevokeRoleGrantInput,
): Promise<RoleActionResult> {
  // 1. Validate input structure
  const validation = validateRevokeRoleGrantInput(input);
  if (!validation.valid || !validation.data) {
    return {
      success: false,
      fieldErrors: validation.fieldErrors,
      error: validation.error ?? "Invalid role grant revocation parameters.",
    };
  }

  const { grantId, reason } = validation.data;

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
          "Authentication required. Please sign in to revoke a role grant.",
      };
    }

    const authResult = await getUserAuthorization(supabase, user.id);
    if (!canAccessRolesAdmin(authResult)) {
      return {
        success: false,
        error:
          "Permission denied: Only governance members or platform admins can revoke role grants.",
      };
    }

    // 3. Invoke database command RPC
    const { error: rpcError } = await supabase.rpc("revoke_role_grant", {
      p_grant_id: grantId,
      p_reason: reason,
    });

    if (rpcError) {
      const msg = rpcError.message || "";
      const code = rpcError.code || "";

      if (
        msg.includes("Separation of duties") ||
        msg.includes("revoke your own grant")
      ) {
        return {
          success: false,
          error:
            "Separation of duties: you cannot revoke your own role grant. Please request another governance approver to execute this revocation.",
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
            "Not authorized to revoke role grants. Requires an active governance or platform admin grant.",
        };
      }

      if (msg.includes("is not active")) {
        return {
          success: false,
          error:
            "This role grant is not currently active. Only active grants can be revoked.",
        };
      }

      return {
        success: false,
        error:
          "An unexpected error occurred while revoking the role grant. Please try again.",
      };
    }

    // 4. Revalidate cache
    revalidatePath("/settings/roles");
    revalidatePath("/admin/roles");

    return {
      success: true,
      data: {
        id: grantId,
        status: "revoked",
      },
    };
  } catch {
    return {
      success: false,
      error: "Unable to connect to the database. Please check your connection.",
    };
  }
}
