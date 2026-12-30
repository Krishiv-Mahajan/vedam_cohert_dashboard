import { createClient } from "@/lib/supabase/server";
import type {
  StudentPodWorkspaceData,
  PodPeerItem,
  PodOfficeHourItem,
  PodBlockerItem,
  BlockerUpdateItem,
} from "../types/blockers";

/**
 * Fetches the logged-in student's Pod Workspace & Blocker Tracker data (F09 / S07).
 * Strictly executes via caller's authenticated session client (`@/lib/supabase/server`).
 * Exposes ONLY public profile fields of fellow pod peers (IA03).
 */
export async function getStudentPodWorkspace(): Promise<StudentPodWorkspaceData | null> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) return null;

    // 1. Resolve student's active (or paused) cohort membership
    const { data: membership } = await supabase
      .from("cohort_memberships")
      .select(
        `
        id,
        cohort_id,
        status,
        cohort:cohorts ( id, code, name )
      `,
      )
      .eq("user_id", user.id)
      .in("status", ["active", "paused"])
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!membership) return null;

    const cohortObj = Array.isArray(membership.cohort)
      ? membership.cohort[0]
      : membership.cohort;

    // 2. Active primary track placement
    const { data: placement } = await supabase
      .from("track_placements")
      .select(
        `
        id,
        cohort_track:cohort_tracks (
          id,
          track:tracks ( id, code, name )
        )
      `,
      )
      .eq("membership_id", membership.id)
      .eq("status", "active")
      .maybeSingle();

    const ctObj = placement?.cohort_track
      ? Array.isArray(placement.cohort_track)
        ? placement.cohort_track[0]
        : placement.cohort_track
      : null;
    const placedTrackObj = ctObj?.track
      ? Array.isArray(ctObj.track)
        ? ctObj.track[0]
        : ctObj.track
      : null;

    // 3. Active pod membership
    const { data: podMembership } = await supabase
      .from("pod_memberships")
      .select("id, pod_id")
      .eq("membership_id", membership.id)
      .eq("status", "active")
      .maybeSingle();

    if (!podMembership) {
      return {
        userId: user.id,
        membershipId: membership.id,
        cohortId: membership.cohort_id,
        cohortCode: cohortObj?.code || "C01",
        cohortName: cohortObj?.name || "Cohort",
        placedTrack: placedTrackObj
          ? {
              trackName: placedTrackObj.name,
              trackCode: placedTrackObj.code,
            }
          : null,
        pod: null,
        officeHours: [],
        blockers: [],
      };
    }

    // 4. Fetch pod details
    const { data: podRow } = await supabase
      .from("pods")
      .select(
        `
        id,
        name,
        charter,
        capacity,
        status,
        cohort_track:cohort_tracks (
          track:tracks ( code, name )
        )
      `,
      )
      .eq("id", podMembership.pod_id)
      .maybeSingle();

    if (!podRow) {
      return {
        userId: user.id,
        membershipId: membership.id,
        cohortId: membership.cohort_id,
        cohortCode: cohortObj?.code || "C01",
        cohortName: cohortObj?.name || "Cohort",
        placedTrack: placedTrackObj
          ? {
              trackName: placedTrackObj.name,
              trackCode: placedTrackObj.code,
            }
          : null,
        pod: null,
        officeHours: [],
        blockers: [],
      };
    }

    const podCt = Array.isArray(podRow.cohort_track)
      ? podRow.cohort_track[0]
      : podRow.cohort_track;
    const podTrack = podCt?.track
      ? Array.isArray(podCt.track)
        ? podCt.track[0]
        : podCt.track
      : null;

    // 5. Fetch fellow pod peers (public profile fields only) & blockers in parallel
    const now = new Date().toISOString();
    const [{ data: peerRows }, { data: mentorGrant }, { data: blockerRows }] =
      await Promise.all([
        supabase
          .from("pod_memberships")
          .select(
            `
          membership_id,
          responsibility,
          membership:cohort_memberships (
            id,
            user_id,
            academic_year,
            profile:profiles ( id, full_name, display_name, avatar_url )
          )
        `,
          )
          .eq("pod_id", podRow.id)
          .eq("status", "active"),
        supabase
          .from("role_grants")
          .select(
            `
          user_id,
          grantee:profiles!role_grants_user_id_fkey ( id, full_name, display_name, avatar_url )
        `,
          )
          .eq("role", "mentor")
          .eq("scope_type", "pod")
          .eq("scope_id", podRow.id)
          .eq("status", "active")
          .lte("valid_from", now)
          .or(`valid_until.is.null,valid_until.gt.${now}`)
          .limit(1)
          .maybeSingle(),
        supabase
          .from("blockers")
          .select(
            `
          id,
          pod_id,
          membership_id,
          title,
          description,
          status,
          owner_id,
          next_action,
          escalation_owner_id,
          escalated_at,
          learner_confirmed_at,
          closed_at,
          created_at,
          updated_at,
          membership:cohort_memberships (
            user_id,
            profile:profiles ( full_name, display_name )
          ),
          owner:profiles!blockers_owner_id_fkey ( full_name, display_name )
        `,
          )
          .eq("pod_id", podRow.id)
          .order("created_at", { ascending: false }),
      ]);

    const blockerIds = (blockerRows || []).map((b) => b.id);
    const { data: updateRows } = blockerIds.length
      ? await supabase
          .from("blocker_updates")
          .select(
            `
            id,
            blocker_id,
            author_id,
            body,
            created_at,
            author:profiles ( full_name, display_name )
          `,
          )
          .in("blocker_id", blockerIds)
          .order("created_at", { ascending: true })
      : { data: [] };

    const updatesByBlocker = new Map<string, BlockerUpdateItem[]>();
    (updateRows || []).forEach((u) => {
      const author = Array.isArray(u.author) ? u.author[0] : u.author;
      const list = updatesByBlocker.get(u.blocker_id) || [];
      list.push({
        id: u.id,
        blockerId: u.blocker_id,
        authorId: u.author_id,
        authorName: author?.full_name || author?.display_name || "Member",
        body: u.body,
        createdAt: u.created_at,
      });
      updatesByBlocker.set(u.blocker_id, list);
    });

    const peers: PodPeerItem[] = (peerRows || []).map((pr) => {
      const m = Array.isArray(pr.membership) ? pr.membership[0] : pr.membership;
      const profile = m?.profile
        ? Array.isArray(m.profile)
          ? m.profile[0]
          : m.profile
        : null;
      return {
        membershipId: pr.membership_id,
        userId: m?.user_id || "",
        fullName: profile?.full_name || "Student",
        displayName: profile?.display_name || null,
        avatarUrl: profile?.avatar_url || null,
        academicYear: m?.academic_year || 1,
        responsibility: pr.responsibility,
        trackName: podTrack?.name || null,
      };
    });

    const mentorGrantee = mentorGrant?.grantee
      ? Array.isArray(mentorGrant.grantee)
        ? mentorGrant.grantee[0]
        : mentorGrant.grantee
      : null;

    // 7. Fetch upcoming/scheduled pod office hours and caller's bookings
    const [{ data: officeHourRows }, { data: bookingRows }] = await Promise.all(
      [
        supabase
          .from("office_hours")
          .select(
            `
          id,
          pod_id,
          starts_at,
          ends_at,
          location,
          capacity,
          status,
          notes,
          host:profiles ( full_name, display_name )
        `,
          )
          .eq("pod_id", podRow.id)
          .order("starts_at", { ascending: true })
          .limit(12),
        supabase
          .from("office_hour_bookings")
          .select("office_hour_id, status, topic")
          .eq("membership_id", membership.id),
      ],
    );

    const bookingByOfficeHourId = new Map<
      string,
      { status: PodOfficeHourItem["myBookingStatus"]; topic: string | null }
    >();
    (bookingRows || []).forEach((bk) => {
      bookingByOfficeHourId.set(bk.office_hour_id, {
        status: bk.status,
        topic: bk.topic,
      });
    });

    const officeHours: PodOfficeHourItem[] = (officeHourRows || []).map(
      (oh) => {
        const host = Array.isArray(oh.host) ? oh.host[0] : oh.host;
        const booking = bookingByOfficeHourId.get(oh.id);
        return {
          id: oh.id,
          podId: oh.pod_id,
          hostName: host?.full_name || host?.display_name || "Pod Mentor",
          startsAt: oh.starts_at,
          endsAt: oh.ends_at,
          location: oh.location,
          capacity: oh.capacity,
          status: oh.status,
          notes: oh.notes,
          myBookingStatus: booking?.status ?? null,
          myBookingTopic: booking?.topic ?? null,
        };
      },
    );

    const blockers: PodBlockerItem[] = (blockerRows || []).map((b) => {
      const m = Array.isArray(b.membership) ? b.membership[0] : b.membership;
      const learnerProfile = m?.profile
        ? Array.isArray(m.profile)
          ? m.profile[0]
          : m.profile
        : null;
      const ownerProfile = Array.isArray(b.owner) ? b.owner[0] : b.owner;

      return {
        id: b.id,
        podId: b.pod_id,
        podName: podRow.name,
        membershipId: b.membership_id,
        learnerUserId: m?.user_id || "",
        learnerName:
          learnerProfile?.full_name ||
          learnerProfile?.display_name ||
          "Learner",
        title: b.title,
        description: b.description,
        status: b.status,
        ownerId: b.owner_id,
        ownerName:
          ownerProfile?.full_name || ownerProfile?.display_name || null,
        nextAction: b.next_action,
        escalationOwnerId: b.escalation_owner_id,
        escalatedAt: b.escalated_at,
        learnerConfirmedAt: b.learner_confirmed_at,
        closedAt: b.closed_at,
        createdAt: b.created_at,
        updatedAt: b.updated_at,
        updates: updatesByBlocker.get(b.id) || [],
      };
    });

    return {
      userId: user.id,
      membershipId: membership.id,
      cohortId: membership.cohort_id,
      cohortCode: cohortObj?.code || "C01",
      cohortName: cohortObj?.name || "Cohort",
      placedTrack: placedTrackObj
        ? {
            trackName: placedTrackObj.name,
            trackCode: placedTrackObj.code,
          }
        : null,
      pod: {
        id: podRow.id,
        name: podRow.name,
        charter: podRow.charter,
        capacity: podRow.capacity,
        status: podRow.status,
        trackName: podTrack?.name || "Track",
        trackCode: podTrack?.code || "GEN",
        mentor: mentorGrantee
          ? {
              userId: mentorGrant?.user_id || mentorGrantee.id,
              fullName: mentorGrantee.full_name || "Pod Mentor",
              displayName: mentorGrantee.display_name || null,
              avatarUrl: mentorGrantee.avatar_url || null,
            }
          : null,
        peers,
      },
      officeHours,
      blockers,
    };
  } catch (error) {
    console.error("[getStudentPodWorkspace] Error:", error);
    return null;
  }
}
