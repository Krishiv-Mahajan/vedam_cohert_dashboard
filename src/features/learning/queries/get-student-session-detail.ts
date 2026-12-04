import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import type {
  SessionResourceItem,
  SessionSpeakerPublicItem,
  StudentSessionDetailData,
} from "../types/sessions";
import { CANONICAL_CURRICULUM_PHASES } from "../utils/learning-domain";

export type SessionDetailError =
  | "no_active_membership"
  | "session_not_found"
  | "session_not_accessible"
  | "query_error";

export async function getStudentSessionDetail(
  supabase: SupabaseClient<Database>,
  userId: string,
  sessionId: string,
): Promise<{
  data: StudentSessionDetailData | null;
  error: SessionDetailError | null;
}> {
  try {
    // 1. Resolve student active membership
    const { data: memberships, error: memErr } = await supabase
      .from("cohort_memberships")
      .select("id, cohort_id, status, academic_year")
      .eq("user_id", userId)
      .in("status", ["active", "paused"]);

    if (memErr || !memberships || memberships.length === 0) {
      return { data: null, error: "no_active_membership" };
    }

    const membership = memberships[0];

    // 2. Fetch primary track placement
    const { data: placement } = await supabase
      .from("track_placements")
      .select(
        `
        cohort_track_id,
        cohort_tracks (
          track_id
        )
      `,
      )
      .eq("membership_id", membership.id)
      .eq("status", "active")
      .maybeSingle();

    const placedTrackId = placement?.cohort_tracks?.track_id ?? null;

    // 3. Fetch session details joined with tracks and phases
    const { data: session, error: sessionErr } = await supabase
      .from("sessions")
      .select(
        `
        id,
        cohort_id,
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
      .eq("id", sessionId)
      .eq("cohort_id", membership.cohort_id)
      .single();

    if (sessionErr || !session) {
      return { data: null, error: "session_not_found" };
    }

    // 4. Single-track check: If session belongs to another track, block access
    if (session.track_id && session.track_id !== placedTrackId) {
      return { data: null, error: "session_not_accessible" };
    }

    // 5. Calculate session duration in minutes
    let durationMinutes = 90;
    if (session.scheduled_start && session.scheduled_end) {
      const start = new Date(session.scheduled_start).getTime();
      const end = new Date(session.scheduled_end).getTime();
      if (end > start) {
        durationMinutes = Math.round((end - start) / (1000 * 60));
      }
    }

    // 6. Map public speaker profiles (strictly excluding private logistics, phone, fee, etc.)
    const rawSpeakers = (session.session_speakers ?? []) as unknown as {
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

    // 7. Map session resources with consent verification
    const rawResources = (session.session_resources ?? []) as unknown as {
      id: string;
      title: string;
      url: string | null;
      storage_path: string | null;
      is_recording: boolean;
      recording_consent_confirmed_by: string | null;
      published_at: string | null;
    }[];

    const resources: SessionResourceItem[] = rawResources.map((res) => ({
      id: res.id,
      title: res.title,
      url: res.url,
      storagePath: res.storage_path,
      isRecording: res.is_recording,
      hasRecordingConsent: Boolean(res.recording_consent_confirmed_by),
      publishedAt: res.published_at,
    }));

    // Has recording consent verified strictly (F22 rule: recordings require explicit confirmed consent)
    const recordingConsentResource = resources.find(
      (r) => r.isRecording && r.hasRecordingConsent,
    );
    const hasRecordingConsent = Boolean(recordingConsentResource);
    const recordingUrl =
      recordingConsentResource?.url ??
      (hasRecordingConsent ? session.async_alternative_url : null);

    // 8. Find connected follow-up mission if any
    const { data: missionRow } = await supabase
      .from("missions")
      .select(
        `
        id,
        code,
        day_number,
        mission_versions (
          title,
          status
        ),
        learning_submissions (
          status,
          membership_id
        )
      `,
      )
      .eq("session_id", session.id)
      .maybeSingle();

    let connectedMission = null;
    if (missionRow) {
      const pubVersion = (missionRow.mission_versions ?? []).find(
        (v) => v.status === "published",
      );
      const sub = (missionRow.learning_submissions ?? []).find(
        (s) => s.membership_id === membership.id,
      );
      if (pubVersion) {
        connectedMission = {
          id: missionRow.id,
          code: missionRow.code,
          title: pubVersion.title,
          dayNumber: missionRow.day_number,
          submissionStatus: sub?.status ?? "not_started",
        };
      }
    }

    // 9. Fetch learner's attendance status if recorded
    const { data: attendance } = await supabase
      .from("session_attendance")
      .select("status")
      .eq("session_id", session.id)
      .eq("membership_id", membership.id)
      .maybeSingle();

    // 10. Match phase details
    const matchedPhase = CANONICAL_CURRICULUM_PHASES.find(
      (p) => session.day_number >= p.startDay && session.day_number <= p.endDay,
    );

    const track = Array.isArray(session.tracks)
      ? session.tracks[0]
      : session.tracks;

    const isCancelled = session.status === "cancelled";

    return {
      data: {
        session: {
          id: session.id,
          cohortId: session.cohort_id,
          code: session.code,
          sequence: session.sequence,
          dayNumber: session.day_number,
          title: session.title,
          objectives: session.objectives,
          status: session.status,
          scheduledStart: session.scheduled_start,
          scheduledEnd: session.scheduled_end,
          durationMinutes,
          locationLabel: session.location_label,
          asyncAlternativeUrl: recordingUrl,
          hasRecordingConsent,
          trackId: session.track_id,
          trackName: track?.name ?? null,
          trackCode: track?.code ?? null,
          phaseSequence: matchedPhase?.sequence ?? 1,
          phaseName: matchedPhase?.name ?? "Curriculum Phase",
          backupPracticalAvailable:
            isCancelled || speakers.some((sp) => sp.isBackup),
        },
        speakers,
        resources,
        connectedMission,
        membership: {
          id: membership.id,
          cohortId: membership.cohort_id,
          status: membership.status,
        },
        attendanceStatus: attendance?.status ?? null,
      },
      error: null,
    };
  } catch (err) {
    console.error("[getStudentSessionDetail Error]", err);
    return { data: null, error: "query_error" };
  }
}
