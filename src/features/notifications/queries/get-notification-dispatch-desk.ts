import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import type { NotificationDispatchDeskData } from "../types/notifications";

interface DispatchablePodRow {
  id: string;
  name: string;
  cohort_id: string;
  track_id: string;
}

export async function getNotificationDispatchDesk(
  supabase: SupabaseClient<Database>,
): Promise<{
  data: NotificationDispatchDeskData | null;
  error: string | null;
}> {
  type ListPodsRpc = (
    fn: "list_dispatchable_pods",
    args: { p_cohort_id: string | null },
  ) => Promise<{
    data: DispatchablePodRow[] | null;
    error: { message?: string } | null;
  }>;

  const [
    { data: cohortsData, error: cohortsError },
    { data: tracksData, error: tracksError },
    { data: podsData, error: podsError },
    { data: historyData, error: historyError },
    { data: d09Row },
  ] = await Promise.all([
    supabase
      .from("cohorts")
      .select("id, name")
      .order("intake_number", { ascending: false })
      .limit(20),
    supabase
      .from("tracks")
      .select("id, name")
      .order("name", { ascending: true }),
    (supabase.rpc as unknown as ListPodsRpc)("list_dispatchable_pods", {
      p_cohort_id: null,
    }),
    supabase
      .from("notifications")
      .select(
        "id, title, category, neutral_preview, deep_link, cohort_id, created_at",
      )
      .eq("entity_table", "announcement_dispatch")
      .order("created_at", { ascending: false })
      .limit(25),
    supabase
      .from("policy_decisions")
      .select("status")
      .eq("code", "D09")
      .maybeSingle(),
  ]);

  if (historyError) {
    return {
      data: null,
      error:
        historyError.message || "Failed to load announcement dispatch desk.",
    };
  }

  const lookupErrors = [
    cohortsError ? `Cohorts: ${cohortsError.message}` : null,
    tracksError ? `Tracks: ${tracksError.message}` : null,
    podsError ? `Pods: ${podsError.message ?? "Failed to load pods"}` : null,
  ].filter(Boolean);

  return {
    data: {
      cohorts: (cohortsData ?? []).map((c) => ({ id: c.id, name: c.name })),
      tracks: (tracksData ?? []).map((t) => ({ id: t.id, name: t.name })),
      pods: (podsData ?? []).map((p) => ({
        id: p.id,
        name: p.name,
        cohortId: p.cohort_id,
      })),
      history: (historyData ?? []).map((h) => ({
        id: h.id,
        title: h.title,
        category: h.category,
        neutralPreview: h.neutral_preview,
        deepLink: h.deep_link,
        cohortId: h.cohort_id,
        createdAt: h.created_at,
      })),
      isD09Resolved: d09Row?.status === "resolved",
      lookupError: lookupErrors.length > 0 ? lookupErrors.join(" | ") : null,
    },
    error: null,
  };
}
