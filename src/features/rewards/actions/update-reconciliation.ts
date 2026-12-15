"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { submitReconciliation } from "../queries/submit-reconciliation";
export async function updateReconciliation(input: unknown) {
  const result = await submitReconciliation(await createClient(), input);
  if (result.ok)
    try {
      for (const path of [
        "/rewards/inventory",
        "/rewards/catalogue",
        "/rewards/fulfillment",
        "/rewards/reservations",
      ])
        revalidatePath(path, "layout");
    } catch {
      console.error("[STOCK_RECONCILIATION_REVALIDATE_FAILED]");
    }
  return result;
}
