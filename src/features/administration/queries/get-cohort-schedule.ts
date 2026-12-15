import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import { canAccessCohortAdmin } from "../utils/admin-authorization";
import type { CohortDayItem } from "../types/cohorts";

/**
 * Retrieves the complete 180-day schedule mapping for a cohort (S02 calendar desk).
 *
 * If an approved calendar version exists, computes the projected calendar date
 * for each relative programme day, taking into account any approved calendar pauses.
 */
export async function getCohortSchedule(
  cohortId: string,
): Promise<CohortDayItem[]> {
  try {
    const supabase = await createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return [];
    }

    const authResult = await getUserAuthorization(supabase, user.id);
    if (!canAccessCohortAdmin(authResult, cohortId)) {
      return [];
    }

    // 1. Fetch cohort days with phase metadata
    const { data: daysData, error: daysError } = await supabase
      .from("cohort_days")
      .select(
        `
        id,
        cohort_id,
        day_number,
        phase_id,
        title,
        planned_minutes,
        notes,
        phase:cohort_phases (name, sequence)
      `,
      )
      .eq("cohort_id", cohortId)
      .order("day_number", { ascending: true });

    if (daysError || !daysData) {
      console.error("[GET_COHORT_SCHEDULE_ERROR]", daysError?.message);
      return [];
    }

    // 2. Fetch approved calendar if exists to project calendar dates
    const { data: approvedCalendar } = await supabase
      .from("cohort_calendar_versions")
      .select("id, start_date, timezone")
      .eq("cohort_id", cohortId)
      .eq("status", "approved")
      .maybeSingle();

    // Map of paused date strings (YYYY-MM-DD) if any
    const pausedDatesSet = new Set<string>();

    if (approvedCalendar) {
      const { data: pauses } = await supabase
        .from("cohort_calendar_pauses")
        .select("paused_dates")
        .eq("calendar_version_id", approvedCalendar.id);

      if (pauses) {
        for (const p of pauses) {
          const raw = String(p.paused_dates ?? "");
          const match = raw.match(/\[([0-9-]+),\s*([0-9-]+)[\])]/);
          if (match) {
            const start = new Date(match[1]);
            const end = new Date(match[2]);
            const cur = new Date(start);
            while (cur <= end) {
              pausedDatesSet.add(cur.toISOString().split("T")[0]);
              cur.setDate(cur.getDate() + 1);
            }
          }
        }
      }
    }

    // Compute dates if approved calendar exists
    const currentDate: Date | null = approvedCalendar
      ? new Date(approvedCalendar.start_date)
      : null;

    const items: CohortDayItem[] = daysData.map((d) => {
      const phaseObj = Array.isArray(d.phase) ? d.phase[0] : d.phase;

      let calendarDate: string | null = null;
      let isBreak = false;

      if (currentDate) {
        // Skip any paused days
        while (pausedDatesSet.has(currentDate.toISOString().split("T")[0])) {
          currentDate.setDate(currentDate.getDate() + 1);
        }

        calendarDate = currentDate.toISOString().split("T")[0];
        isBreak = d.planned_minutes === 0;

        // Advance to next day for next programme day
        currentDate.setDate(currentDate.getDate() + 1);
      }

      return {
        id: d.id,
        cohortId: d.cohort_id,
        dayNumber: d.day_number,
        phaseId: d.phase_id,
        phaseName: phaseObj?.name ?? null,
        title: d.title,
        plannedMinutes: d.planned_minutes,
        notes: d.notes,
        calendarDate,
        isBreak,
      };
    });

    return items;
  } catch (err) {
    console.error("[GET_COHORT_SCHEDULE_UNEXPECTED]", err);
    return [];
  }
}
