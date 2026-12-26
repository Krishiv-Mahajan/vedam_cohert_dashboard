"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import {
  validateApprovePolicyVersionInput,
  type ApprovePolicyVersionInput,
  type PolicyActionResult,
} from "../types/policies";

/**
 * Server Action for approving a policy version through the hardened database RPC.
 *
 * Enforces PostgreSQL authority:
 * - Invokes public.approve_policy_version(uuid, timestamptz, text[], text).
 * - Enforces separation of duties (drafter cannot approve).
 * - Enforces non-retroactivity (effective_from cannot be > 5 mins in the past).
 * - Validates decision code format, unicity, and resolution status.
 * - Enforces policy-to-decision association fail-closed rules.
 * - Blocks approval when required configuration paths are unresolved or missing.
 * - Atomically supersedes previous active version and updates resolved decisions.
 * - Appends approval rationale to policy_version_comments and writes audit event.
 */
export async function approvePolicyVersion(
  input: ApprovePolicyVersionInput,
): Promise<PolicyActionResult> {
  const validation = validateApprovePolicyVersionInput(input);
  if (!validation.valid || !validation.data) {
    return {
      success: false,
      fieldErrors: validation.fieldErrors,
      error: validation.error ?? "Invalid approval parameters.",
    };
  }

  const { versionId, effectiveFrom, resolvesDecisions, resolutionNotes } =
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
          "Authentication required. Please sign in to approve this policy version.",
      };
    }

    const authResult = await getUserAuthorization(supabase, user.id);
    const isGovernance =
      authResult.isAuthorized &&
      (authResult.activeRoles || []).some(
        (r) =>
          (r.role === "governance" || r.role === "platform_admin") &&
          r.scope_type === "global",
      );

    if (!isGovernance) {
      return {
        success: false,
        error:
          "Unauthorized: only governance or platform admin officers can approve policy versions.",
      };
    }

    // Call the database-hardened RPC
    const { error: rpcError } = await supabase.rpc("approve_policy_version", {
      p_version_id: versionId,
      p_effective_from: effectiveFrom,
      p_resolves_decisions: resolvesDecisions ?? [],
      p_resolution_notes: resolutionNotes?.trim() || undefined,
    });

    if (rpcError) {
      const msg = rpcError.message || "";
      const code = rpcError.code || "";

      // 1. Separation of duties
      if (
        msg.includes("Separation of duties") ||
        msg.includes("the drafter cannot approve")
      ) {
        return {
          success: false,
          error:
            "Separation of duties violation: the drafter of this policy version cannot approve it. An independent governance member must approve.",
        };
      }

      // 2. Non-retroactivity
      if (msg.includes("Policies cannot take effect retroactively")) {
        return {
          success: false,
          error:
            "Non-retroactivity constraint: policies cannot take effect retroactively. Effective date must be now or in the future.",
        };
      }

      // 3. Status checks
      if (msg.includes("is not awaiting approval")) {
        return {
          success: false,
          error:
            "This policy version is not awaiting approval. Only draft or in-review versions can be approved.",
        };
      }

      // 4. Decision code format & validation
      if (msg.includes("Malformed policy decision code")) {
        return {
          success: false,
          error:
            "Malformed decision code format. Expected D## format (e.g. D01, D06, D07).",
        };
      }

      if (msg.includes("Unknown policy decision code")) {
        return {
          success: false,
          error:
            "Unknown policy decision code. The decision does not exist in the launch register.",
        };
      }

      if (msg.includes("Duplicate decision codes")) {
        return {
          success: false,
          error: "Duplicate decision codes specified in resolution list.",
        };
      }

      if (msg.includes("is already resolved")) {
        return {
          success: false,
          error:
            "One or more selected decisions have already been resolved by an existing policy version.",
        };
      }

      // 5. Policy-to-Decision Association & Config Blocking
      if (
        msg.includes("cannot resolve decision") ||
        msg.includes("no authoritative association")
      ) {
        return {
          success: false,
          error:
            "Policy association error: this policy is not authorized to resolve the specified decision(s).",
        };
      }

      if (msg.includes("marks") && msg.includes("as unresolved")) {
        return {
          success: false,
          error:
            "Cannot resolve decision: this policy version marks required configuration keys as unresolved.",
        };
      }

      if (msg.includes("missing required path")) {
        return {
          success: false,
          error:
            "Cannot resolve decision: the policy configuration is missing required paths.",
        };
      }

      if (
        msg.includes(
          "Resolution notes provided but no decisions were specified",
        )
      ) {
        return {
          success: false,
          error:
            "Resolution notes provided without selecting any launch decisions to resolve.",
        };
      }

      if (code === "42501" || msg.includes("Permission denied")) {
        return {
          success: false,
          error:
            "Permission denied: governance role is required to approve policy versions.",
        };
      }

      // Server-side diagnostic log for unmapped database failures
      console.error("[POLICY_APPROVAL_UNEXPECTED_ERROR]", {
        code,
        message: msg,
        details: rpcError.details,
        versionId,
      });

      return {
        success: false,
        error:
          "Approval failed due to an unexpected system error. Please verify the policy configuration and launch decisions, or contact an administrator.",
      };
    }

    revalidatePath("/settings/policies", "layout");
    revalidatePath("/policies");

    return {
      success: true,
      versionId,
    };
  } catch (err) {
    console.error("[POLICY_APPROVAL_UNHANDLED_EXCEPTION]", err);
    return {
      success: false,
      error: "An unexpected error occurred while approving the policy version.",
    };
  }
}
