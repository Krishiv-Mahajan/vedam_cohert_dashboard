import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import type {
  CalendarPauseInfo,
  CurriculumPhase,
  PrimaryTrackInfo,
} from "../types/roadmap";
import type {
  SessionSpeakerPublicItem,
  StudentSessionScheduleItem,
  StudentSessionsIndexData,
} from "../types/sessions";
import {
  CANONICAL_CURRICULUM_PHASES,
  calculateCurrentCohortDay,
  derivePhaseProgress,
  getCalendarDateInTimezone,
  parseDateRange,
  resolveActiveCohortMembership,
} from "../utils/learning-domain";

export type StudentSessionsError =
  "no_active_membership" | "cohort_not_found" | "query_error";

export async function getStudentSessionsIndex(
  supabase: SupabaseClient<Database>,
  userId: string,
  nowMs: number = Date.now(),
): Promise<{
  data: StudentSessionsIndexData | null;
  error: StudentSessionsError | null;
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

          pauses.push({
            id: p.id,
            startDate: parsed.start,
            endDate: parsed.end,
            inclusiveEndDate: parsed.inclusiveEnd,
            resumesDate: parsed.resumesDate ?? parsed.end,
            reason: p.reason,
            isActiveNow:
              currentDateStr >= parsed.start && currentDateStr < parsed.end,
            isPast: currentDateStr >= parsed.end,
            isFuture: currentDateStr < parsed.start,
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
      plannedDays: cohort.planned_days ?? 180,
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

    const phases: CurriculumPhase[] = phasesSource.map((phase) => {
      const prog = derivePhaseProgress(
        {
          sequence: phase.sequence,
          startDay: phase.start_day,
          endDay: phase.end_day,
        },
        dayState.dayNumber,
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
      };
    });

    const currentPhase =
      phases.find((p) => p.isCurrent) ??
      (dayState.isCompleted
        ? (phases[phases.length - 1] ?? null)
        : (phases[0] ?? null));

    // 6. Resolve all sessions with speakers and resources (strictly public fields only)
    const { data: rawSessions, error: sessionsErr } = await supabase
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
          id,
          name,
          code
        ),
        session_speakers (
          id,
          display_name,
          kind,
          status,
          public_bio,
          is_backup
        ),
        session_resources (
          id,
          title,
          url,
          storage_path,
          is_recording,
          recording_consent_confirmed_by,
          published_at
        )
      `,
      )
      .eq("cohort_id", cohortId)
      .order("sequence", { ascending: true });

    if (sessionsErr) {
      console.error("[getStudentSessionsIndex Error]", sessionsErr);
      return { data: null, error: "query_error" };
    }

    // 7. Filter and map sessions
    const sessions: StudentSessionScheduleItem[] = [];

    for (const s of rawSessions ?? []) {
      // Single-track rule: skip sessions from other tracks
      if (
        s.track_id &&
        (!primaryTrack || s.track_id !== primaryTrack.trackId)
      ) {
        continue;
      }

      // Calculate duration in minutes (default 90 mins if unspecified)
      let durationMinutes = 90;
      if (s.scheduled_start && s.scheduled_end) {
        const start = new Date(s.scheduled_start).getTime();
        const end = new Date(s.scheduled_end).getTime();
        if (end > start) {
          durationMinutes = Math.round((end - start) / (1000 * 60));
        }
      }

      // Filter speakers to non-cancelled public speakers (or backup notice if primary cancelled)
      const rawSpeakers = (s.session_speakers ?? []) as unknown as {
        id: string;
        display_name: string;
        kind: Database["public"]["Enums"]["speaker_kind"];
        status: Database["public"]["Enums"]["speaker_status"];
        public_bio: string | null;
        is_backup: boolean;
      }[];
      const speakers: SessionSpeakerPublicItem[] = rawSpeakers.map((sp) => ({
        id: sp.id,
        displayName: sp.display_name,
        kind: sp.kind,
        status: sp.status,
        publicBio: sp.public_bio,
        isBackup: sp.is_backup,
      }));

      const hasConfirmedSpeaker = speakers.some(
        (sp) => sp.status === "confirmed",
      );
      const isCancelled = s.status === "cancelled";

      // Match phase sequence
      const matchedPhase = phases.find(
        (p) => s.day_number >= p.startDay && s.day_number <= p.endDay,
      );
      const phaseSequence = matchedPhase?.sequence ?? 1;

      // Check recording consent
      const recordingResource = (s.session_resources ?? []).find(
        (r) => r.is_recording && r.recording_consent_confirmed_by,
      );
      const hasAsyncCatchup =
        Boolean(s.async_alternative_url) || Boolean(recordingResource);

      const track = Array.isArray(s.tracks) ? s.tracks[0] : s.tracks;

      sessions.push({
        id: s.id,
        code: s.code,
        sequence: s.sequence,
        dayNumber: s.day_number,
        title: s.title,
        objectives: s.objectives,
        trackId: s.track_id,
        trackName: track?.name ?? null,
        status: s.status,
        scheduledStart: s.scheduled_start,
        scheduledEnd: s.scheduled_end,
        locationLabel: s.location_label,
        asyncAlternativeUrl: s.async_alternative_url,
        isNextUpcoming: false,
        isDelivered: s.status === "delivered",
        hasAsyncCatchup,
        durationMinutes,
        speakers,
        hasConfirmedSpeaker,
        isCancelled,
        backupPracticalAvailable:
          isCancelled || speakers.some((sp) => sp.isBackup),
        phaseSequence,
      });
    }

    // Determine upcoming candidate
    const nowIso = new Date(nowMs).toISOString();
    const upcomingCandidate = sessions.find((s) => {
      if (s.status === "delivered" || s.status === "cancelled") return false;
      if (s.scheduledStart && s.scheduledStart >= nowIso) return true;
      if (s.dayNumber >= dayState.dayNumber && s.status === "scheduled")
        return true;
      return false;
    });

    if (upcomingCandidate) {
      upcomingCandidate.isNextUpcoming = true;
    }

    const deliveredSessionsCount = sessions.filter(
      (s) => s.status === "delivered",
    ).length;

    const upcomingSessions = sessions.filter(
      (s) => s.status !== "delivered" && s.status !== "cancelled",
    );

    const completedSessions = sessions.filter((s) => s.status === "delivered");

    return {
      data: {
        cohortId,
        cohortName: cohort.name,
        cohortCode: cohort.code,
        membershipId,
        primaryTrack,
        currentDayNumber: dayState.dayNumber,
        totalSessionsCount: sessions.length,
        deliveredSessionsCount,
        activePause: dayState.activePause,
        isPreLaunch: dayState.isPreLaunch,
        isPaused: dayState.isPaused,
        currentPhase,
        phases,
        sessions,
        upcomingSessions,
        completedSessions,
      },
      error: null,
    };
  } catch (err) {
    console.error("[getStudentSessionsIndex Unexpected Error]", err);
    return { data: null, error: "query_error" };
  }
}
