"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { submitReservation } from "../queries/submit-reservation";
import type { ReserveResult } from "../types/reservations";
export async function reserveReward(input: unknown): Promise<ReserveResult> {
  const result = await submitReservation(await createClient(), input);
  if (result.ok) {
    // Cache invalidation failure must not turn a committed reservation into a
    // reported rejection. The receipt can always be loaded through its own URL.
    try {
      for (const path of [
        "/rewards",
        "/rewards/catalogue",
        "/rewards/wallet",
        "/rewards/reservations",
      ])
        revalidatePath(path);
    } catch {
      console.error("[RESERVATION_REVALIDATE_FAILED]");
    }
  }
  return result;
}
