import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import type { LearningSessionItem } from "../types/roadmap";

export async function getSessionSchedule(
  supabase: SupabaseClient<Database>,
  cohortId: string,
  trackId?: string | null,
): Promise<{
  data: LearningSessionItem[];
  error: string | null;
}> {
  try {
    const { data: rawSessions, error } = await supabase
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

    if (error) {
      return { data: [], error: error.message };
    }

    const sessions: LearningSessionItem[] = (rawSessions ?? [])
      .filter((s) => {
        if (s.track_id && (!trackId || s.track_id !== trackId)) {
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

    return { data: sessions, error: null };
  } catch (err) {
    console.error("Error in getSessionSchedule:", err);
    return { data: [], error: "query_error" };
  }
}
