import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import { canManagePlacements } from "@/features/administration/utils/admin-authorization";
import type {
  WorkPlacementsDeskData,
  PodItem,
  PendingPodMentorRequest,
  PlacementLearnerItem,
  CohortPodTrackOption,
} from "../types/pods";

/**
 * Retrieves authoritative data for the Work Placement & Pod Manager (W02 / F08).
 *
 * Scoped & authorized through caller's session client via `@/lib/supabase/server`.
 * Queries cohort memberships, primary track placements, active pods, pod memberships,
 * and scoped mentor role grants.
 */
export async function getWorkPlacementsDesk(
  cohortId?: string,
): Promise<WorkPlacementsDeskData | null> {
  try {
    const supabase = await createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return null;
    }

    const authResult = await getUserAuthorization(supabase, user.id);
    if (!canManagePlacements(authResult, cohortId)) {
      return null;
    }

    // 1. Resolve target cohort
    let targetCohortId = cohortId;
    if (!targetCohortId) {
      const { data: activeCohort } = await supabase
        .from("cohorts")
        .select("id, code, name")
        .eq("status", "active")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (activeCohort) {
        targetCohortId = activeCohort.id;
      } else {
        const { data: latestCohort } = await supabase
          .from("cohorts")
          .select("id, code, name")
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        targetCohortId = latestCohort?.id;
      }
    }

    if (!targetCohortId) {
      return null;
    }

    const { data: cohortRow, error: cohortError } = await supabase
      .from("cohorts")
      .select("id, code, name")
      .eq("id", targetCohortId)
      .maybeSingle();

    if (cohortError || !cohortRow) {
      return null;
    }

    // 2. Fetch programme day
    const { data: programmeDayRaw } = await supabase.rpc(
      "cohort_programme_day",
      {
        p_cohort_id: targetCohortId,
      },
    );
    const programmeDay =
      typeof programmeDayRaw === "number" ? programmeDayRaw : null;

    // 3. Fetch cohort tracks with track metadata
    const { data: cohortTracks } = await supabase
      .from("cohort_tracks")
      .select(
        `
        id,
        track_id,
        capacity,
        status,
        track:tracks ( id, code, name )
      `,
      )
      .eq("cohort_id", targetCohortId);

    const trackMap = new Map<
      string,
      { cohortTrackId: string; trackId: string; code: string; name: string }
    >();
    const cohortTrackOptions: CohortPodTrackOption[] = [];

    (cohortTracks || []).forEach((ct) => {
      const trackObj = Array.isArray(ct.track) ? ct.track[0] : ct.track;
      if (trackObj) {
        trackMap.set(ct.id, {
          cohortTrackId: ct.id,
          trackId: trackObj.id,
          code: trackObj.code,
          name: trackObj.name,
        });
      }
    });

    // 4. Fetch all active memberships for this cohort
    const { data: memberships } = await supabase
      .from("cohort_memberships")
      .select(
        `
        id,
        user_id,
        academic_year,
        status,
        created_at,
        profile:profiles ( id, full_name, display_name, avatar_url )
      `,
      )
      .eq("cohort_id", targetCohortId)
      .order("created_at", { ascending: true });

    const memberIds = (memberships || []).map((m) => m.id);

    // 5. Fetch track placements for these members
    const activePlacementsMap = new Map<
      string,
      {
        id: string;
        cohortTrackId: string;
        startedAt: string;
        decidedBy: string;
        decisionReason: string;
      }
    >();

    if (memberIds.length > 0) {
      const { data: placements } = await supabase
        .from("track_placements")
        .select(
          "id, membership_id, cohort_track_id, started_at, decided_by, decision_reason, status",
        )
        .in("membership_id", memberIds)
        .eq("status", "active");

      (placements || []).forEach((p) => {
        activePlacementsMap.set(p.membership_id, {
          id: p.id,
          cohortTrackId: p.cohort_track_id,
          startedAt: p.started_at,
          decidedBy: p.decided_by,
          decisionReason: p.decision_reason,
        });
      });
    }

    // 6. Fetch pods and pod members
    const { data: podRows } = await supabase
      .from("pods")
      .select(
        `
        id,
        cohort_id,
        cohort_track_id,
        name,
        charter,
        capacity,
        status,
        created_at
      `,
      )
      .eq("cohort_id", targetCohortId)
      .order("name", { ascending: true });

    const podIds = (podRows || []).map((p) => p.id);

    // 7. Fetch active pod memberships
    const { data: podMemberships } = podIds.length
      ? await supabase
          .from("pod_memberships")
          .select(
            `
          id,
          pod_id,
          membership_id,
          responsibility,
          status,
          started_at,
          membership:cohort_memberships (
            id,
            user_id,
            academic_year,
            profile:profiles ( id, full_name, display_name, avatar_url )
          )
        `,
          )
          .in("pod_id", podIds)
          .eq("status", "active")
      : { data: [] };

    // Group active pod memberships by pod_id and membership_id
    const podMembersMap = new Map<string, typeof podMemberships>();
    const memberToPodMap = new Map<
      string,
      {
        podMembershipId: string;
        podId: string;
        podName: string;
        responsibility: string | null;
      }
    >();

    (podMemberships || []).forEach((pm) => {
      const list = podMembersMap.get(pm.pod_id) || [];
      list.push(pm);
      podMembersMap.set(pm.pod_id, list);

      const podObj = (podRows || []).find((p) => p.id === pm.pod_id);
      memberToPodMap.set(pm.membership_id, {
        podMembershipId: pm.id,
        podId: pm.pod_id,
        podName: podObj?.name || "Pod",
        responsibility: pm.responsibility,
      });
    });

    // 8. Fetch mentor role grants scoped to pods
    const now = new Date().toISOString();
    const { data: mentorGrants } = podIds.length
      ? await supabase
          .from("role_grants")
          .select(
            `
          id,
          user_id,
          role,
          scope_type,
          scope_id,
          valid_from,
          valid_until,
          grantee:profiles!role_grants_user_id_fkey ( id, full_name, display_name, avatar_url )
        `,
          )
          .eq("role", "mentor")
          .eq("scope_type", "pod")
          .in("scope_id", podIds)
          .eq("status", "active")
          .lte("valid_from", now)
          .or(`valid_until.is.null,valid_until.gt.${now}`)
      : { data: [] };

    const podMentorMap = new Map<
      string,
      {
        grantId: string;
        userId: string;
        fullName: string;
        displayName: string | null;
        avatarUrl: string | null;
        validFrom: string;
        validUntil: string | null;
      }
    >();

    (mentorGrants || []).forEach((mg) => {
      if (mg.scope_id && !podMentorMap.has(mg.scope_id)) {
        const grantee = Array.isArray(mg.grantee) ? mg.grantee[0] : mg.grantee;
        podMentorMap.set(mg.scope_id, {
          grantId: mg.id,
          userId: mg.user_id,
          fullName: grantee?.full_name || "Unknown Mentor",
          displayName: grantee?.display_name || null,
          avatarUrl: grantee?.avatar_url || null,
          validFrom: mg.valid_from,
          validUntil: mg.valid_until,
        });
      }
    });

    // 8b. Fetch pending pod mentor requests (from both role_grants and F38 approval_requests)
    const pendingMentorMap = new Map<string, PendingPodMentorRequest>();

    if (podIds.length > 0) {
      const [{ data: pendingRoleGrants }, { data: pendingApprovalRequests }] =
        await Promise.all([
          supabase
            .from("role_grants")
            .select(
              `
              id,
              user_id,
              scope_id,
              reason,
              status,
              created_at,
              grantee:profiles!role_grants_user_id_fkey ( id, full_name, display_name )
            `,
            )
            .eq("role", "mentor")
            .eq("scope_type", "pod")
            .in("scope_id", podIds)
            .eq("status", "pending_approval")
            .order("created_at", { ascending: false }),
          supabase
            .from("approval_requests")
            .select("id, subject_id, status, summary, payload, created_at")
            .eq("subject_table", "pods")
            .in("subject_id", podIds)
            .in("status", ["submitted", "changes_requested"])
            .order("created_at", { ascending: false }),
        ]);

      (pendingRoleGrants || []).forEach((prg) => {
        if (prg.scope_id && !pendingMentorMap.has(prg.scope_id)) {
          const grantee = Array.isArray(prg.grantee)
            ? prg.grantee[0]
            : prg.grantee;
          pendingMentorMap.set(prg.scope_id, {
            requestId: prg.id,
            source: "role_grant",
            mentorUserId: prg.user_id,
            mentorName:
              grantee?.full_name || grantee?.display_name || "Requested Mentor",
            reason: prg.reason,
            requestedAt: prg.created_at,
            status: prg.status,
          });
        }
      });

      (pendingApprovalRequests || []).forEach((req) => {
        if (!req.subject_id || pendingMentorMap.has(req.subject_id)) return;
        const payload =
          req.payload &&
          typeof req.payload === "object" &&
          !Array.isArray(req.payload)
            ? (req.payload as Record<string, unknown>)
            : null;
        if (payload?.requestType !== "pod_mentor_assignment") return;

        pendingMentorMap.set(req.subject_id, {
          requestId: req.id,
          source: "approval_request",
          mentorUserId:
            typeof payload.mentorUserId === "string"
              ? payload.mentorUserId
              : null,
          mentorName:
            typeof payload.mentorName === "string"
              ? payload.mentorName
              : "Requested Mentor",
          reason:
            typeof payload.reason === "string"
              ? payload.reason
              : req.summary || "",
          requestedAt: req.created_at,
          status: req.status,
        });
      });
    }

    // 9. Fetch trials and diagnostics signals for candidate readiness
    const { data: trials } = memberIds.length
      ? await supabase
          .from("track_trials")
          .select("id, membership_id")
          .in("membership_id", memberIds)
      : { data: [] };

    const memberTrialCount = new Map<string, number>();
    (trials || []).forEach((t) => {
      memberTrialCount.set(
        t.membership_id,
        (memberTrialCount.get(t.membership_id) || 0) + 1,
      );
    });

    const { data: preferences } = memberIds.length
      ? await supabase
          .from("track_preferences")
          .select("id, membership_id")
          .in("membership_id", memberIds)
      : { data: [] };

    const memberPrefCount = new Map<string, number>();
    (preferences || []).forEach((p) => {
      memberPrefCount.set(
        p.membership_id,
        (memberPrefCount.get(p.membership_id) || 0) + 1,
      );
    });

    const { data: diagnostics } = memberIds.length
      ? await supabase
          .from("diagnostic_attempts")
          .select("membership_id, status, recommended_pathway")
          .in("membership_id", memberIds)
      : { data: [] };

    const memberDiagnosticMap = new Map<
      string,
      { status: string; recommended_pathway: string | null }
    >();
    (diagnostics || []).forEach((d) => {
      memberDiagnosticMap.set(d.membership_id, {
        status: d.status,
        recommended_pathway: d.recommended_pathway,
      });
    });

    // 10. Assemble Pod items
    const pods: PodItem[] = (podRows || []).map((p) => {
      const trackInfo = trackMap.get(p.cohort_track_id);
      const membersRaw = podMembersMap.get(p.id) || [];
      const mentor = podMentorMap.get(p.id) || null;

      const members = membersRaw.map((pm) => {
        const mRow = Array.isArray(pm.membership)
          ? pm.membership[0]
          : pm.membership;
        const profile = mRow?.profile
          ? Array.isArray(mRow.profile)
            ? mRow.profile[0]
            : mRow.profile
          : null;

        return {
          membershipId: pm.membership_id,
          userId: mRow?.user_id || "",
          fullName: profile?.full_name || "Student",
          displayName: profile?.display_name || null,
          avatarUrl: profile?.avatar_url || null,
          academicYear: mRow?.academic_year || 1,
          responsibility: pm.responsibility,
          startedAt: pm.started_at,
          status: pm.status,
        };
      });

      return {
        id: p.id,
        cohortId: p.cohort_id,
        cohortTrackId: p.cohort_track_id,
        trackId: trackInfo?.trackId || "",
        trackCode: trackInfo?.code || "GEN",
        trackName: trackInfo?.name || "General Track",
        name: p.name,
        charter: p.charter,
        capacity: p.capacity,
        status: p.status,
        activeMemberCount: members.length,
        createdAt: p.created_at,
        mentor,
        pendingMentorRequest: pendingMentorMap.get(p.id) || null,
        members,
      };
    });

    // 11. Count placements by track for KPIs and offerings
    const trackPlacedCounts = new Map<string, number>();
    for (const pl of activePlacementsMap.values()) {
      trackPlacedCounts.set(
        pl.cohortTrackId,
        (trackPlacedCounts.get(pl.cohortTrackId) || 0) + 1,
      );
    }

    (cohortTracks || []).forEach((ct) => {
      const trackObj = Array.isArray(ct.track) ? ct.track[0] : ct.track;
      if (trackObj) {
        const placed = trackPlacedCounts.get(ct.id) || 0;
        cohortTrackOptions.push({
          cohortTrackId: ct.id,
          trackId: trackObj.id,
          code: trackObj.code,
          name: trackObj.name,
          capacity: ct.capacity,
          placedCount: placed,
          status: ct.status,
        });
      }
    });

    // 12. Assemble Placement learners
    const learners: PlacementLearnerItem[] = (memberships || []).map((m) => {
      const profile = m.profile
        ? Array.isArray(m.profile)
          ? m.profile[0]
          : m.profile
        : null;
      const placement = activePlacementsMap.get(m.id);
      const trackInfo = placement
        ? trackMap.get(placement.cohortTrackId)
        : null;
      const podAssignment = memberToPodMap.get(m.id);
      const diag = memberDiagnosticMap.get(m.id);

      return {
        membershipId: m.id,
        userId: m.user_id,
        fullName: profile?.full_name || "Unknown Student",
        displayName: profile?.display_name || null,
        avatarUrl: profile?.avatar_url || null,
        academicYear: m.academic_year,
        membershipStatus: m.status,
        joinedAt: m.created_at,
        placedTrack:
          placement && trackInfo
            ? {
                placementId: placement.id,
                cohortTrackId: placement.cohortTrackId,
                trackId: trackInfo.trackId,
                trackCode: trackInfo.code,
                trackName: trackInfo.name,
                startedAt: placement.startedAt,
                decidedBy: placement.decidedBy,
                decisionReason: placement.decisionReason,
              }
            : null,
        assignedPod: podAssignment
          ? {
              podMembershipId: podAssignment.podMembershipId,
              podId: podAssignment.podId,
              podName: podAssignment.podName,
              responsibility: podAssignment.responsibility,
              mentorName:
                podMentorMap.get(podAssignment.podId)?.fullName || null,
            }
          : null,
        trialsCount: memberTrialCount.get(m.id) || 0,
        preferencesCount: memberPrefCount.get(m.id) || 0,
        diagnosticStatus: diag?.status || null,
        recommendedPathway: diag?.recommended_pathway || null,
      };
    });

    // 13. KPI Strip aggregation
    const activeLearners = learners.filter(
      (l) => l.membershipStatus === "active",
    );
    const unplacedLearners = activeLearners.filter(
      (l) => !l.placedTrack,
    ).length;
    const placedByTrack: Record<
      string,
      { trackCode: string; trackName: string; count: number }
    > = {};

    cohortTrackOptions.forEach((cto) => {
      placedByTrack[cto.cohortTrackId] = {
        trackCode: cto.code,
        trackName: cto.name,
        count: cto.placedCount,
      };
    });

    // 14. Query available staff for mentor selection (users who hold staff profile)
    const { data: staffProfiles } = await supabase
      .from("profiles")
      .select("id, full_name, display_name")
      .order("full_name", { ascending: true })
      .limit(100);

    const availableMentors = (staffProfiles || []).map((sp) => ({
      userId: sp.id,
      fullName: sp.full_name,
      displayName: sp.display_name,
    }));

    return {
      cohortId: targetCohortId,
      cohortCode: cohortRow.code,
      cohortName: cohortRow.name,
      programmeDay,
      isTransferWindowOpen: programmeDay === null || programmeDay <= 49,
      canCallerPlace: true,
      kpis: {
        totalActiveLearners: activeLearners.length,
        unplacedLearners,
        placedByTrack,
        activePodsCount: pods.filter((p) => p.status === "active").length,
      },
      tracks: cohortTrackOptions,
      pods,
      learners,
      availableMentors,
    };
  } catch (error) {
    console.error("[getWorkPlacementsDesk] Fatal error:", error);
    return null;
  }
}
