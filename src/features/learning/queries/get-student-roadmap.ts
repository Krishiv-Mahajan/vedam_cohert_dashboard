import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import {
  TOTAL_PLANNED_CURRICULUM_DAYS,
  WORKLOAD_DEFAULT_MINUTES_PER_WEEK,
  type CalendarPauseInfo,
  type CurriculumDayItem,
  type DailyFocusMission,
  type LearningSessionItem,
  type PrimaryTrackInfo,
  type RoadmapPhaseWithDetails,
  type StudentRoadmapData,
} from "../types/roadmap";
import {
  CANONICAL_CURRICULUM_PHASES,
  calculateCurriculumProgress,
  calculateCurrentCohortDay,
  derivePhaseProgress,
  getCalendarDateInTimezone,
  parseDateRange,
  resolveActiveCohortMembership,
} from "../utils/learning-domain";

export type StudentRoadmapError =
  "no_active_membership" | "cohort_not_found" | "query_error";

export async function getStudentRoadmap(
  supabase: SupabaseClient<Database>,
  userId: string,
  nowMs: number = Date.now(),
): Promise<{
  data: StudentRoadmapData | null;
  error: StudentRoadmapError | null;
}> {
  try {
    // 1. Resolve user's active membership and cohort deterministically
    const { data: rawMemberships, error: memErr } = await supabase
      .from("cohort_memberships")
      .select(
        `
        id,
        cohort_id,
        status,
        academic_year,
        joined_at,
        cohorts (
          id,
          code,
          name,
          planned_days,
          planned_sessions,
          status
        )
      `,
      )
      .eq("user_id", userId)
      .in("status", ["active", "paused"]);

    if (memErr || !rawMemberships || rawMemberships.length === 0) {
      return { data: null, error: "no_active_membership" };
    }

    const membership = resolveActiveCohortMembership(rawMemberships);
    if (!membership) {
      return { data: null, error: "no_active_membership" };
    }

    const cohort = membership.cohorts;
    if (!cohort) {
      return { data: null, error: "cohort_not_found" };
    }

    const cohortId = membership.cohort_id;
    const membershipId = membership.id;

    // 2. Resolve primary track placement
    const { data: placement } = await supabase
      .from("track_placements")
      .select(
        `
        id,
        cohort_track_id,
        status,
        cohort_tracks (
          id,
          track_id,
          tracks (
            id,
            code,
            name,
            summary
          )
        )
      `,
      )
      .eq("membership_id", membershipId)
      .eq("status", "active")
      .maybeSingle();

    let primaryTrack: PrimaryTrackInfo | null = null;
    const trackData = placement?.cohort_tracks?.tracks;
    if (trackData) {
      primaryTrack = {
        trackId: trackData.id,
        trackCode: trackData.code,
        trackName: trackData.name,
        trackSummary: trackData.summary,
        isPlaced: true,
      };
    }

    // 3. Resolve active approved calendar version & pauses
    const { data: calendar } = await supabase
      .from("cohort_calendar_versions")
      .select("id, version_number, status, start_date, timezone")
      .eq("cohort_id", cohortId)
      .eq("status", "approved")
      .order("version_number", { ascending: false })
      .limit(1)
      .maybeSingle();

    const pauses: CalendarPauseInfo[] = [];
    const cohortTz = calendar?.timezone ?? "UTC";

    if (calendar?.id) {
      const { data: pausesRaw } = await supabase
        .from("cohort_calendar_pauses")
        .select("id, paused_dates, reason")
        .eq("calendar_version_id", calendar.id);

      for (const p of pausesRaw ?? []) {
        const parsed = parseDateRange(p.paused_dates);
        if (parsed.start && parsed.end && parsed.inclusiveEnd) {
          const currentCal = getCalendarDateInTimezone(nowMs, cohortTz);
          const currentDateStr = currentCal.dateStr;

          const isActiveNow =
            currentDateStr >= parsed.start && currentDateStr < parsed.end;
          const isPast = currentDateStr >= parsed.end;
          const isFuture = currentDateStr < parsed.start;

          pauses.push({
            id: p.id,
            startDate: parsed.start,
            endDate: parsed.end,
            inclusiveEndDate: parsed.inclusiveEnd,
            resumesDate: parsed.resumesDate ?? parsed.end,
            reason: p.reason,
            isActiveNow,
            isPast,
            isFuture,
            durationDays: parsed.durationDays,
          });
        }
      }
    }

    // 4. Calculate day number and cohort timeline status
    const dayState = calculateCurrentCohortDay({
      startDate: calendar?.start_date ?? null,
      timezone: calendar?.timezone ?? "UTC",
      nowMs,
      pauses,
      plannedDays: cohort.planned_days ?? TOTAL_PLANNED_CURRICULUM_DAYS,
    });

    // 5. Resolve phases
    const { data: dbPhases } = await supabase
      .from("cohort_phases")
      .select("id, sequence, name, summary, start_day, end_day")
      .eq("cohort_id", cohortId)
      .order("sequence", { ascending: true });

    const phasesSource =
      dbPhases && dbPhases.length > 0
        ? dbPhases
        : CANONICAL_CURRICULUM_PHASES.map((p) => ({
            id: `canonical-phase-${p.sequence}`,
            sequence: p.sequence,
            name: p.name,
            summary: p.summary,
            start_day: p.startDay,
            end_day: p.endDay,
          }));

    // 6. Resolve all cohort days
    const { data: dbDays } = await supabase
      .from("cohort_days")
      .select("id, day_number, phase_id, title, planned_minutes, notes")
      .eq("cohort_id", cohortId)
      .order("day_number", { ascending: true });

    const totalDays = cohort.planned_days ?? TOTAL_PLANNED_CURRICULUM_DAYS;
    type CohortDayRow = NonNullable<typeof dbDays>[number];
    const daysMap = new Map<number, CohortDayRow>();
    for (const d of dbDays ?? []) {
      daysMap.set(d.day_number, d);
    }

    // 7. Resolve sessions
    const { data: rawSessions } = await supabase
      .from("sessions")
      .select(
        `
        id,
        code,
        sequence,
        day_number,
        track_id,
        title,
        objectives,
        audience,
        status,
        scheduled_start,
        scheduled_end,
        location_label,
        async_alternative_url,
        published_at,
        tracks (
          name
        )
      `,
      )
      .eq("cohort_id", cohortId)
      .order("sequence", { ascending: true });

    const sessions: LearningSessionItem[] = (rawSessions ?? [])
      .filter((s) => {
        if (
          s.track_id &&
          (!primaryTrack || s.track_id !== primaryTrack.trackId)
        ) {
          return false;
        }
        return true;
      })
      .map((s) => ({
        id: s.id,
        code: s.code,
        sequence: s.sequence,
        dayNumber: s.day_number,
        title: s.title,
        objectives: s.objectives,
        trackId: s.track_id,
        trackName: s.tracks?.name ?? null,
        status: s.status,
        scheduledStart: s.scheduled_start,
        scheduledEnd: s.scheduled_end,
        locationLabel: s.location_label,
        asyncAlternativeUrl: s.async_alternative_url,
        isNextUpcoming: false,
        isDelivered: s.status === "delivered",
        hasAsyncCatchup: Boolean(s.async_alternative_url),
      }));

    // 8. Resolve missions
    const { data: rawMissions } = await supabase
      .from("missions")
      .select(
        `
        id,
        code,
        day_number,
        track_id,
        session_id,
        kind,
        mission_versions (
          id,
          version_number,
          status,
          title,
          objective,
          difficulty,
          estimated_minutes,
          starter_url
        ),
        learning_submissions (
          id,
          membership_id,
          status,
          accepted_at
        )
      `,
      )
      .eq("cohort_id", cohortId)
      .order("day_number", { ascending: true });

    const missions: DailyFocusMission[] = [];
    for (const m of rawMissions ?? []) {
      if (
        m.track_id &&
        (!primaryTrack || m.track_id !== primaryTrack.trackId)
      ) {
        continue;
      }

      const publishedVersion = (m.mission_versions ?? [])
        .filter((v) => v.status === "published")
        .sort((a, b) => b.version_number - a.version_number)[0];

      if (!publishedVersion) continue;

      const sub = (m.learning_submissions ?? []).find(
        (s) => s.membership_id === membershipId,
      );

      missions.push({
        id: m.id,
        code: m.code,
        dayNumber: m.day_number,
        title: publishedVersion.title,
        objective: publishedVersion.objective,
        difficulty: publishedVersion.difficulty,
        estimatedMinutes: publishedVersion.estimated_minutes,
        starterUrl: publishedVersion.starter_url,
        kind: m.kind,
        submissionStatus: sub?.status ?? "not_started",
        submissionAcceptedAt: sub?.accepted_at ?? null,
      });
    }

    // 9. Assemble phases with days, sessions, and missions
    const phases: RoadmapPhaseWithDetails[] = phasesSource.map((phase) => {
      const prog = derivePhaseProgress(
        {
          sequence: phase.sequence,
          startDay: phase.start_day,
          endDay: phase.end_day,
        },
        dayState.dayNumber,
      );

      const phaseDays: CurriculumDayItem[] = [];
      for (let dayNum = phase.start_day; dayNum <= phase.end_day; dayNum++) {
        const existing = daysMap.get(dayNum);
        const isCurrent = dayNum === dayState.dayNumber;
        const isPast = dayNum < dayState.dayNumber;
        const isUpcoming = dayNum > dayState.dayNumber;

        phaseDays.push({
          id: existing?.id ?? `day-${dayNum}`,
          dayNumber: dayNum,
          phaseSequence: phase.sequence,
          title: existing?.title ?? `Curriculum Day ${dayNum}`,
          plannedMinutes: existing?.planned_minutes ?? 65,
          notes: existing?.notes ?? null,
          calendarDate: null,
          isCurrent,
          isPast,
          isUpcoming,
          isPaused: false,
          pauseReason: null,
        });
      }

      const phaseSessions = sessions.filter(
        (s) => s.dayNumber >= phase.start_day && s.dayNumber <= phase.end_day,
      );

      const phaseMissions = missions.filter(
        (m) => m.dayNumber >= phase.start_day && m.dayNumber <= phase.end_day,
      );

      return {
        id: phase.id,
        sequence: phase.sequence,
        name: phase.name,
        summary: phase.summary,
        startDay: phase.start_day,
        endDay: phase.end_day,
        isCurrent: prog.isCurrent,
        isCompleted: prog.isCompleted,
        isUpcoming: prog.isUpcoming,
        progressPercent: prog.progressPercent,
        daysCount: Math.max(1, phase.end_day - phase.start_day + 1),
        days: phaseDays,
        sessions: phaseSessions,
        missions: phaseMissions,
      };
    });

    const currentPhase =
      phases.find((p) => p.isCurrent) ??
      (dayState.isCompleted
        ? (phases[phases.length - 1] ?? null)
        : (phases[0] ?? null));

    const deliveredSessionsCount = sessions.filter(
      (s) => s.status === "delivered",
    ).length;

    const overallProgressPercent = calculateCurriculumProgress(
      dayState.dayNumber,
      totalDays,
    );

    return {
      data: {
        cohortId,
        cohortName: cohort.name,
        cohortCode: cohort.code,
        membershipId,
        primaryTrack,
        currentDayNumber: dayState.dayNumber,
        currentPhase,
        phases,
        calendarPauses: pauses,
        totalSessionsCount: sessions.length,
        deliveredSessionsCount,
        weeklyWorkloadReference: WORKLOAD_DEFAULT_MINUTES_PER_WEEK,
        activePause: dayState.activePause,
        isPreLaunch: dayState.isPreLaunch,
        isPaused: dayState.isPaused,
        isCompleted: dayState.isCompleted,
        overallProgressPercent,
      },
      error: null,
    };
  } catch (err) {
    console.error("Error in getStudentRoadmap:", err);
    return { data: null, error: "query_error" };
  }
}
