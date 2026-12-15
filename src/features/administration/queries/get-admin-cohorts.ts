import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import { canAccessCohortAdmin } from "../utils/admin-authorization";
import type {
  CohortItem,
  CohortCalendarVersionSummary,
} from "../types/cohorts";

/**
 * Retrieves all cohorts with calendar, track, and governance status for the administrative desk (A01).
 *
 * Enforces RLS:
 * - Scoped programme staff (`governance`, `curriculum_lead`, `platform_admin`) can read all cohorts.
 * - Public/students read published cohorts only (`status <> 'draft'`).
 */
export async function getAdminCohorts(): Promise<CohortItem[]> {
  try {
    const supabase = await createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return [];
    }

    const authResult = await getUserAuthorization(supabase, user.id);
    if (!canAccessCohortAdmin(authResult)) {
      return [];
    }

    // 1. Fetch all cohorts
    const { data: cohortsData, error: cohortsError } = await supabase
      .from("cohorts")
      .select(
        "id, code, name, intake_number, status, eligible_academic_years, planned_days, planned_sessions, summary, created_by, created_at, updated_at",
      )
      .order("intake_number", { ascending: true });

    if (cohortsError || !cohortsData) {
      console.error("[GET_ADMIN_COHORTS_ERROR]", cohortsError?.message);
      return [];
    }

    if (cohortsData.length === 0) {
      return [];
    }

    const cohortIds = cohortsData.map((c) => c.id);

    // 2. Fetch approved calendar versions for these cohorts
    const { data: calendarsData } = await supabase
      .from("cohort_calendar_versions")
      .select(
        "id, cohort_id, version_number, status, start_date, timezone, change_reason, drafted_by, approved_by, approved_at",
      )
      .in("cohort_id", cohortIds)
      .eq("status", "approved");

    const approvedCalendarsByCohort = new Map<
      string,
      CohortCalendarVersionSummary
    >();

    if (calendarsData) {
      // Fetch pause counts for these calendar versions
      const calendarIds = calendarsData.map((cal) => cal.id);
      const { data: pausesData } = await supabase
        .from("cohort_calendar_pauses")
        .select("id, calendar_version_id")
        .in("calendar_version_id", calendarIds);

      const pausesCountByCalendar = new Map<string, number>();
      if (pausesData) {
        for (const pause of pausesData) {
          pausesCountByCalendar.set(
            pause.calendar_version_id,
            (pausesCountByCalendar.get(pause.calendar_version_id) ?? 0) + 1,
          );
        }
      }

      for (const cal of calendarsData) {
        approvedCalendarsByCohort.set(cal.cohort_id, {
          id: cal.id,
          versionNumber: cal.version_number,
          status: cal.status,
          startDate: cal.start_date,
          timezone: cal.timezone,
          changeReason: cal.change_reason,
          draftedBy: cal.drafted_by,
          approvedBy: cal.approved_by,
          approvedAt: cal.approved_at,
          pausesCount: pausesCountByCalendar.get(cal.id) ?? 0,
        });
      }
    }

    // 3. Fetch cohort tracks to aggregate offerings & capacities
    const { data: tracksData } = await supabase
      .from("cohort_tracks")
      .select("id, cohort_id, capacity, status")
      .in("cohort_id", cohortIds);

    const tracksStatsByCohort = new Map<
      string,
      { count: number; totalCapacity: number }
    >();

    if (tracksData) {
      for (const tr of tracksData) {
        const current = tracksStatsByCohort.get(tr.cohort_id) ?? {
          count: 0,
          totalCapacity: 0,
        };
        current.count += 1;
        current.totalCapacity += tr.capacity ?? 0;
        tracksStatsByCohort.set(tr.cohort_id, current);
      }
    }

    // 4. Check D03 launch decision status
    const { data: d03Data } = await supabase
      .from("policy_decisions")
      .select("status")
      .eq("code", "D03")
      .maybeSingle();

    const isD03Resolved = d03Data?.status === "resolved";

    // 5. Construct items
    const items: CohortItem[] = cohortsData.map((c) => {
      const approvedCalendar = approvedCalendarsByCohort.get(c.id) ?? null;
      const trackStats = tracksStatsByCohort.get(c.id) ?? {
        count: 0,
        totalCapacity: 0,
      };

      return {
        id: c.id,
        code: c.code,
        name: c.name,
        intakeNumber: c.intake_number,
        status: c.status,
        eligibleAcademicYears: c.eligible_academic_years,
        plannedDays: c.planned_days,
        plannedSessions: c.planned_sessions,
        summary: c.summary,
        createdBy: c.created_by,
        createdAt: c.created_at,
        updatedAt: c.updated_at,
        approvedCalendar,
        currentProgrammeDay: null, // Computed when viewing active/scheduled detail
        tracksCount: trackStats.count,
        totalCapacity: trackStats.totalCapacity,
        isD03Resolved,
      };
    });

    return items;
  } catch (err) {
    console.error("[GET_ADMIN_COHORTS_UNEXPECTED]", err);
    return [];
  }
}
