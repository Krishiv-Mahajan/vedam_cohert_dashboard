import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import { canAccessSessionsOps } from "@/features/administration/utils/admin-authorization";
import type {
  SessionOpsDashboardData,
  SessionOpsItem,
  SessionSpeakerOpsItem,
  SessionSpeakerPrivateDetails,
  SessionResourceOpsItem,
} from "../types/session-ops";

/**
 * Server query for W12 Sessions & Speaker Logistics Operations.
 *
 * Security & RLS Invariants:
 * 1. STRICT RBAC (IA02): Only OPS (event_operations), GOV (governance), SYS (platform_admin), or curriculum_lead.
 * 2. Uses session-authenticated client (never service role / admin.ts).
 * 3. session_logistics table query is constrained by RLS (only governance & event_operations).
 */
export async function getSessionsOpsData(): Promise<{
  data: SessionOpsDashboardData | null;
  error: string | null;
  isAuthorized: boolean;
}> {
  try {
    const supabase = await createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return {
        data: null,
        error: "Authentication required",
        isAuthorized: false,
      };
    }

    // 1. RBAC authorization check
    const auth = await getUserAuthorization(supabase, user.id);
    if (!auth.isAuthorized || !canAccessSessionsOps(auth)) {
      return {
        data: null,
        error:
          "Unauthorized: Access to Session Operations requires Event Operations (OPS) or Governance role.",
        isAuthorized: false,
      };
    }

    // 2. Fetch active cohort
    const { data: cohort, error: cohortError } = await supabase
      .from("cohorts")
      .select("id, name, code, status")
      .in("status", ["draft", "scheduled", "active"])
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (cohortError || !cohort) {
      return {
        data: null,
        error: cohortError?.message || "No active cohort found.",
        isAuthorized: true,
      };
    }

    // 3. Fetch all sessions for cohort with speakers, logistics, resources, and attendance counts
    const { data: rawSessions, error: sessionsError } = await supabase
      .from("sessions")
      .select(
        `
        id,
        cohort_id,
        code,
        sequence,
        day_number,
        title,
        objectives,
        status,
        scheduled_start,
        scheduled_end,
        location_label,
        async_alternative_url,
        change_reason,
        track_id,
        tracks (
          name,
          code
        ),
        session_speakers (
          id,
          session_id,
          display_name,
          kind,
          status,
          public_bio,
          is_backup,
          confirmed_at,
          confirmed_by
        ),
        session_logistics (
          session_id,
          venue_details,
          av_requirements,
          accessibility_notes,
          travel_notes,
          speaker_contact,
          payment_notes,
          backup_practical,
          updated_at,
          updated_by
        ),
        session_resources (
          id,
          session_id,
          title,
          url,
          storage_path,
          is_recording,
          recording_consent_confirmed_by,
          published_at
        ),
        session_attendance (
          id
        )
      `,
      )
      .eq("cohort_id", cohort.id)
      .order("sequence", { ascending: true });

    if (sessionsError) {
      return {
        data: null,
        error: sessionsError.message,
        isAuthorized: true,
      };
    }

    let confirmedCount = 0;
    let proposedCount = 0;
    let cancelledCount = 0;
    let backupActiveCount = 0;

    const sessions: SessionOpsItem[] = (rawSessions || []).map((row) => {
      const track = Array.isArray(row.tracks) ? row.tracks[0] : row.tracks;

      let durationMinutes = 90;
      if (row.scheduled_start && row.scheduled_end) {
        const start = new Date(row.scheduled_start).getTime();
        const end = new Date(row.scheduled_end).getTime();
        if (end > start) {
          durationMinutes = Math.round((end - start) / (1000 * 60));
        }
      }

      // Map speakers
      const rawSpeakers = (row.session_speakers || []) as unknown as {
        id: string;
        session_id: string;
        display_name: string;
        kind: "internal" | "external";
        status: "proposed" | "confirmed" | "cancelled";
        public_bio: string | null;
        is_backup: boolean;
        confirmed_at: string | null;
        confirmed_by: string | null;
      }[];

      const speakers: SessionSpeakerOpsItem[] = rawSpeakers.map((sp) => ({
        id: sp.id,
        sessionId: sp.session_id,
        displayName: sp.display_name,
        kind: sp.kind,
        status: sp.status,
        publicBio: sp.public_bio,
        isBackup: sp.is_backup,
        confirmedAt: sp.confirmed_at,
        confirmedBy: sp.confirmed_by,
      }));

      // Logistics (one-to-one)
      const rawLog = Array.isArray(row.session_logistics)
        ? row.session_logistics[0]
        : row.session_logistics;

      const logistics: SessionSpeakerPrivateDetails | null = rawLog
        ? {
            sessionId: rawLog.session_id,
            venueDetails: rawLog.venue_details,
            avRequirements: rawLog.av_requirements,
            accessibilityNotes: rawLog.accessibility_notes,
            travelNotes: rawLog.travel_notes,
            speakerContact: rawLog.speaker_contact,
            paymentNotes: rawLog.payment_notes,
            backupPractical: rawLog.backup_practical,
            updatedAt: rawLog.updated_at,
            updatedBy: rawLog.updated_by,
          }
        : null;

      // Resources
      const rawRes = (row.session_resources || []) as unknown as {
        id: string;
        session_id: string;
        title: string;
        url: string | null;
        storage_path: string | null;
        is_recording: boolean;
        recording_consent_confirmed_by: string | null;
        published_at: string | null;
      }[];

      const resources: SessionResourceOpsItem[] = rawRes.map((r) => ({
        id: r.id,
        sessionId: r.session_id,
        title: r.title,
        url: r.url,
        storagePath: r.storage_path,
        isRecording: r.is_recording,
        recordingConsentConfirmedBy: r.recording_consent_confirmed_by,
        publishedAt: r.published_at,
      }));

      // Recording consent check
      const recordingRes = resources.find((r) => r.isRecording);
      const hasRecordingConsent =
        Boolean(recordingRes?.recordingConsentConfirmedBy) ||
        Boolean(row.async_alternative_url);

      const isCancelled = row.status === "cancelled";
      const hasConfirmedSpeaker = speakers.some(
        (s) => s.status === "confirmed" && !s.isBackup,
      );
      const isBackupPracticalActive =
        isCancelled ||
        speakers.some((s) => s.status === "cancelled") ||
        Boolean(logistics?.backupPractical);

      // Track aggregate counts
      if (isCancelled) {
        cancelledCount += 1;
      } else if (hasConfirmedSpeaker) {
        confirmedCount += 1;
      } else {
        proposedCount += 1;
      }

      if (isBackupPracticalActive) {
        backupActiveCount += 1;
      }

      const attendanceCount = Array.isArray(row.session_attendance)
        ? row.session_attendance.length
        : 0;

      // Readiness checklist
      const readinessChecklist = {
        objectivesReady: Boolean(row.objectives && row.objectives.length > 10),
        locationReady: Boolean(row.location_label),
        speakerConfirmed: hasConfirmedSpeaker,
        logisticsReady: Boolean(
          logistics && (logistics.venueDetails || logistics.avRequirements),
        ),
        recordingConsentReady: hasRecordingConsent,
        isBackupPracticalActive,
      };

      return {
        id: row.id,
        cohortId: row.cohort_id,
        code: row.code,
        sequence: row.sequence,
        dayNumber: row.day_number,
        title: row.title,
        objectives: row.objectives,
        status: row.status,
        scheduledStart: row.scheduled_start,
        scheduledEnd: row.scheduled_end,
        durationMinutes,
        locationLabel: row.location_label,
        asyncAlternativeUrl: row.async_alternative_url,
        hasRecordingConsent,
        recordingUrl: recordingRes?.url ?? row.async_alternative_url ?? null,
        changeReason: row.change_reason,
        trackId: row.track_id,
        trackName: track?.name ?? null,
        trackCode: track?.code ?? null,
        speakers,
        logistics,
        resources,
        attendanceCount,
        readinessChecklist,
      };
    });

    return {
      data: {
        cohort: {
          id: cohort.id,
          name: cohort.name,
          code: cohort.code,
          status: cohort.status,
        },
        totalSessions: sessions.length,
        confirmedCount,
        proposedCount,
        cancelledCount,
        backupActiveCount,
        sessions,
      },
      error: null,
      isAuthorized: true,
    };
  } catch (err) {
    console.error("[getSessionsOpsData Error]", err);
    return {
      data: null,
      error: "Unexpected error querying session operations data",
      isAuthorized: false,
    };
  }
}
