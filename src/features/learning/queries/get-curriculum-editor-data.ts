import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import type {
  CurriculumEditorData,
  CurriculumMissionItem,
  CurriculumMissionVersion,
  CurriculumSessionItem,
  CurriculumTrack,
} from "../types/curriculum-editor";

/**
 * Resolves curriculum editor data under strict RBAC & scoping:
 * - Curriculum Leads & Governance & Admins: full access across all tracks and common readiness.
 * - Track Leads: scoped to their assigned track per role grants (can view all, edit assigned track).
 */
export async function getCurriculumEditorData(): Promise<{
  data: CurriculumEditorData | null;
  error: string | null;
  isAuthorized: boolean;
}> {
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
  if (!auth.isAuthorized) {
    return {
      data: null,
      error: "Authentication required",
      isAuthorized: false,
    };
  }

  const activeRoles = auth.activeRoles || [];
  const isGlobalAdmin = activeRoles.some(
    (r: { role: string; scope_type: string }) =>
      (r.role === "platform_admin" || r.role === "governance") &&
      r.scope_type === "global",
  );
  const isCurriculumLead = activeRoles.some(
    (r: { role: string; scope_type: string }) =>
      r.role === "curriculum_lead" ||
      (r.role === "governance" && r.scope_type === "cohort"),
  );
  const trackGrants = activeRoles.filter(
    (r: { role: string }) => r.role === "track_lead",
  );

  if (!isGlobalAdmin && !isCurriculumLead && trackGrants.length === 0) {
    return {
      data: null,
      error:
        "Unauthorized: Curriculum Editor requires Curriculum Lead, Track Lead, or Governance role.",
      isAuthorized: false,
    };
  }

  const isGlobalOrCohortLead = isGlobalAdmin || isCurriculumLead;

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

  // 3. Fetch tracks
  const { data: tracksData, error: tracksError } = await supabase
    .from("tracks")
    .select("id, name, code, summary")
    .order("name", { ascending: true });

  if (tracksError) {
    return { data: null, error: tracksError.message, isAuthorized: true };
  }

  const tracks: CurriculumTrack[] = (tracksData || []).map((t) => ({
    id: t.id,
    name: t.name,
    code: t.code,
    summary: t.summary,
  }));

  // Resolve user's track access
  const userTracks: string[] = isGlobalOrCohortLead
    ? ["all"]
    : trackGrants
        .map((g: { scope_id: string | null }) => g.scope_id)
        .filter((id): id is string => Boolean(id));

  // 4. Fetch missions for this cohort with versions
  const { data: rawMissions, error: missionsError } = await supabase
    .from("missions")
    .select(
      `
      id,
      cohort_id,
      code,
      day_number,
      track_id,
      session_id,
      kind,
      created_by,
      created_at,
      updated_at,
      tracks (
        id,
        name,
        code,
        summary
      ),
      sessions (
        id,
        title
      ),
      mission_versions (
        id,
        mission_id,
        version_number,
        status,
        title,
        objective,
        build_target,
        failure_case,
        evidence_requirements,
        starter_url,
        difficulty,
        estimated_minutes,
        due_day_number,
        change_reason,
        drafted_by,
        published_by,
        published_at,
        created_at,
        updated_at
      )
    `,
    )
    .eq("cohort_id", cohort.id)
    .order("day_number", { ascending: true });

  if (missionsError) {
    return { data: null, error: missionsError.message, isAuthorized: true };
  }

  // 5. Fetch prerequisites
  const { data: rawPrereqs } = await supabase
    .from("mission_prerequisites")
    .select("mission_id, prerequisite_mission_id");

  const prereqMap = new Map<string, string[]>();
  for (const p of rawPrereqs || []) {
    const list = prereqMap.get(p.mission_id) ?? [];
    list.push(p.prerequisite_mission_id);
    prereqMap.set(p.mission_id, list);
  }

  // 6. Fetch submission counts per mission to surface non-destructive versioning warnings
  const { data: rawSubmissions } = await supabase
    .from("learning_submissions")
    .select("mission_id");

  const submissionCounts = new Map<string, number>();
  for (const s of rawSubmissions || []) {
    submissionCounts.set(
      s.mission_id,
      (submissionCounts.get(s.mission_id) ?? 0) + 1,
    );
  }

  // 7. Format missions
  const missions: CurriculumMissionItem[] = (rawMissions || []).map((m) => {
    const versions: CurriculumMissionVersion[] = (
      (m.mission_versions ?? []) as unknown as CurriculumMissionVersion[]
    ).sort((a, b) => b.version_number - a.version_number);

    const publishedVersion =
      versions.find((v) => v.status === "published") || null;
    const activeVersion = versions[0] || null;

    const trackObj = m.tracks as unknown as CurriculumTrack | null;
    const sessionObj = m.sessions as unknown as {
      id: string;
      title: string;
    } | null;

    return {
      id: m.id,
      cohort_id: m.cohort_id,
      code: m.code,
      day_number: m.day_number,
      track_id: m.track_id,
      track: trackObj,
      session_id: m.session_id,
      session_title: sessionObj?.title || null,
      kind: m.kind as "required" | "elective" | "catch_up",
      created_by: m.created_by,
      created_at: m.created_at,
      updated_at: m.updated_at,
      versions,
      activeVersion,
      publishedVersion,
      prerequisiteIds: prereqMap.get(m.id) || [],
      submissionCount: submissionCounts.get(m.id) || 0,
    };
  });

  // 8. Fetch sessions for workload budget calculation
  const { data: rawSessions } = await supabase
    .from("sessions")
    .select("id, title, day_number, scheduled_start, scheduled_end, track_id")
    .eq("cohort_id", cohort.id)
    .order("day_number", { ascending: true });

  const sessions: CurriculumSessionItem[] = (rawSessions || []).map((s) => {
    let durationMinutes = 90; // Default standard session workshop duration
    if (s.scheduled_start && s.scheduled_end) {
      const diffMs =
        new Date(s.scheduled_end).getTime() -
        new Date(s.scheduled_start).getTime();
      if (diffMs > 0) {
        durationMinutes = Math.round(diffMs / (1000 * 60));
      }
    }

    return {
      id: s.id,
      title: s.title,
      day_number: s.day_number,
      expected_duration_minutes: durationMinutes,
      track_id: s.track_id,
    };
  });

  return {
    data: {
      cohort: {
        id: cohort.id,
        name: cohort.name,
        code: cohort.code,
      },
      tracks,
      missions,
      sessions,
      userTracks,
      isGlobalOrCohortLead,
    },
    error: null,
    isAuthorized: true,
  };
}
