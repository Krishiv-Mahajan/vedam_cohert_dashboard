import { createClient } from "@/lib/supabase/server";
import type { UserProfile } from "../types/profile";

/**
 * Retrieves the current user's profile from public.profiles under Row Level Security.
 * Returns null if user is unauthenticated or profile does not exist.
 */
export async function getUserProfile(
  userId?: string,
): Promise<{ profile: UserProfile | null; error?: string }> {
  try {
    const supabase = await createClient();

    let targetUserId = userId;
    let email = "";

    if (!targetUserId) {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError || !user) {
        return { profile: null, error: "Unauthenticated" };
      }

      targetUserId = user.id;
      email = user.email || "";
    }

    const { data: profileRow, error: profileError } = await supabase
      .from("profiles")
      .select(
        "id, full_name, display_name, avatar_url, bio, created_at, updated_at",
      )
      .eq("id", targetUserId)
      .single();

    if (profileError) {
      // If row not found, return empty profile shape with user email
      if (profileError.code === "PGRST116") {
        return {
          profile: {
            id: targetUserId,
            email,
            full_name: "",
            display_name: null,
            avatar_url: null,
            bio: null,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          },
        };
      }
      console.error("[GET_USER_PROFILE_ERROR]", profileError.message);
      return { profile: null, error: "Failed to load user profile." };
    }

    return {
      profile: {
        id: profileRow.id,
        email,
        full_name: profileRow.full_name,
        display_name: profileRow.display_name,
        avatar_url: profileRow.avatar_url,
        bio: profileRow.bio,
        created_at: profileRow.created_at,
        updated_at: profileRow.updated_at,
      },
    };
  } catch (err) {
    console.error("[GET_USER_PROFILE_UNEXPECTED]", err);
    return { profile: null, error: "An unexpected error occurred." };
  }
}
