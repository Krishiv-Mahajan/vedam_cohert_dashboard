"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { applyLifecycleCommand } from "../queries/apply-lifecycle-command";
import type { LifecycleActionResult } from "../types/fulfillment";
export async function reservationLifecycle(
  input: unknown,
): Promise<LifecycleActionResult> {
  const result = await applyLifecycleCommand(await createClient(), input);
  if (result.ok)
    try {
      for (const path of [
        "/rewards",
        "/rewards/fulfillment",
        "/rewards/reservations",
        "/rewards/reservations/manage",
        "/rewards/wallet",
        "/rewards/catalogue",
      ])
        revalidatePath(path);
    } catch {
      console.error("[REWARD_LIFECYCLE_CACHE_FAILED]");
    }
  return result;
}
