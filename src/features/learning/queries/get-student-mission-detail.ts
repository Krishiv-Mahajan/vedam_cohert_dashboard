import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import type {
  StudentMissionDetail,
  SubmissionLink,
  SubmissionVersionItem,
} from "../types/submissions";

export type MissionDetailError =
  | "no_active_membership"
  | "mission_not_found"
  | "mission_not_accessible"
  | "query_error";

export async function getStudentMissionDetail(
  supabase: SupabaseClient<Database>,
  userId: string,
  missionId: string,
): Promise<{
  data: StudentMissionDetail | null;
  error: MissionDetailError | null;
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

    // 2. Fetch mission and its published version
    const { data: mission, error: missionErr } = await supabase
      .from("missions")
      .select(
        `
        id,
        cohort_id,
        code,
        day_number,
        track_id,
        kind,
        tracks (
          name,
          code
        ),
        mission_versions!inner (
          id,
          version_number,
          title,
          difficulty,
          objective,
          evidence_requirements,
          starter_url,
          failure_case,
          estimated_minutes,
          status
        )
      `,
      )
      .eq("id", missionId)
      .eq("cohort_id", membership.cohort_id)
      .eq("mission_versions.status", "published")
      .single();

    if (missionErr || !mission) {
      return { data: null, error: "mission_not_found" };
    }

    const publishedVersion = Array.isArray(mission.mission_versions)
      ? mission.mission_versions[0]
      : mission.mission_versions;

    if (!publishedVersion) {
      return { data: null, error: "mission_not_found" };
    }

    // 3. Check for any active deadline extension (visible reason only; confidential support notes stripped)
    const { data: extension } = await supabase
      .from("deadline_extensions")
      .select("extended_due_at, visible_reason")
      .eq("membership_id", membership.id)
      .eq("mission_id", mission.id)
      .is("revoked_at", null)
      .maybeSingle();

    // 4. Fetch prerequisite missions
    const { data: prereqRows } = await supabase
      .from("mission_prerequisites")
      .select(
        `
        prerequisite_mission_id,
        prerequisite_mission:missions!mission_prerequisites_prerequisite_mission_id_fkey (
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
        )
      `,
      )
      .eq("mission_id", mission.id);

    interface RawPrereqMissionVersion {
      title: string;
      status: string;
    }
    interface RawPrereqSubmission {
      status: string;
      membership_id: string;
    }

    const prerequisites = (prereqRows ?? []).map((p) => {
      const pm = Array.isArray(p.prerequisite_mission)
        ? p.prerequisite_mission[0]
        : p.prerequisite_mission;
      const versions = (pm?.mission_versions ??
        []) as unknown as RawPrereqMissionVersion[];
      const submissions = (pm?.learning_submissions ??
        []) as unknown as RawPrereqSubmission[];

      const pubVersion = versions.find((v) => v.status === "published");
      const sub = submissions.find((s) => s.membership_id === membership.id);

      return {
        id: pm?.id ?? p.prerequisite_mission_id,
        code: pm?.code ?? "M??",
        title: pubVersion?.title ?? pm?.code ?? "Prerequisite Mission",
        dayNumber: pm?.day_number ?? 0,
        isAccepted: sub?.status === "accepted",
      };
    });

    // 4. Fetch learning submission and all versions + mentor reviews
    const { data: submission } = await supabase
      .from("learning_submissions")
      .select(
        `
        id,
        status,
        current_version_number,
        accepted_at,
        learning_submission_versions (
          id,
          version_number,
          mission_version_id,
          status,
          explanation,
          links,
          test_evidence,
          evidence_paths,
          includes_private_repository,
          submitted_at,
          created_at,
          updated_at,
          learning_reviews (
            id,
            reviewer_id,
            decision,
            feedback,
            created_at,
            profiles (
              full_name,
              display_name
            )
          )
        )
      `,
      )
      .eq("membership_id", membership.id)
      .eq("mission_id", mission.id)
      .maybeSingle();

    let mappedVersions: SubmissionVersionItem[] = [];
    let activeDraft: SubmissionVersionItem | null = null;

    if (submission?.learning_submission_versions) {
      const rawVersions = Array.isArray(submission.learning_submission_versions)
        ? submission.learning_submission_versions
        : [submission.learning_submission_versions];

      mappedVersions = rawVersions.map((v) => {
        const rawReviews = v.learning_reviews || [];
        const reviews = (
          Array.isArray(rawReviews) ? rawReviews : [rawReviews]
        ).map((r) => {
          const profile = Array.isArray(r.profiles)
            ? r.profiles[0]
            : r.profiles;
          return {
            id: r.id,
            reviewerId: r.reviewer_id,
            reviewerName:
              profile?.display_name || profile?.full_name || "Pod Mentor",
            decision: r.decision,
            feedback: r.feedback,
            createdAt: r.created_at,
          };
        });

        const parsedLinks: SubmissionLink[] = Array.isArray(v.links)
          ? (v.links as unknown as SubmissionLink[])
          : [];

        const versionItem: SubmissionVersionItem = {
          id: v.id,
          versionNumber: v.version_number,
          missionVersionId: v.mission_version_id,
          status: v.status,
          explanation: v.explanation,
          links: parsedLinks,
          testEvidence: v.test_evidence,
          evidencePaths: v.evidence_paths || [],
          includesPrivateRepository: v.includes_private_repository,
          submittedAt: v.submitted_at,
          createdAt: v.created_at,
          updatedAt: v.updated_at,
          reviews,
        };

        if (v.status === "draft") {
          activeDraft = versionItem;
        }

        return versionItem;
      });

      // Sort versions descending by version number
      mappedVersions.sort((a, b) => b.versionNumber - a.versionNumber);
    }

    const track = Array.isArray(mission.tracks)
      ? mission.tracks[0]
      : mission.tracks;

    return {
      data: {
        mission: {
          id: mission.id,
          cohortId: mission.cohort_id,
          code: mission.code,
          dayNumber: mission.day_number,
          title: publishedVersion.title,
          objective: publishedVersion.objective,
          evidenceRequirements: publishedVersion.evidence_requirements,
          starterUrl: publishedVersion.starter_url,
          deliberateFailureCase: publishedVersion.failure_case,
          estimatedMinutes: publishedVersion.estimated_minutes,
          difficulty: publishedVersion.difficulty,
          kind: mission.kind,
          trackName: track?.name ?? null,
          trackCode: track?.code ?? null,
          publishedVersionId: publishedVersion.id,
          publishedVersionNumber: publishedVersion.version_number,
          prerequisites,
        },
        membership: {
          id: membership.id,
          cohortId: membership.cohort_id,
          status: membership.status,
          academicYear: membership.academic_year,
        },
        deadline: {
          standardDueDay: mission.day_number,
          standardDueDate: null,
          extendedDueAt: extension?.extended_due_at ?? null,
          visibleReason: extension?.visible_reason ?? null,
          isExtended: Boolean(extension?.extended_due_at),
        },
        submission: submission
          ? {
              id: submission.id,
              status: submission.status,
              currentVersionNumber: submission.current_version_number,
              acceptedAt: submission.accepted_at,
              versions: mappedVersions,
              activeDraft,
            }
          : null,
      },
      error: null,
    };
  } catch (err) {
    console.error("[getStudentMissionDetail Error]", err);
    return { data: null, error: "query_error" };
  }
}
