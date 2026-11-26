"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database";
import { getUserAuthorization } from "@/features/identity";
import { canAccessSessionsOps } from "@/features/administration/utils/admin-authorization";
import type {
  ActivateBackupPracticalInput,
  RescheduleSessionInput,
  UpdateSessionLogisticsInput,
  UpdateSpeakerLogisticsInput,
} from "../types/session-ops";

export interface ActionResult<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}

/**
 * Server Action: Update Session Objectives, Meeting Links, Recording Consent & Private Logistics.
 *
 * Security:
 * - Restricted to OPS, GOV, SYS, or curriculum_lead.
 * - Private logistics (venue, travel, av, payment, contacts) are stored in session_logistics table,
 *   which is RLS-isolated from students.
 */
export async function updateSessionLogisticsAction(
  input: UpdateSessionLogisticsInput,
): Promise<ActionResult<{ sessionId: string }>> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { success: false, error: "Authentication required." };
    }

    const auth = await getUserAuthorization(supabase, user.id);
    if (!auth.isAuthorized || !canAccessSessionsOps(auth)) {
      return {
        success: false,
        error:
          "Unauthorized: Event Operations or Governance role required to edit session logistics.",
      };
    }

    // 1. Update session table fields
    type SessionsUpdate = Database["public"]["Tables"]["sessions"]["Update"];
    const sessionUpdates: SessionsUpdate = {};
    if (input.title !== undefined) sessionUpdates.title = input.title;
    if (input.objectives !== undefined)
      sessionUpdates.objectives = input.objectives;
    if (input.locationLabel !== undefined)
      sessionUpdates.location_label = input.locationLabel;
    if (input.asyncAlternativeUrl !== undefined)
      sessionUpdates.async_alternative_url = input.asyncAlternativeUrl;

    if (Object.keys(sessionUpdates).length > 0) {
      const { error: sessionErr } = await supabase
        .from("sessions")
        .update(sessionUpdates)
        .eq("id", input.sessionId);

      if (sessionErr) {
        return { success: false, error: sessionErr.message };
      }
    }

    // 2. Manage recording consent resource if recordingUrl or recordingConsent provided
    if (
      input.recordingUrl !== undefined ||
      input.recordingConsent !== undefined
    ) {
      // Find existing recording resource
      const { data: existingRec } = await supabase
        .from("session_resources")
        .select("id, is_recording")
        .eq("session_id", input.sessionId)
        .eq("is_recording", true)
        .maybeSingle();

      const recordingUrl = input.recordingUrl || null;
      const consentConfirmed = input.recordingConsent ? user.id : null;

      if (existingRec) {
        await supabase
          .from("session_resources")
          .update({
            url: recordingUrl,
            recording_consent_confirmed_by: consentConfirmed,
            published_at: consentConfirmed ? new Date().toISOString() : null,
          })
          .eq("id", existingRec.id);
      } else if (recordingUrl) {
        await supabase.from("session_resources").insert({
          session_id: input.sessionId,
          title: "Session Workshop Recording",
          url: recordingUrl,
          audience: "cohort",
          is_recording: true,
          recording_consent_confirmed_by: consentConfirmed,
          published_at: consentConfirmed ? new Date().toISOString() : null,
          created_by: user.id,
        });
      }

      // If consent is toggled off, also clear async_alternative_url if it was pointing to recording
      if (input.recordingConsent === false && !input.asyncAlternativeUrl) {
        await supabase
          .from("sessions")
          .update({ async_alternative_url: null })
          .eq("id", input.sessionId);
      }
    }

    // 3. Upsert session_logistics table (Restricted Private Storage)
    const hasLogisticsUpdates =
      input.venueDetails !== undefined ||
      input.avRequirements !== undefined ||
      input.accessibilityNotes !== undefined ||
      input.travelNotes !== undefined ||
      input.speakerContact !== undefined ||
      input.paymentNotes !== undefined ||
      input.backupPractical !== undefined;

    if (hasLogisticsUpdates) {
      const { data: existingLog } = await supabase
        .from("session_logistics")
        .select("session_id")
        .eq("session_id", input.sessionId)
        .maybeSingle();

      const logisticsPayload = {
        venue_details: input.venueDetails ?? null,
        av_requirements: input.avRequirements ?? null,
        accessibility_notes: input.accessibilityNotes ?? null,
        travel_notes: input.travelNotes ?? null,
        speaker_contact: input.speakerContact ?? null,
        payment_notes: input.paymentNotes ?? null,
        backup_practical: input.backupPractical ?? null,
        updated_by: user.id,
      };

      if (existingLog) {
        const { error: logErr } = await supabase
          .from("session_logistics")
          .update(logisticsPayload)
          .eq("session_id", input.sessionId);

        if (logErr) return { success: false, error: logErr.message };
      } else {
        const { error: logErr } = await supabase
          .from("session_logistics")
          .insert({
            session_id: input.sessionId,
            ...logisticsPayload,
          });

        if (logErr) return { success: false, error: logErr.message };
      }
    }

    revalidatePath("/work/sessions");
    revalidatePath(`/app/sessions/${input.sessionId}`);
    revalidatePath("/app/sessions");

    return { success: true, data: { sessionId: input.sessionId } };
  } catch (err) {
    console.error("[updateSessionLogisticsAction Error]", err);
    return { success: false, error: "Failed to update session logistics." };
  }
}

/**
 * Server Action: Update or Create Speaker Profile & Confirmation Status.
 *
 * Enforces:
 * - Constraint session_speakers_confirmation_check:
 *   (status = 'confirmed') = (confirmed_by is not null and confirmed_at is not null)
 */
export async function updateSpeakerLogisticsAction(
  input: UpdateSpeakerLogisticsInput,
): Promise<ActionResult<{ speakerId: string }>> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { success: false, error: "Authentication required." };
    }

    const auth = await getUserAuthorization(supabase, user.id);
    if (!auth.isAuthorized || !canAccessSessionsOps(auth)) {
      return {
        success: false,
        error:
          "Unauthorized: Event Operations or Governance role required to edit speakers.",
      };
    }

    const isConfirmed = input.status === "confirmed";
    const confirmedBy = isConfirmed ? user.id : null;
    const confirmedAt = isConfirmed ? new Date().toISOString() : null;

    if (input.speakerId) {
      const { error: updateErr } = await supabase
        .from("session_speakers")
        .update({
          display_name: input.displayName.trim(),
          kind: input.kind,
          status: input.status,
          public_bio: input.publicBio ?? null,
          is_backup: input.isBackup ?? false,
          confirmed_by: confirmedBy,
          confirmed_at: confirmedAt,
        })
        .eq("id", input.speakerId);

      if (updateErr) {
        return { success: false, error: updateErr.message };
      }

      revalidatePath("/work/sessions");
      revalidatePath(`/app/sessions/${input.sessionId}`);
      return { success: true, data: { speakerId: input.speakerId } };
    } else {
      const { data: newSpeaker, error: insertErr } = await supabase
        .from("session_speakers")
        .insert({
          session_id: input.sessionId,
          display_name: input.displayName.trim(),
          kind: input.kind,
          status: input.status,
          public_bio: input.publicBio ?? null,
          is_backup: input.isBackup ?? false,
          confirmed_by: confirmedBy,
          confirmed_at: confirmedAt,
        })
        .select("id")
        .single();

      if (insertErr || !newSpeaker) {
        return {
          success: false,
          error: insertErr?.message || "Failed to add session speaker.",
        };
      }

      revalidatePath("/work/sessions");
      revalidatePath(`/app/sessions/${input.sessionId}`);
      return { success: true, data: { speakerId: newSpeaker.id } };
    }
  } catch (err) {
    console.error("[updateSpeakerLogisticsAction Error]", err);
    return { success: false, error: "Failed to update speaker details." };
  }
}

/**
 * Server Action: Activate Backup Practical Session on Speaker Cancellation (F22).
 *
 * Rules:
 * 1. Mark external speakers cancelled.
 * 2. Save backup practical details in session_logistics.backup_practical (and internal notes).
 * 3. Update session status or change reason safely so students see the backup practical notice
 *    without exposing private honorarium or travel notes.
 */
export async function activateBackupPracticalAction(
  input: ActivateBackupPracticalInput,
): Promise<ActionResult<{ sessionId: string }>> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { success: false, error: "Authentication required." };
    }

    const auth = await getUserAuthorization(supabase, user.id);
    if (!auth.isAuthorized || !canAccessSessionsOps(auth)) {
      return {
        success: false,
        error:
          "Unauthorized: Event Operations or Governance role required to activate backup practical.",
      };
    }

    // 1. Mark external speakers for this session as cancelled
    await supabase
      .from("session_speakers")
      .update({
        status: "cancelled",
        confirmed_by: null,
        confirmed_at: null,
      })
      .eq("session_id", input.sessionId);

    // 2. Upsert backup practical details in session_logistics
    const backupDescription = `Backup Topic: ${input.backupTopic.trim()} | Lead Instructor: ${input.instructorDetails.trim()}${
      input.reason ? ` | Activation Note: ${input.reason.trim()}` : ""
    }`;

    const { data: existingLog } = await supabase
      .from("session_logistics")
      .select("session_id")
      .eq("session_id", input.sessionId)
      .maybeSingle();

    if (existingLog) {
      await supabase
        .from("session_logistics")
        .update({
          backup_practical: backupDescription,
          updated_by: user.id,
        })
        .eq("session_id", input.sessionId);
    } else {
      await supabase.from("session_logistics").insert({
        session_id: input.sessionId,
        backup_practical: backupDescription,
        updated_by: user.id,
      });
    }

    // 3. Update session table change_reason without leaking private financial/travel data
    await supabase
      .from("sessions")
      .update({
        change_reason: `External speaker cancelled. Internal practical session activated: ${input.backupTopic.trim()}`,
      })
      .eq("id", input.sessionId);

    revalidatePath("/work/sessions");
    revalidatePath(`/app/sessions/${input.sessionId}`);
    revalidatePath("/app/sessions");

    return { success: true, data: { sessionId: input.sessionId } };
  } catch (err) {
    console.error("[activateBackupPracticalAction Error]", err);
    return {
      success: false,
      error: "Failed to activate backup practical session.",
    };
  }
}

/**
 * Server Action: Reschedule Session to another cohort day or time window.
 *
 * Rules:
 * - Updates scheduled_start, scheduled_end, day_number, and change_reason consistently.
 * - Enforces scheduled_end > scheduled_start.
 */
export async function rescheduleSessionAction(
  input: RescheduleSessionInput,
): Promise<ActionResult<{ sessionId: string }>> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { success: false, error: "Authentication required." };
    }

    const auth = await getUserAuthorization(supabase, user.id);
    if (!auth.isAuthorized || !canAccessSessionsOps(auth)) {
      return {
        success: false,
        error:
          "Unauthorized: Event Operations or Governance role required to reschedule sessions.",
      };
    }

    const start = new Date(input.scheduledStart);
    const end = new Date(input.scheduledEnd);

    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      return { success: false, error: "Invalid date format provided." };
    }

    if (end <= start) {
      return {
        success: false,
        error: "Scheduled end time must be after scheduled start time.",
      };
    }

    if (input.newDayNumber < 1 || input.newDayNumber > 180) {
      return {
        success: false,
        error: "Day number must be within cohort range (1-180).",
      };
    }

    const { error: updateErr } = await supabase
      .from("sessions")
      .update({
        day_number: input.newDayNumber,
        scheduled_start: start.toISOString(),
        scheduled_end: end.toISOString(),
        change_reason: input.changeReason.trim(),
      })
      .eq("id", input.sessionId);

    if (updateErr) {
      return { success: false, error: updateErr.message };
    }

    revalidatePath("/work/sessions");
    revalidatePath(`/app/sessions/${input.sessionId}`);
    revalidatePath("/app/sessions");
    revalidatePath("/app/roadmap");

    return { success: true, data: { sessionId: input.sessionId } };
  } catch (err) {
    console.error("[rescheduleSessionAction Error]", err);
    return { success: false, error: "Failed to reschedule session." };
  }
}
