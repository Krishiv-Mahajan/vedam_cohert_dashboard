import { createClient } from "@/lib/supabase/server";
import type {
  ApplicationDraft,
  ApplicationStatusEvent,
} from "../types/application";

/**
 * Fetches an applicant's application for a specific cohort (or their most recent application)
 * along with its status audit events history.
 *
 * Enforces RLS:
 * - "applications: applicants read own"
 * - "application events: applicants read own history"
 */
export async function getApplicantApplication(
  userId?: string,
  cohortId?: string,
): Promise<{
  application: ApplicationDraft | null;
  history: ApplicationStatusEvent[];
  error?: string;
}> {
  try {
    const supabase = await createClient();

    let targetUserId = userId;

    if (!targetUserId) {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError || !user) {
        return {
          application: null,
          history: [],
          error: "You must be signed in to view your application.",
        };
      }

      targetUserId = user.id;
    }

    let query = supabase
      .from("applications")
      .select(
        "id, applicant_id, cohort_id, academic_year, institution_name, institutional_identity_id, programme_of_study, statement, consent_policy_version_id, consent_given_at, status, submitted_at, decided_by, decided_at, decision_reason, created_at, updated_at",
      )
      .eq("applicant_id", targetUserId);

    if (cohortId) {
      query = query.eq("cohort_id", cohortId);
    }

    const { data: apps, error: appError } = await query
      .order("created_at", { ascending: false })
      .limit(1);

    if (appError) {
      console.error("[GET_APPLICANT_APPLICATION_ERROR]", appError.message);
      return {
        application: null,
        history: [],
        error: "Failed to retrieve your application.",
      };
    }

    const app = apps && apps.length > 0 ? (apps[0] as ApplicationDraft) : null;
    if (!app) {
      return { application: null, history: [] };
    }

    // Retrieve status history events
    const { data: events, error: eventError } = await supabase
      .from("application_status_events")
      .select(
        "id, application_id, from_status, to_status, actor_id, reason, created_at",
      )
      .eq("application_id", app.id)
      .order("created_at", { ascending: true });

    if (eventError) {
      console.error("[GET_APPLICATION_EVENTS_ERROR]", eventError.message);
      // Non-fatal: return application even if event log query has issues
      return { application: app, history: [] };
    }

    return {
      application: app,
      history: (events || []) as ApplicationStatusEvent[],
    };
  } catch (err) {
    console.error("[GET_APPLICANT_APPLICATION_UNEXPECTED]", err);
    return {
      application: null,
      history: [],
      error: "An unexpected error occurred while loading your application.",
    };
  }
}
