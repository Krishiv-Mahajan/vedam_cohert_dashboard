"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  validateProfileInput,
  type UpdateProfileInput,
  type UpdateProfileResult,
  type ProfileContactDetails,
} from "../types/profile";

/**
 * Server Action for updating the current user's profile and contact details.
 *
 * Enforces RLS:
 * - "profiles: users update own profile" (id = auth.uid())
 * - "profile contact details: users insert own / users update own" (user_id = auth.uid())
 * - Updates only user-editable columns: full_name, display_name, avatar_url, bio, phone, personal_email, share_with_pod.
 * - Does not modify account email, created_at, or verified identity links.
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

    const {
      full_name,
      display_name,
      bio,
      avatar_url,
      phone,
      personal_email,
      share_with_pod,
    } = validation.data;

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

    // 4. Upsert public.profile_contact_details ONLY if contact fields were supplied
    let contactDetails: ProfileContactDetails | null = null;
    const hasContactEdits =
      phone !== undefined ||
      personal_email !== undefined ||
      share_with_pod !== undefined;

    if (hasContactEdits) {
      // Fetch existing contact details to preserve omitted fields during partial updates
      const { data: existingContact } = await supabase
        .from("profile_contact_details")
        .select("phone, personal_email, share_with_pod")
        .eq("user_id", user.id)
        .maybeSingle();

      const newPhone =
        phone !== undefined ? phone : (existingContact?.phone ?? null);
      const newPersonalEmail =
        personal_email !== undefined
          ? personal_email
          : (existingContact?.personal_email ?? null);
      const newShareWithPod =
        share_with_pod !== undefined
          ? share_with_pod
          : (existingContact?.share_with_pod ?? false);

      const { data: updatedContact, error: contactError } = await supabase
        .from("profile_contact_details")
        .upsert(
          {
            user_id: user.id,
            phone: newPhone,
            personal_email: newPersonalEmail,
            share_with_pod: newShareWithPod,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "user_id" },
        )
        .select(
          "user_id, phone, personal_email, share_with_pod, created_at, updated_at",
        )
        .single();

      if (contactError) {
        console.error("[UPDATE_PROFILE_CONTACT_ERROR]", contactError.message);
        return {
          success: false,
          error: "Failed to update contact details. Please try again.",
        };
      }
      contactDetails = updatedContact;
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
      contactDetails,
    };
  } catch (err) {
    console.error("[UPDATE_PROFILE_UNEXPECTED]", err);
    return {
      success: false,
      error: "An unexpected error occurred while saving your profile.",
    };
  }
}
