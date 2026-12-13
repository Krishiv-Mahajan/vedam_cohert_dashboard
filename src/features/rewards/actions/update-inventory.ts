"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { submitInventory } from "../queries/submit-inventory";
export async function updateInventory(input: unknown) {
  const result = await submitInventory(await createClient(), input);
  if (result.ok)
    try {
      revalidatePath("/rewards/inventory", "layout");
      revalidatePath("/rewards/catalogue");
    } catch {
      console.error("[INVENTORY_REVALIDATE_FAILED]");
    }
  return result;
}
