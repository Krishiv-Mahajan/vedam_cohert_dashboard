import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import type { RoleGrantItem } from "../types/roles";

/**
 * Batch-resolves human-readable labels for track and cohort scope targets.
 */
export async function enrichRoleGrantScopeLabels(
  supabase: SupabaseClient<Database>,
  items: RoleGrantItem[],
): Promise<RoleGrantItem[]> {
  const trackIds = Array.from(
    new Set(
      items
        .filter((i) => i.scope_type === "track" && Boolean(i.scope_id))
        .map((i) => i.scope_id as string),
    ),
  );

  const cohortIds = Array.from(
    new Set(
      items
        .filter((i) => i.scope_type === "cohort" && Boolean(i.scope_id))
        .map((i) => i.scope_id as string),
    ),
  );

  const trackMap = new Map<string, string>();
  const cohortMap = new Map<string, string>();

  if (trackIds.length > 0) {
    const { data: tracks } = await supabase
      .from("tracks")
      .select("id, name, code")
      .in("id", trackIds);
    for (const t of tracks ?? []) {
      trackMap.set(t.id, `${t.name} (${t.code})`);
    }
  }

  if (cohortIds.length > 0) {
    const { data: cohorts } = await supabase
      .from("cohorts")
      .select("id, code, name")
      .in("id", cohortIds);
    for (const c of cohorts ?? []) {
      cohortMap.set(c.id, `${c.name} (${c.code})`);
    }
  }

  return items.map((item) => {
    if (item.scope_type === "track" && item.scope_id) {
      return { ...item, scopeLabel: trackMap.get(item.scope_id) ?? null };
    }
    if (item.scope_type === "cohort" && item.scope_id) {
      return { ...item, scopeLabel: cohortMap.get(item.scope_id) ?? null };
    }
    return item;
  });
}
