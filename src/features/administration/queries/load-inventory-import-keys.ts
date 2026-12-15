import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { inventoryPlanRowSchema } from "../types/imports";

/** Read only the identifiers needed for this preview; authorization is also in SQL. */
export async function loadInventoryImportKeys(
  supabase: SupabaseClient<Database>,
  cohortId: string,
  rows: Array<Record<string, unknown>>,
): Promise<Set<string> | null> {
  const keys = new Set<string>();
  for (const row of rows) {
    const parsed = inventoryPlanRowSchema.safeParse(row);
    // Invalid rows remain validation conflicts in the normal preview parser.
    if (parsed.success) keys.add(parsed.data.sku);
  }
  const requested = [...keys];
  const existing = new Set<string>();
  for (let offset = 0; offset < requested.length; offset += 1000) {
    const { data, error } = await supabase.rpc(
      "get_inventory_import_existing_keys",
      {
        p_cohort_id: cohortId,
        p_keys: requested.slice(offset, offset + 1000),
      },
    );
    // Never turn a failed existence lookup into misleading "create" decisions.
    if (error || !data) return null;
    for (const row of data) existing.add(row.existing_key);
  }
  return existing;
}
