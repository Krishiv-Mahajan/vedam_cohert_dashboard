"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import {
  updateSystemSettingSchema,
  type UpdateSystemSettingInput,
} from "../types/system";
import { testSystemIntegration } from "./test-system-integration";

export interface UpdateSystemSettingResult {
  success: boolean;
  message?: string;
  error?: string;
  fieldErrors?: Record<string, string>;
  testResult?: {
    success: boolean;
    message: string;
  };
}

/**
 * Server action to update a technical system configuration.
 *
 * Rules:
 * - Only platform_admin can mutate system_settings.
 * - If integration test fails, last working configuration is strictly preserved.
 * - Secret credentials are rejected at schema validation and DB check constraint.
 * - Revision is recorded in system_setting_revisions and public.audit_events.
 */
export async function updateSystemSetting(
  input: UpdateSystemSettingInput,
): Promise<UpdateSystemSettingResult> {
  try {
    const supabase = await createClient();

    // 1. Authenticate caller
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return {
        success: false,
        error: "You must be signed in to modify system settings.",
      };
    }

    // 2. Validate input schema & check secret redaction
    const validation = updateSystemSettingSchema.safeParse(input);
    if (!validation.success) {
      const fieldErrors: Record<string, string> = {};
      validation.error.issues.forEach((err) => {
        fieldErrors[err.path.join(".")] = err.message;
      });
      return {
        success: false,
        fieldErrors,
        error: "Configuration failed security or schema validation.",
      };
    }

    const { key, value, description, runTestBeforeSave } = validation.data;

    // 3. Verify active platform_admin role via authoritative authorization resolver
    const authResult = await getUserAuthorization(supabase, user.id);
    const isPlatformAdmin =
      authResult.isAuthorized &&
      (authResult.activeRoles || []).some(
        (r) => r.role === "platform_admin" && r.scope_type === "global",
      );

    if (!isPlatformAdmin) {
      return {
        success: false,
        error:
          "Unauthorized: only platform administrators can modify system settings.",
      };
    }

    // 4. Pre-flight integration test if requested
    if (runTestBeforeSave) {
      const testOutcome = await testSystemIntegration(key, value);
      if (!testOutcome.success) {
        return {
          success: false,
          error: `Integration test failed: ${testOutcome.message}. Last working configuration preserved.`,
          testResult: {
            success: false,
            message: testOutcome.message,
          },
        };
      }
    }

    // 5. Apply update under caller JWT and RLS
    const { error: updateError } = await supabase
      .from("system_settings")
      .update({
        value: value as unknown as NonNullable<import("@/types/database").Json>,
        description: description ?? null,
        updated_by: user.id,
        updated_at: new Date().toISOString(),
      })
      .eq("key", key);

    if (updateError) {
      console.error("[UPDATE_SYSTEM_SETTING_ERROR]", updateError.message);
      if (
        updateError.message.includes("system_settings_no_secrets_check") ||
        updateError.message.includes("system_settings_value_no_secrets_check")
      ) {
        return {
          success: false,
          error:
            "Security violation: technical credentials and secrets cannot be stored in system settings.",
        };
      }
      return {
        success: false,
        error: `Database error updating setting: ${updateError.message}`,
      };
    }

    revalidatePath("/settings/system");
    revalidatePath("/settings/audit");

    return {
      success: true,
      message: `System setting '${key}' updated successfully. Revision and audit log recorded.`,
      testResult: runTestBeforeSave
        ? {
            success: true,
            message: "Integration pre-flight verified successfully.",
          }
        : undefined,
    };
  } catch (err) {
    console.error("[UPDATE_SYSTEM_SETTING_UNEXPECTED]", err);
    return {
      success: false,
      error: "An unexpected error occurred while updating the system setting.",
    };
  }
}
