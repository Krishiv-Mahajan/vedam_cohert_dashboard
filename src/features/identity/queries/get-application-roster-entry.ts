import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

export async function getApplicationRosterEntry(
  supabase: SupabaseClient<Database>,
  email: string | undefined,
) {
  if (!email) return { entry: null, error: null };

  const { data, error } = await supabase
    .from("allowed_students")
    .select("academic_year, cohort_id")
    .eq("email", email.trim().toLowerCase())
    .eq("is_active", true)
    .maybeSingle();

  return { entry: data, error };
}
