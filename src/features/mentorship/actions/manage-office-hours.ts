"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { BlockerActionResult } from "../types/blockers";

/**
 * Book an upcoming office hour slot in the student's pod (F09).
 * Enforced by RLS `office hour bookings: members manage own`.
 */
export async function bookOfficeHour(
  officeHourId: string,
  membershipId: string,
  topic?: string,
): Promise<BlockerActionResult> {
  if (!officeHourId || !membershipId) {
    return { success: false, error: "Invalid office hour or membership." };
  }

  const cleanTopic = topic?.trim().slice(0, 1000) || null;

  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Authentication required." };
    }

    const { error } = await supabase.from("office_hour_bookings").upsert(
      {
        office_hour_id: officeHourId,
        membership_id: membershipId,
        status: "booked",
        topic: cleanTopic,
      },
      { onConflict: "office_hour_id,membership_id" },
    );

    if (error) {
      return {
        success: false,
        error: error.message || "Could not book office hour.",
      };
    }

    revalidatePath("/app/pod");
    return { success: true, message: "Office hour slot booked." };
  } catch (err) {
    console.error("[bookOfficeHour] Error:", err);
    return { success: false, error: "Unexpected error booking office hour." };
  }
}

/**
 * Cancel the student's own office hour booking (F09).
 */
export async function cancelOfficeHourBooking(
  officeHourId: string,
  membershipId: string,
): Promise<BlockerActionResult> {
  if (!officeHourId || !membershipId) {
    return { success: false, error: "Invalid office hour or membership." };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Authentication required." };
    }

    const { error } = await supabase
      .from("office_hour_bookings")
      .update({ status: "cancelled" })
      .eq("office_hour_id", officeHourId)
      .eq("membership_id", membershipId);

    if (error) {
      return {
        success: false,
        error: error.message || "Could not cancel booking.",
      };
    }

    revalidatePath("/app/pod");
    return { success: true, message: "Office hour booking cancelled." };
  } catch (err) {
    console.error("[cancelOfficeHourBooking] Error:", err);
    return { success: false, error: "Unexpected error cancelling booking." };
  }
}
