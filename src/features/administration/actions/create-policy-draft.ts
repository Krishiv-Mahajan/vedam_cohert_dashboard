"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import { canAccessPoliciesAdmin } from "../utils/admin-authorization";
import type { Json } from "@/types/database";
import {
  validateCreatePolicyDraftInput,
  type CreatePolicyDraftInput,
  type PolicyActionResult,
} from "../types/policies";

/**
 * Server Action for drafting a new policy version.
 *
 * Enforces PostgreSQL authority:
 * - Actor identity derived strictly from session (auth.uid()).
 * - RLS enforces governance role requirement (private.holds_any_role(['governance'])).
 * - Version number auto-incremented atomically based on highest existing version for policy.
 * - Initial status must be 'draft'.
 */
export async function createPolicyDraft(
  input: CreatePolicyDraftInput,
): Promise<PolicyActionResult> {
  const validation = validateCreatePolicyDraftInput(input);
  if (!validation.valid || !validation.data) {
    return {
      success: false,
      fieldErrors: validation.fieldErrors,
      error: validation.error ?? "Invalid policy draft parameters.",
    };
  }

  const { policyId, config, unresolvedKeys, publicSummary } = validation.data;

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
          "Authentication required. Please sign in to draft a policy version.",
      };
    }

    const authResult = await getUserAuthorization(supabase, user.id);
    if (!canAccessPoliciesAdmin(authResult)) {
      return {
        success: false,
        error:
          "Permission denied: Only governance members or platform admins can draft policy versions.",
      };
    }

    // Determine next version number for this policy
    const { data: latestVersion, error: versionFetchError } = await supabase
      .from("policy_versions")
      .select("version_number")
      .eq("policy_id", policyId)
      .order("version_number", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (versionFetchError) {
      return {
        success: false,
        error: "Failed to determine next policy version number.",
      };
    }

    const nextVersionNumber = (latestVersion?.version_number ?? 0) + 1;

    // Insert new policy version record
    const { data, error: insertError } = await supabase
      .from("policy_versions")
      .insert({
        policy_id: policyId,
        version_number: nextVersionNumber,
        status: "draft",
        config: config as NonNullable<Json>,
        unresolved_keys: unresolvedKeys,
        public_summary: publicSummary ?? null,
        drafted_by: user.id,
      })
      .select("id")
      .single();

    if (insertError) {
      const msg = insertError.message || "";
      const code = insertError.code || "";

      if (code === "42501" || msg.includes("row-level security")) {
        return {
          success: false,
          error: "Governance authority required to draft policy versions.",
        };
      }

      if (code === "23503") {
        return {
          success: false,
          error: "Specified parent policy does not exist.",
        };
      }

      if (code === "23505") {
        return {
          success: false,
          error:
            "A policy version with this version number was already created concurrently. Please try again.",
        };
      }

      return {
        success: false,
        error: "Failed to create policy draft. Please try again.",
      };
    }

    revalidatePath("/settings/policies", "layout");
    revalidatePath("/policies");

    return {
      success: true,
      versionId: data.id,
    };
  } catch {
    return {
      success: false,
      error: "An unexpected error occurred while creating the policy draft.",
    };
  }
}
