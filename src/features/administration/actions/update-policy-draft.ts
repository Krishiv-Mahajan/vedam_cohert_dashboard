"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import { canAccessPoliciesAdmin } from "../utils/admin-authorization";
import type { Json } from "@/types/database";
import {
  validateUpdatePolicyDraftInput,
  type PolicyActionResult,
  type UpdatePolicyDraftInput,
} from "../types/policies";

/**
 * Server Action for updating an existing unapproved policy version (draft or in_review).
 *
 * Enforces PostgreSQL authority:
 * - Approved, superseded, or withdrawn versions cannot be modified (guarded by private.guard_policy_version_update()).
 * - RLS enforces governance role requirement.
 * - Only configuration, unresolved keys, and public summary may be updated.
 */
export async function updatePolicyDraft(
  input: UpdatePolicyDraftInput,
): Promise<PolicyActionResult> {
  const validation = validateUpdatePolicyDraftInput(input);
  if (!validation.valid || !validation.data) {
    return {
      success: false,
      fieldErrors: validation.fieldErrors,
      error: validation.error ?? "Invalid policy update parameters.",
    };
  }

  const { versionId, config, unresolvedKeys, publicSummary } = validation.data;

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
          "Authentication required. Please sign in to update this policy draft.",
      };
    }

    const authResult = await getUserAuthorization(supabase, user.id);
    if (!canAccessPoliciesAdmin(authResult)) {
      return {
        success: false,
        error:
          "Unauthorized: only governance officers or platform admins can update policy drafts.",
      };
    }

    // Inspect target version's current status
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
        error: `Policy version is ${currentVersion.status} and cannot be modified. Draft a new version instead.`,
      };
    }

    // Perform database update
    const { error: updateError } = await supabase
      .from("policy_versions")
      .update({
        config: config as NonNullable<Json>,
        unresolved_keys: unresolvedKeys,
        public_summary: publicSummary ?? null,
      })
      .eq("id", versionId);

    if (updateError) {
      const msg = updateError.message || "";
      const code = updateError.code || "";

      if (code === "42501" || msg.includes("row-level security")) {
        return {
          success: false,
          error: "Governance authority required to update policy versions.",
        };
      }

      if (msg.includes("cannot be changed")) {
        return {
          success: false,
          error: "This policy version is immutable and cannot be updated.",
        };
      }

      return {
        success: false,
        error: "Failed to update policy draft. Please try again.",
      };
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
      error: "An unexpected error occurred while updating the policy draft.",
    };
  }
}
