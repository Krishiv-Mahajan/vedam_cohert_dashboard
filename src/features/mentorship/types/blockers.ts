/**
 * Module 04: Feature F09 — Pod Workspace & Blocker Tracker (S07 / Mentor Triage)
 *
 * Domain types and state transition rules.
 */

import type { Database } from "@/types/database";

export type BlockerStatus = Database["public"]["Enums"]["blocker_status"];

export interface BlockerUpdateItem {
  id: string;
  blockerId: string;
  authorId: string;
  authorName: string;
  body: string;
  createdAt: string;
}

export interface PodBlockerItem {
  id: string;
  podId: string;
  podName: string;
  membershipId: string;
  learnerUserId: string;
  learnerName: string;
  title: string;
  description: string | null;
  status: BlockerStatus;
  ownerId: string | null;
  ownerName: string | null;
  nextAction: string | null;
  escalationOwnerId: string | null;
  escalatedAt: string | null;
  learnerConfirmedAt: string | null;
  closedAt: string | null;
  createdAt: string;
  updatedAt: string;
  updates: BlockerUpdateItem[];
}

export interface PodPeerItem {
  membershipId: string;
  userId: string;
  fullName: string;
  displayName: string | null;
  avatarUrl: string | null;
  academicYear: number;
  responsibility: string | null;
  trackName: string | null;
}

export interface PodOfficeHourItem {
  id: string;
  podId: string;
  hostName: string;
  startsAt: string;
  endsAt: string;
  location: string | null;
  capacity: number | null;
  status: Database["public"]["Enums"]["office_hour_status"];
  notes: string | null;
  myBookingStatus: Database["public"]["Enums"]["booking_status"] | null;
  myBookingTopic: string | null;
}

export interface StudentPodWorkspaceData {
  userId: string;
  membershipId: string;
  cohortId: string;
  cohortName: string;
  cohortCode: string;
  placedTrack: {
    trackName: string;
    trackCode: string;
  } | null;
  pod: {
    id: string;
    name: string;
    charter: string | null;
    capacity: number | null;
    status: Database["public"]["Enums"]["pod_status"];
    trackName: string;
    trackCode: string;
    mentor: {
      userId: string;
      fullName: string;
      displayName: string | null;
      avatarUrl: string | null;
    } | null;
    peers: PodPeerItem[];
  } | null;
  officeHours: PodOfficeHourItem[];
  blockers: PodBlockerItem[];
}

export interface MentorPodBlockersData {
  userId: string;
  pods: Array<{
    id: string;
    name: string;
    trackName: string;
    memberCount: number;
  }>;
  blockers: PodBlockerItem[];
}

export interface CreateBlockerInput {
  podId: string;
  membershipId: string;
  title: string;
  category?: string;
  severity?: string;
  description?: string;
  missionLink?: string;
}

export interface TriageBlockerInput {
  blockerId: string;
  status: "in_progress" | "resolved" | "escalated";
  nextAction?: string;
  note?: string;
}

export interface BlockerActionResult {
  success: boolean;
  id?: string;
  message?: string;
  error?: string;
}

/**
 * Validates allowed blocker state transitions per F09 & `private.guard_blocker()`.
 * - Learners can only confirm closure (`closed`) on their own non-closed blockers.
 * - Pod staff (mentors, track leads, curriculum leads, governance) can move blockers
 *   between `open`, `in_progress`, `resolved`, and `escalated`.
 */
export function canTransitionBlockerStatus(
  actor: "learner" | "staff",
  currentStatus: BlockerStatus,
  nextStatus: BlockerStatus,
): boolean {
  if (currentStatus === "closed") return false;
  if (actor === "learner") {
    return nextStatus === "closed";
  }
  return ["in_progress", "resolved", "escalated"].includes(nextStatus);
}
