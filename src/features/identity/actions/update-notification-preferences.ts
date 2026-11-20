"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  updateNotificationPreferencesSchema,
  type UpdateNotificationPreferencesInput,
} from "../types/preferences";

export interface UpdatePreferencesResult {
  success: boolean;
  error?: string;
  fieldErrors?: Record<string, string>;
}

/**
 * Server action to update user's notification preferences.
 *
 * Enforces RLS:
 * - "notification preferences: users manage own" (user_id = auth.uid())
 * - Invariant: email_enabled = true requires Decision D09 to be resolved.
 */
export async function updateNotificationPreferences(
  input: UpdateNotificationPreferencesInput,
): Promise<UpdatePreferencesResult> {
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
        error: "You must be signed in to update notification preferences.",
      };
    }

    // 2. Validate input schema
    const validation = updateNotificationPreferencesSchema.safeParse(input);
    if (!validation.success) {
      const fieldErrors: Record<string, string> = {};
      validation.error.issues.forEach((err) => {
        fieldErrors[err.path.join(".")] = err.message;
      });
      return {
        success: false,
        fieldErrors,
        error: "Invalid preferences format.",
      };
    }

    const { preferences } = validation.data;

    // 3. Check Decision D09 if any category enables email notifications
    const enablesEmail = preferences.some((p) => p.emailEnabled);
    if (enablesEmail) {
      const { data: d09 } = await supabase
        .from("policy_decisions")
        .select("status")
        .eq("code", "D09")
        .maybeSingle();

      if (d09?.status !== "resolved") {
        return {
          success: false,
          error:
            "Email notifications are currently disabled pending governance policy approval for external notification channels (Decision D09). You can still customize your in-app notifications.",
        };
      }
    }

    // 4. Upsert preferences under caller's JWT
    const rowsToUpsert = preferences.map((p) => ({
      user_id: user.id,
      category: p.category,
      in_app_enabled: p.inAppEnabled,
      email_enabled: p.emailEnabled,
      updated_at: new Date().toISOString(),
    }));

    const { error: upsertError } = await supabase
      .from("notification_preferences")
      .upsert(rowsToUpsert, { onConflict: "user_id,category" });

    if (upsertError) {
      console.error(
        "[UPDATE_NOTIFICATION_PREFERENCES_ERROR]",
        upsertError.message,
      );
      if (upsertError.code === "P0001" && upsertError.message.includes("D09")) {
        return {
          success: false,
          error:
            "Email notifications are blocked because policy decision D09 is unresolved.",
        };
      }
      return {
        success: false,
        error: "Failed to update notification preferences. Please try again.",
      };
    }

    revalidatePath("/settings/profile");

    return {
      success: true,
    };
  } catch (err) {
    console.error("[UPDATE_NOTIFICATION_PREFERENCES_UNEXPECTED]", err);
    return {
      success: false,
      error:
        "An unexpected error occurred while saving notification preferences.",
    };
  }
}
