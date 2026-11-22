"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import { canAccessRolesAdmin } from "../utils/admin-authorization";
import {
  validateRequestRoleGrantInput,
  type RequestRoleGrantInput,
  type RoleActionResult,
} from "../types/roles";

/**
 * Server Action for requesting a new scoped role grant.
 *
 * Enforces PostgreSQL database authority:
 * - Invokes public.request_role_grant(...) command RPC.
 * - Caller must hold an active 'governance' or 'platform_admin' grant.
 * - Does not trust client-supplied actor or requester IDs; derives caller from auth session.
 * - Validates scope constraints and terms via Zod and database triggers.
 */
export async function requestRoleGrant(
  input: RequestRoleGrantInput,
): Promise<RoleActionResult> {
  // 1. Validate input structure
  const validation = validateRequestRoleGrantInput(input);
  if (!validation.valid || !validation.data) {
    return {
      success: false,
      fieldErrors: validation.fieldErrors,
      error: validation.error ?? "Invalid role grant request parameters.",
    };
  }

  const { userId, role, scopeType, scopeId, reason, validUntil, isSenior } =
    validation.data;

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
          "Authentication required. Please sign in to request a role grant.",
      };
    }

    const authResult = await getUserAuthorization(supabase, user.id);
    if (!canAccessRolesAdmin(authResult)) {
      return {
        success: false,
        error:
          "Permission denied: Only governance members or platform admins can request role grants.",
      };
    }

    // 3. Invoke database command RPC
    const { data: grantId, error: rpcError } = await supabase.rpc(
      "request_role_grant",
      {
        p_user_id: userId,
        p_role: role,
        p_scope_type: scopeType,
        p_scope_id: scopeId ?? (null as unknown as string),
        p_reason: reason,
        p_valid_until: validUntil ?? undefined,
        p_is_senior: isSenior,
      },
    );

    if (rpcError) {
      const msg = rpcError.message || "";
      const code = rpcError.code || "";

      if (
        code === "42501" ||
        msg.includes("Not authorized") ||
        msg.includes("requires an active")
      ) {
        return {
          success: false,
          error:
            "Not authorized to request role grants. Requires an active governance or platform admin grant.",
        };
      }

      if (code === "23503" || msg.includes("does not exist")) {
        return {
          success: false,
          error:
            "The specified grantee member or target scope target does not exist.",
        };
      }

      if (
        code === "23P01" ||
        msg.includes("role_grants_no_overlap") ||
        msg.includes("exclusion constraint")
      ) {
        return {
          success: false,
          error:
            "A conflicting active or pending role grant already exists for this member, role, and scope in this validity window.",
        };
      }

      if (
        code === "23514" ||
        msg.includes("role_grants_senior_check") ||
        msg.includes("role_grants_validity_check")
      ) {
        return {
          success: false,
          error:
            "Grant request violated terms validation: please ensure expiration is in the future and senior flags apply only to scorers.",
        };
      }

      return {
        success: false,
        error:
          "An unexpected error occurred while requesting the role grant. Please try again.",
      };
    }

    // 4. Revalidate cache
    revalidatePath("/settings/roles");
    revalidatePath("/admin/roles");

    return {
      success: true,
      data: {
        id: grantId,
        status: "pending_approval",
      },
    };
  } catch {
    return {
      success: false,
      error: "Unable to connect to the database. Please check your connection.",
    };
  }
}
