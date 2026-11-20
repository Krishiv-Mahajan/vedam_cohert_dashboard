"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export interface RevokeSessionsResult {
  success: boolean;
  message?: string;
  error?: string;
}

/**
 * Revokes active sessions for the current user.
 *
 * Scope:
 * - 'others': Revokes all other sessions while preserving the current device session.
 * - 'global': Revokes all active sessions globally across all devices.
 */
export async function revokeSessions(
  scope: "others" | "global" = "others",
): Promise<RevokeSessionsResult> {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return {
        success: false,
        error: "You must be signed in to manage sessions.",
      };
    }

    const { error: signOutError } = await supabase.auth.signOut({ scope });

    if (signOutError) {
      console.error("[REVOKE_SESSIONS_ERROR]", signOutError.message);
      return {
        success: false,
        error: "Failed to revoke sessions. Please try again.",
      };
    }

    revalidatePath("/settings/profile");

    return {
      success: true,
      message:
        scope === "others"
          ? "Successfully signed out of all other devices and active sessions."
          : "Successfully signed out of all sessions globally.",
    };
  } catch (err) {
    console.error("[REVOKE_SESSIONS_UNEXPECTED]", err);
    return {
      success: false,
      error: "An unexpected error occurred while revoking sessions.",
    };
  }
}
