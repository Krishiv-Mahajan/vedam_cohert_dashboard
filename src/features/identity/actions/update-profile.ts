"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  validateProfileInput,
  type UpdateProfileInput,
  type UpdateProfileResult,
} from "../types/profile";

/**
 * Server Action for updating the current user's profile information.
 *
 * Enforces RLS:
 * - "profiles: users update own profile" (id = auth.uid())
 * - Updates only user-editable columns: full_name, display_name, avatar_url, bio.
 * - Does not modify email, created_at, or verified identity links.
 */
export async function updateProfile(
  input: UpdateProfileInput,
): Promise<UpdateProfileResult> {
  try {
    const supabase = await createClient();

    // 1. Authenticate caller
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return {
        success: false,
        error: "You must be signed in to update your profile.",
      };
    }

    // 2. Validate input against schema constraints
    const validation = validateProfileInput(input);
    if (!validation.valid || !validation.data) {
      return {
        success: false,
        fieldErrors: validation.fieldErrors,
        error: "Please correct the highlighted fields.",
      };
    }

    const { full_name, display_name, bio, avatar_url } = validation.data;

    // 3. Update public.profiles under caller JWT and RLS
    const { data: updated, error: updateError } = await supabase
      .from("profiles")
      .update({
        full_name,
        display_name,
        bio,
        avatar_url,
        updated_at: new Date().toISOString(),
      })
      .eq("id", user.id)
      .select(
        "id, full_name, display_name, avatar_url, bio, created_at, updated_at",
      )
      .single();

    if (updateError || !updated) {
      console.error("[UPDATE_PROFILE_ERROR]", updateError?.message);
      return {
        success: false,
        error: "Failed to update profile. Please try again.",
      };
    }

    revalidatePath("/settings/profile");
    revalidatePath("/welcome");

    return {
      success: true,
      data: {
        id: updated.id,
        email: user.email || "",
        full_name: updated.full_name,
        display_name: updated.display_name,
        avatar_url: updated.avatar_url,
        bio: updated.bio,
        created_at: updated.created_at,
        updated_at: updated.updated_at,
      },
    };
  } catch (err) {
    console.error("[UPDATE_PROFILE_UNEXPECTED]", err);
    return {
      success: false,
      error: "An unexpected error occurred while saving your profile.",
    };
  }
}
