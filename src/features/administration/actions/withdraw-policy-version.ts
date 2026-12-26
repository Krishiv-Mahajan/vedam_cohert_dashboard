"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import { canAccessPoliciesAdmin } from "../utils/admin-authorization";
import {
  validateWithdrawPolicyVersionInput,
  type PolicyActionResult,
  type WithdrawPolicyVersionInput,
} from "../types/policies";

/**
 * Server Action for withdrawing an unapproved policy version (draft or in_review).
 *
 * Enforces PostgreSQL authority:
 * - Only 'draft' and 'in_review' versions may be transitioned to 'withdrawn'.
 * - Approved, superseded, or already withdrawn versions cannot be modified.
 * - RLS enforces governance role requirement.
 * - Optionally records a withdrawal reason in policy_version_comments.
 */
export async function withdrawPolicyVersion(
  input: WithdrawPolicyVersionInput,
): Promise<PolicyActionResult> {
  const validation = validateWithdrawPolicyVersionInput(input);
  if (!validation.valid || !validation.data) {
    return {
      success: false,
      fieldErrors: validation.fieldErrors,
      error: validation.error ?? "Invalid withdrawal parameters.",
    };
  }

  const { versionId, reason } = validation.data;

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
          "Authentication required. Please sign in to withdraw this version.",
      };
    }

    const authResult = await getUserAuthorization(supabase, user.id);
    if (!canAccessPoliciesAdmin(authResult)) {
      return {
        success: false,
        error: "Governance authority required to withdraw policy versions.",
      };
    }

    // Inspect current version status
    const { data: currentVersion, error: fetchError } = await supabase
      .from("policy_versions")
      .select("id, status")
      .eq("id", versionId)
      .maybeSingle();

    if (fetchError || !currentVersion) {
      return {
        success: false,
        error: "Policy version not found.",
      };
    }

    if (
      currentVersion.status !== "draft" &&
      currentVersion.status !== "in_review"
    ) {
      return {
        success: false,
        error: `Policy version is ${currentVersion.status} and cannot be withdrawn. Only draft or in-review versions can be withdrawn.`,
      };
    }

    // Transition status to withdrawn
    const { error: updateError } = await supabase
      .from("policy_versions")
      .update({ status: "withdrawn" })
      .eq("id", versionId);

    if (updateError) {
      const msg = updateError.message || "";
      const code = updateError.code || "";

      if (code === "42501" || msg.includes("row-level security")) {
        return {
          success: false,
          error: "Governance authority required to withdraw policy versions.",
        };
      }

      if (msg.includes("cannot be changed")) {
        return {
          success: false,
          error: "This policy version is immutable and cannot be withdrawn.",
        };
      }

      return {
        success: false,
        error: "Failed to withdraw policy version.",
      };
    }

    // If reason provided, record in comments
    if (reason && reason.trim().length > 0) {
      await supabase.from("policy_version_comments").insert({
        policy_version_id: versionId,
        author_id: user.id,
        body: `Withdrawn: ${reason.trim()}`,
      });
    }

    revalidatePath("/settings/policies", "layout");
    revalidatePath("/policies");

    return {
      success: true,
      versionId,
    };
  } catch {
    return {
      success: false,
      error:
        "An unexpected error occurred while withdrawing the policy version.",
    };
  }
}
