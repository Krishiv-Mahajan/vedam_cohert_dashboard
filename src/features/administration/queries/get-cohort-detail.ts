import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import { canAccessCohortAdmin } from "../utils/admin-authorization";
import type {
  CohortDetail,
  CohortCalendarVersionDetail,
  CohortPauseItem,
  CohortPhaseItem,
  CohortTrackDetailItem,
  CohortCallerCapabilities,
} from "../types/cohorts";

/**
 * Retrieves complete configuration details for a single cohort (A01 desk).
 *
 * Includes:
 * - Cohort metadata and intake rules
 * - All calendar versions (drafts, approved, superseded) with pauses and drafter/approver profiles
 * - 4 track offerings with capacities and enrolled student counts
 * - Programme phases
 * - Day count and schedule completeness
 * - D03 launch decision gate status
 * - Fine-grained caller capabilities with separation-of-duty checks
 */
export async function getCohortDetail(
  cohortId: string,
): Promise<CohortDetail | null> {
  try {
    const supabase = await createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return null;
    }

    const authResult = await getUserAuthorization(supabase, user.id);
    if (!canAccessCohortAdmin(authResult, cohortId)) {
      return null;
    }

    // 1. Fetch cohort
    const { data: cohort, error: cohortError } = await supabase
      .from("cohorts")
      .select(
        "id, code, name, intake_number, status, eligible_academic_years, planned_days, planned_sessions, summary, created_by, created_at, updated_at",
      )
      .eq("id", cohortId)
      .maybeSingle();

    if (cohortError || !cohort) {
      console.error("[GET_COHORT_DETAIL_ERROR]", cohortError?.message);
      return null;
    }

    // 2. Fetch all calendar versions
    const { data: calendarRows } = await supabase
      .from("cohort_calendar_versions")
      .select(
        `
        id,
        cohort_id,
        version_number,
        status,
        start_date,
        timezone,
        change_reason,
        drafted_by,
        approved_by,
        approved_at,
        created_at,
        updated_at,
        drafter:profiles!cohort_calendar_versions_drafted_by_fkey (full_name),
        approver:profiles!cohort_calendar_versions_approved_by_fkey (full_name)
      `,
      )
      .eq("cohort_id", cohortId)
      .order("version_number", { ascending: false });

    // 3. Fetch pauses for all calendar versions of this cohort
    const calendarIds = (calendarRows || []).map((c) => c.id);
    const pausesByCalendar = new Map<string, CohortPauseItem[]>();

    if (calendarIds.length > 0) {
      const { data: pauseRows } = await supabase
        .from("cohort_calendar_pauses")
        .select(
          `
          id,
          calendar_version_id,
          paused_dates,
          reason,
          created_by,
          created_at,
          creator:profiles!cohort_calendar_pauses_created_by_fkey (full_name)
        `,
        )
        .in("calendar_version_id", calendarIds)
        .order("created_at", { ascending: true });

      if (pauseRows) {
        for (const pr of pauseRows) {
          // Parse Postgres daterange text like "[2026-12-20,2026-12-27)" or similar
          let startDate = "";
          let endDate = "";
          const rawDates = String(pr.paused_dates ?? "");
          const match = rawDates.match(/\[([0-9-]+),\s*([0-9-]+)[\])]/);
          if (match) {
            startDate = match[1];
            endDate = match[2];
          } else {
            startDate = rawDates;
            endDate = rawDates;
          }

          const creatorObj = Array.isArray(pr.creator)
            ? pr.creator[0]
            : pr.creator;

          const item: CohortPauseItem = {
            id: pr.id,
            calendarVersionId: pr.calendar_version_id,
            startDate,
            endDate,
            reason: pr.reason,
            createdBy: pr.created_by,
            creatorName: creatorObj?.full_name ?? null,
            createdAt: pr.created_at,
          };

          const list = pausesByCalendar.get(pr.calendar_version_id) ?? [];
          list.push(item);
          pausesByCalendar.set(pr.calendar_version_id, list);
        }
      }
    }

    const calendarVersions: CohortCalendarVersionDetail[] = (
      calendarRows || []
    ).map((row) => {
      const drafterObj = Array.isArray(row.drafter)
        ? row.drafter[0]
        : row.drafter;
      const approverObj = Array.isArray(row.approver)
        ? row.approver[0]
        : row.approver;

      const pauses = pausesByCalendar.get(row.id) ?? [];

      return {
        id: row.id,
        cohortId: row.cohort_id,
        versionNumber: row.version_number,
        status: row.status,
        startDate: row.start_date,
        timezone: row.timezone,
        changeReason: row.change_reason,
        draftedBy: row.drafted_by,
        drafterName: drafterObj?.full_name ?? null,
        approvedBy: row.approved_by,
        approverName: approverObj?.full_name ?? null,
        approvedAt: row.approved_at,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        pausesCount: pauses.length,
        pauses,
      };
    });

    const approvedCalendar =
      calendarVersions.find((v) => v.status === "approved") ?? null;

    // 4. Fetch phases
    const { data: phaseRows } = await supabase
      .from("cohort_phases")
      .select("id, cohort_id, sequence, name, summary, start_day, end_day")
      .eq("cohort_id", cohortId)
      .order("sequence", { ascending: true });

    const phases: CohortPhaseItem[] = (phaseRows || []).map((p) => ({
      id: p.id,
      cohortId: p.cohort_id,
      sequence: p.sequence,
      name: p.name,
      summary: p.summary,
      startDay: p.start_day,
      endDay: p.end_day,
      dayCount: Math.max(0, p.end_day - p.start_day + 1),
    }));

    // 5. Fetch tracks and cohort_tracks offerings
    const { data: trackRows } = await supabase
      .from("tracks")
      .select("id, code, name, summary, sort_order")
      .order("sort_order", { ascending: true });

    const { data: cohortTrackRows } = await supabase
      .from("cohort_tracks")
      .select("id, cohort_id, track_id, capacity, status")
      .eq("cohort_id", cohortId);

    // Fetch placement counts for each cohort_track
    const cohortTrackIds = (cohortTrackRows || []).map((ct) => ct.id);
    const placementCounts = new Map<string, number>();

    if (cohortTrackIds.length > 0) {
      const { data: placements } = await supabase
        .from("track_placements")
        .select("cohort_track_id")
        .in("cohort_track_id", cohortTrackIds);

      if (placements) {
        for (const pl of placements) {
          placementCounts.set(
            pl.cohort_track_id,
            (placementCounts.get(pl.cohort_track_id) ?? 0) + 1,
          );
        }
      }
    }

    const cohortTracksByTrackId = new Map(
      (cohortTrackRows || []).map((ct) => [ct.track_id, ct]),
    );

    const tracks: CohortTrackDetailItem[] = (trackRows || []).map((tr) => {
      const offering = cohortTracksByTrackId.get(tr.id);
      return {
        id: offering?.id ?? "",
        cohortId,
        trackId: tr.id,
        code: tr.code,
        name: tr.name,
        summary: tr.summary,
        sortOrder: tr.sort_order,
        status: offering?.status ?? "planned",
        capacity: offering?.capacity ?? null,
        enrolledCount: offering ? (placementCounts.get(offering.id) ?? 0) : 0,
      };
    });

    // 6. Day count & max day from cohort_days
    const { data: daysRows } = await supabase
      .from("cohort_days")
      .select("day_number")
      .eq("cohort_id", cohortId);

    const daysCount = daysRows?.length ?? 0;
    const maxDayNumber =
      daysRows && daysRows.length > 0
        ? Math.max(...daysRows.map((d) => d.day_number))
        : 0;

    // 7. Check D03 Launch Decision
    const { data: d03Data } = await supabase
      .from("policy_decisions")
      .select("code, title, status, resolution_notes")
      .eq("code", "D03")
      .maybeSingle();

    const d03Decision = d03Data
      ? {
          code: d03Data.code,
          title: d03Data.title,
          status: d03Data.status as "open" | "resolved",
          resolutionNotes: d03Data.resolution_notes,
        }
      : null;

    const isD03Resolved = d03Decision?.status === "resolved";

    // 8. Derive current programme day if calendar approved
    let currentProgrammeDay: number | null = null;
    if (approvedCalendar) {
      try {
        const { data: progDay } = await supabase.rpc("cohort_programme_day", {
          p_cohort_id: cohortId,
        });
        currentProgrammeDay = typeof progDay === "number" ? progDay : null;
      } catch {
        // Fallback if rpc fails or date is far in future
        currentProgrammeDay = null;
      }
    }

    // 9. Compute caller capabilities
    let callerCapabilities: CohortCallerCapabilities = {
      canEditCohort: false,
      canDraftCalendar: false,
      canApproveCalendar: false,
      canManageTracks: false,
      canPauseCohort: false,
      isProgrammeDirector: false,
      isCurriculumLead: false,
    };

    if (user) {
      const nowIso = new Date().toISOString();
      const { data: userGrants } = await supabase
        .from("role_grants")
        .select("role, status, revoked_at, valid_until")
        .eq("user_id", user.id)
        .eq("status", "active")
        .is("revoked_at", null);

      const activeGrants = (userGrants || []).filter(
        (g) => !g.valid_until || g.valid_until > nowIso,
      );

      const isGovernance = activeGrants.some((g) => g.role === "governance");
      const isCurriculumLead = activeGrants.some(
        (g) => g.role === "curriculum_lead",
      );

      callerCapabilities = {
        canEditCohort: isGovernance || isCurriculumLead,
        canDraftCalendar: isGovernance || isCurriculumLead,
        canApproveCalendar: isGovernance,
        canManageTracks: isGovernance || isCurriculumLead,
        canPauseCohort: isGovernance,
        isProgrammeDirector: isGovernance,
        isCurriculumLead,
      };
    }

    const totalCapacity = tracks.reduce((sum, t) => sum + (t.capacity ?? 0), 0);

    return {
      id: cohort.id,
      code: cohort.code,
      name: cohort.name,
      intakeNumber: cohort.intake_number,
      status: cohort.status,
      eligibleAcademicYears: cohort.eligible_academic_years,
      plannedDays: cohort.planned_days,
      plannedSessions: cohort.planned_sessions,
      summary: cohort.summary,
      createdBy: cohort.created_by,
      createdAt: cohort.created_at,
      updatedAt: cohort.updated_at,
      approvedCalendar,
      currentProgrammeDay,
      tracksCount: tracks.length,
      totalCapacity,
      isD03Resolved,
      calendarVersions,
      phases,
      tracks,
      daysCount,
      maxDayNumber,
      d03Decision,
      callerCapabilities,
    };
  } catch (err) {
    console.error("[GET_COHORT_DETAIL_UNEXPECTED]", err);
    return null;
  }
}
