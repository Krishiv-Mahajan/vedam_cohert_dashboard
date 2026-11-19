"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  directoryOptInSchema,
  type UpdateDirectoryOptInResult,
} from "../types/alumni";

export async function updateDirectoryOptIn(
  alumniMembershipId: string,
  directoryOptIn: boolean,
): Promise<UpdateDirectoryOptInResult> {
  try {
    const validated = directoryOptInSchema.safeParse({
      alumniMembershipId,
      directoryOptIn,
    });

    if (!validated.success) {
      return {
        success: false,
        error: validated.error.issues[0]?.message || "Invalid input parameters",
      };
    }

    const supabase = await createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return {
        success: false,
        error: "You must be signed in to update directory preferences.",
      };
    }

    // Direct update under authenticated RLS policy "alumni: update own directory preference"
    const { error: updateError } = await supabase
      .from("alumni_memberships")
      .update({ directory_opt_in: validated.data.directoryOptIn })
      .eq("id", validated.data.alumniMembershipId)
      .eq("user_id", user.id);

    if (updateError) {
      console.error("Error updating alumni directory preference:", updateError);
      return {
        success: false,
        error: updateError.message || "Failed to update directory preference.",
      };
    }

    revalidatePath("/alumni");
    revalidatePath("/settings/profile");

    return {
      success: true,
      directoryOptIn: validated.data.directoryOptIn,
    };
  } catch (err: unknown) {
    console.error("Unexpected error in updateDirectoryOptIn:", err);
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "An unexpected error occurred while updating preferences.",
    };
  }
}
