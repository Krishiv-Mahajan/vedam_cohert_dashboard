import { createClient } from "@/lib/supabase/server";
import type { CohortOption } from "../types/application";

/**
 * Fetches published, scheduled, or active cohorts available for admission application.
 * Respects RLS policy: "cohorts: public reads published cohorts".
 */
export async function getActiveCohorts(): Promise<{
  cohorts: CohortOption[];
  error?: string;
}> {
  try {
    const supabase = await createClient();

    const { data, error } = await supabase
      .from("cohorts")
      .select(
        "id, code, name, intake_number, status, eligible_academic_years, planned_days, planned_sessions, summary",
      )
      .in("status", ["scheduled", "active", "draft"])
      .order("intake_number", { ascending: true });

    if (error) {
      console.error("[GET_ACTIVE_COHORTS_ERROR]", error.message);
      return { cohorts: [], error: "Failed to load available cohorts." };
    }

    const cohorts: CohortOption[] = (data || []).map((c) => ({
      id: c.id,
      code: c.code,
      name: c.name,
      intake_number: c.intake_number,
      status: c.status,
      eligible_academic_years: c.eligible_academic_years,
      planned_days: c.planned_days,
      planned_sessions: c.planned_sessions,
      summary: c.summary,
    }));

    return { cohorts };
  } catch (err) {
    console.error("[GET_ACTIVE_COHORTS_UNEXPECTED]", err);
    return { cohorts: [], error: "An unexpected error occurred." };
  }
}
