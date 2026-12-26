/**
 * Module 04: Mentorship, Pods, and Track Placement Manager (F08 / W02)
 *
 * Types and Domain Interfaces.
 */

import type { Database } from "@/types/database";

export type PodStatus = Database["public"]["Enums"]["pod_status"];
export type PlacementStatus = Database["public"]["Enums"]["placement_status"];
export type MembershipStatus = Database["public"]["Enums"]["membership_status"];

export interface PodMentorGrant {
  grantId: string;
  userId: string;
  fullName: string;
  displayName: string | null;
  avatarUrl: string | null;
  validFrom: string;
  validUntil: string | null;
}

export interface PodMemberItem {
  membershipId: string;
  userId: string;
  fullName: string;
  displayName: string | null;
  avatarUrl: string | null;
  academicYear: number;
  responsibility: string | null;
  startedAt: string;
  status: PlacementStatus;
}

export interface PendingPodMentorRequest {
  requestId: string;
  source: "role_grant" | "approval_request";
  mentorUserId: string | null;
  mentorName: string;
  reason: string;
  requestedAt: string;
  status: string;
}

export interface PodItem {
  id: string;
  cohortId: string;
  cohortTrackId: string;
  trackId: string;
  trackCode: string;
  trackName: string;
  name: string;
  charter: string | null;
  capacity: number | null;
  status: PodStatus;
  activeMemberCount: number;
  createdAt: string;
  mentor: PodMentorGrant | null;
  pendingMentorRequest: PendingPodMentorRequest | null;
  members: PodMemberItem[];
}

export interface CohortPodTrackOption {
  cohortTrackId: string;
  trackId: string;
  code: string;
  name: string;
  capacity: number | null;
  placedCount: number;
  status: string;
}

export interface PlacementLearnerItem {
  membershipId: string;
  userId: string;
  fullName: string;
  displayName: string | null;
  avatarUrl: string | null;
  academicYear: number;
  membershipStatus: MembershipStatus;
  joinedAt: string;
  placedTrack: {
    placementId: string;
    cohortTrackId: string;
    trackId: string;
    trackCode: string;
    trackName: string;
    startedAt: string;
    decidedBy: string;
    decisionReason: string;
  } | null;
  assignedPod: {
    podMembershipId: string;
    podId: string;
    podName: string;
    responsibility: string | null;
    mentorName: string | null;
  } | null;
  trialsCount: number;
  preferencesCount: number;
  diagnosticStatus: string | null;
  recommendedPathway: string | null;
}

export interface WorkPlacementsDeskData {
  cohortId: string;
  cohortCode: string;
  cohortName: string;
  programmeDay: number | null;
  isTransferWindowOpen: boolean;
  canCallerPlace: boolean;
  kpis: {
    totalActiveLearners: number;
    unplacedLearners: number;
    placedByTrack: Record<
      string,
      { trackCode: string; trackName: string; count: number }
    >;
    activePodsCount: number;
  };
  tracks: CohortPodTrackOption[];
  pods: PodItem[];
  learners: PlacementLearnerItem[];
  availableMentors: Array<{
    userId: string;
    fullName: string;
    displayName: string | null;
  }>;
}

export interface CreatePodInput {
  cohortId: string;
  cohortTrackId: string;
  name: string;
  charter?: string | null;
  capacity?: number | null;
}

export interface AssignPodInput {
  membershipId: string;
  podId: string;
  reason: string;
  responsibility?: string | null;
}

export interface AssignPodMentorInput {
  podId: string;
  cohortId: string;
  userId: string;
  reason: string;
  validUntil?: string | null;
}

export interface MentorshipActionResult {
  success: boolean;
  id?: string;
  message?: string;
  error?: string;
  fieldErrors?: Record<string, string>;
}
