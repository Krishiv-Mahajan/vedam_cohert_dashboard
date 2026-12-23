import { createClient } from "@/lib/supabase/server";
import type {
  MentorPodBlockersData,
  PodBlockerItem,
  BlockerUpdateItem,
} from "../types/blockers";

/**
 * Fetches blockers for pods supervised by the authenticated Mentor / Staff user (F09).
 * RLS (`private.can_staff_pod(pod_id)`) strictly scopes returned pods and blockers.
 */
export async function getMentorPodBlockers(): Promise<MentorPodBlockersData | null> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) return null;

    // 1. Fetch all pods visible to this staff member via RLS
    const { data: podRows } = await supabase
      .from("pods")
      .select(
        `
        id,
        name,
        cohort_track:cohort_tracks (
          track:tracks ( name )
        )
      `,
      )
      .order("name", { ascending: true });

    const podIds = (podRows || []).map((p) => p.id);
    if (podIds.length === 0) {
      return { userId: user.id, pods: [], blockers: [] };
    }

    const [{ data: memberCounts }, { data: blockerRows }] = await Promise.all([
      supabase
        .from("pod_memberships")
        .select("pod_id")
        .in("pod_id", podIds)
        .eq("status", "active"),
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
        .in("pod_id", podIds)
        .order("created_at", { ascending: false }),
    ]);

    const countByPod = new Map<string, number>();
    (memberCounts || []).forEach((mc) => {
      countByPod.set(mc.pod_id, (countByPod.get(mc.pod_id) || 0) + 1);
    });

    const podNameMap = new Map<string, string>();
    const pods = (podRows || []).map((p) => {
      podNameMap.set(p.id, p.name);
      const ct = Array.isArray(p.cohort_track)
        ? p.cohort_track[0]
        : p.cohort_track;
      const tr = ct?.track
        ? Array.isArray(ct.track)
          ? ct.track[0]
          : ct.track
        : null;
      return {
        id: p.id,
        name: p.name,
        trackName: tr?.name || "Track",
        memberCount: countByPod.get(p.id) || 0,
      };
    });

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
        podName: podNameMap.get(b.pod_id) || "Pod",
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
      pods,
      blockers,
    };
  } catch (error) {
    console.error("[getMentorPodBlockers] Error:", error);
    return null;
  }
}
