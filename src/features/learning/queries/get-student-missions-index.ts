import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import type { PrimaryTrackInfo } from "../types/roadmap";
import type {
  StudentMissionListItem,
  StudentMissionsIndexData,
} from "../types/missions";
import {
  calculateCurrentCohortDay,
  parseDateRange,
  getCalendarDateInTimezone,
  resolveActiveCohortMembership,
} from "../utils/learning-domain";

export type StudentMissionsError =
  "no_active_membership" | "cohort_not_found" | "query_error";

export interface GetStudentMissionsOptions {
  nowMs?: number;
  includeDrafts?: boolean;
}

export async function getStudentMissionsIndex(
  supabase: SupabaseClient<Database>,
  userId: string,
  options?: GetStudentMissionsOptions | number,
): Promise<{
  data: StudentMissionsIndexData | null;
  error: StudentMissionsError | null;
}> {
  const nowMs =
    typeof options === "number" ? options : (options?.nowMs ?? Date.now());
  const includeDrafts =
    typeof options === "object" ? (options?.includeDrafts ?? false) : false;

  try {
    // 1. Resolve user's active membership & cohort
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

    // 3. Resolve active approved calendar version & pauses for cohort day calculation
    const { data: calendar } = await supabase
      .from("cohort_calendar_versions")
      .select("id, version_number, status, start_date, timezone")
      .eq("cohort_id", cohortId)
      .eq("status", "approved")
      .order("version_number", { ascending: false })
      .limit(1)
      .maybeSingle();

    const pauses = [];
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

    const dayState = calculateCurrentCohortDay({
      startDate: calendar?.start_date ?? null,
      timezone: calendar?.timezone ?? "UTC",
      nowMs,
      pauses,
      plannedDays: cohort.planned_days ?? 180,
    });

    const currentDay = dayState.dayNumber;

    // 4. Fetch all missions in cohort joined with published version, submissions, deadline extensions, and tracks
    const { data: rawMissions, error: missionsErr } = await supabase
      .from("missions")
      .select(
        `
        id,
        code,
        day_number,
        track_id,
        session_id,
        kind,
        created_at,
        tracks (
          id,
          name,
          code
        ),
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
          accepted_at,
          current_version_number
        ),
        deadline_extensions (
          id,
          membership_id,
          extended_due_at,
          visible_reason,
          revoked_at
        ),
        mission_prerequisites!mission_prerequisites_mission_id_fkey (
          prerequisite_mission_id
        )
      `,
      )
      .eq("cohort_id", cohortId)
      .order("day_number", { ascending: true });

    if (missionsErr) {
      console.error("[getStudentMissionsIndex Error]", missionsErr);
      return { data: null, error: "query_error" };
    }

    // 5. Build lookup map of all missions by ID for prerequisite resolution
    const missionLookup = new Map<
      string,
      {
        id: string;
        code: string;
        title: string;
        dayNumber: number;
        isAccepted: boolean;
      }
    >();

    for (const m of rawMissions ?? []) {
      const pubVersion = (m.mission_versions ?? [])
        .filter((v) => v.status === "published")
        .sort((a, b) => b.version_number - a.version_number)[0];
      const draftVersion = includeDrafts
        ? (m.mission_versions ?? []).sort(
            (a, b) => b.version_number - a.version_number,
          )[0]
        : null;
      const activeVersion = pubVersion || draftVersion;
      const sub = (m.learning_submissions ?? []).find(
        (s) => s.membership_id === membershipId,
      );

      if (activeVersion) {
        missionLookup.set(m.id, {
          id: m.id,
          code: m.code,
          title: activeVersion.title,
          dayNumber: m.day_number,
          isAccepted: sub?.status === "accepted",
        });
      }
    }

    // 6. Filter missions according to Single Track Invariant:
    //    Show common missions (Days 1–28, or track_id is null) + missions belonging to student's primary track only.
    const allMissions: StudentMissionListItem[] = [];

    for (const m of rawMissions ?? []) {
      // Single-track rule: skip missions belonging to other tracks
      if (
        m.track_id &&
        (!primaryTrack || m.track_id !== primaryTrack.trackId)
      ) {
        continue;
      }

      const publishedVersion = (m.mission_versions ?? [])
        .filter((v) => v.status === "published")
        .sort((a, b) => b.version_number - a.version_number)[0];

      const resolvedVersion =
        publishedVersion ||
        (includeDrafts
          ? (m.mission_versions ?? []).sort(
              (a, b) => b.version_number - a.version_number,
            )[0]
          : null);

      if (!resolvedVersion) continue;

      const sub = (m.learning_submissions ?? []).find(
        (s) => s.membership_id === membershipId,
      );

      const ext = (m.deadline_extensions ?? []).find(
        (e) => e.membership_id === membershipId && !e.revoked_at,
      );

      const prereqs = (m.mission_prerequisites ?? [])
        .map((p) => missionLookup.get(p.prerequisite_mission_id))
        .filter((item): item is NonNullable<typeof item> => Boolean(item));

      const track = Array.isArray(m.tracks) ? m.tracks[0] : m.tracks;

      allMissions.push({
        id: m.id,
        code: m.code,
        dayNumber: m.day_number,
        title: resolvedVersion.title,
        objective: resolvedVersion.objective,
        difficulty: resolvedVersion.difficulty,
        estimatedMinutes: resolvedVersion.estimated_minutes,
        starterUrl: resolvedVersion.starter_url,
        kind: m.kind,
        trackId: m.track_id,
        trackName: track?.name ?? null,

        submissionStatus: sub?.status ?? "not_started",
        submissionAcceptedAt: sub?.accepted_at ?? null,
        submissionVersionNumber: sub?.current_version_number ?? null,
        hasExtendedDeadline: Boolean(ext?.extended_due_at),
        extendedDueAt: ext?.extended_due_at ?? null,
        visibleReason: ext?.visible_reason ?? null,
        createdAt: m.created_at ?? "",
        prerequisites: prereqs,
      });
    }

    // Sort recent missions on top (newest creation / highest day first)
    allMissions.sort((a, b) => {
      if (a.createdAt && b.createdAt) {
        const timeDiff =
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        if (timeDiff !== 0) return timeDiff;
      }
      return b.dayNumber - a.dayNumber;
    });

    // 7. Group missions into scannable views
    // Completed: Accepted missions
    const completedMissions = allMissions.filter(
      (m) => m.submissionStatus === "accepted",
    );

    // Action Required: Today's mission, changes_requested, past-due unaccepted, or draft saved
    const actionRequiredMissions = allMissions.filter((m) => {
      if (m.submissionStatus === "accepted") return false;
      if (m.submissionStatus === "changes_requested") return true;
      if (m.submissionStatus === "draft") return true;
      if (m.dayNumber === currentDay) return true;
      // Overdue / past-due: Day is before currentDay and submission is not accepted or under review
      if (m.dayNumber < currentDay && m.submissionStatus !== "submitted") {
        return true;
      }
      return false;
    });

    // Upcoming: Missions scheduled for future days (> currentDay) that aren't already completed/drafted/reviewed
    const actionIds = new Set(actionRequiredMissions.map((m) => m.id));
    const completedIds = new Set(completedMissions.map((m) => m.id));

    const upcomingMissions = allMissions.filter(
      (m) => !actionIds.has(m.id) && !completedIds.has(m.id),
    );

    return {
      data: {
        cohortId,
        cohortName: cohort.name,
        cohortCode: cohort.code,
        membershipId,
        primaryTrack,
        currentDayNumber: currentDay,
        totalMissionsCount: allMissions.length,
        completedMissionsCount: completedMissions.length,
        actionRequiredMissions,
        upcomingMissions,
        completedMissions,
        allMissions,
      },
      error: null,
    };
  } catch (err) {
    console.error("[getStudentMissionsIndex Unexpected Error]", err);
    return { data: null, error: "query_error" };
  }
}
