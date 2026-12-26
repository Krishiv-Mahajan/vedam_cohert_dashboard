import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import type {
  MentorReviewQueueItem,
  SubmissionLink,
} from "../types/submissions";

export async function getMentorReviewQueue(
  supabase: SupabaseClient<Database>,
): Promise<{
  data: MentorReviewQueueItem[];
  error: string | null;
}> {
  try {
    // Queries submitted versions of learning evidence across learners supervised by this reviewer
    // Supabase RLS enforces private.can_supervise_membership() and status = 'submitted'
    const { data: rows, error } = await supabase
      .from("learning_submission_versions")
      .select(
        `
        id,
        version_number,
        submitted_at,
        explanation,
        links,
        test_evidence,
        includes_private_repository,
        mission_versions (
          title
        ),
        learning_submissions!inner (
          id,
          status,
          current_version_number,
          missions!inner (
            id,
            code,
            day_number,
            tracks (
              name
            )
          ),
          cohort_memberships!inner (
            id,
            user_id,
            profiles!inner (
              full_name,
              display_name,
              avatar_url
            ),
            pod_memberships (
              pods (
                name
              )
            ),
            track_placements (
              cohort_tracks (
                tracks (
                  name
                )
              )
            )
          )
        )
      `,
      )
      .eq("status", "submitted")
      .order("submitted_at", { ascending: true });

    if (error) {
      console.error("[getMentorReviewQueue Error]", error);
      return { data: [], error: error.message };
    }

    if (!rows) {
      return { data: [], error: null };
    }

    const items: MentorReviewQueueItem[] = rows
      .filter((r) => {
        const sub = r.learning_submissions;
        // Only return if this submission version is the currently active submitted version
        return (
          sub &&
          sub.status === "submitted" &&
          sub.current_version_number === r.version_number
        );
      })
      .map((r) => {
        const sub = r.learning_submissions!;
        const mission = sub.missions!;
        const member = sub.cohort_memberships!;
        const profile = member.profiles;

        const podArr = member.pod_memberships || [];
        const activePod = Array.isArray(podArr) ? podArr[0]?.pods : null;
        const podName = activePod
          ? Array.isArray(activePod)
            ? activePod[0]?.name
            : activePod.name
          : null;

        const missionTrack = Array.isArray(mission.tracks)
          ? mission.tracks[0]
          : mission.tracks;
        const mv = Array.isArray(r.mission_versions)
          ? r.mission_versions[0]
          : r.mission_versions;
        const missionTitle = mv?.title || mission.code;

        const parsedLinks: SubmissionLink[] = Array.isArray(r.links)
          ? (r.links as unknown as SubmissionLink[])
          : [];

        return {
          submissionId: sub.id,
          submissionVersionId: r.id,
          versionNumber: r.version_number,
          submittedAt: r.submitted_at || new Date().toISOString(),
          student: {
            membershipId: member.id,
            userId: member.user_id,
            fullName: profile.full_name,
            displayName: profile.display_name,
            avatarUrl: profile.avatar_url,
            podName: podName ?? null,
            trackName: missionTrack?.name ?? null,
          },
          mission: {
            id: mission.id,
            code: mission.code,
            title: missionTitle,
            dayNumber: mission.day_number,
            trackName: missionTrack?.name ?? null,
          },
          explanation: r.explanation,
          links: parsedLinks,
          testEvidence: r.test_evidence,
          includesPrivateRepository: r.includes_private_repository,
        };
      });

    return { data: items, error: null };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "query_error";
    console.error("[getMentorReviewQueue Unhandled]", err);
    return { data: [], error: message };
  }
}
