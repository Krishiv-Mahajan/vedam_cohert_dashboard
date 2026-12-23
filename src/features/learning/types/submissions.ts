/**
 * F07 Evidence Submission & Mentor Review Types
 *
 * Source: Vedam Feature Book (F07 Submit and review learning evidence),
 * Invariant IA04 (zero XP/VC writes from learning evidence acceptance).
 */

import type { Database } from "@/types/database";
import type { LearningSubmissionStatus } from "./roadmap";

export type { LearningSubmissionStatus };
export type SubmissionVersionStatus =
  Database["public"]["Enums"]["submission_version_status"];
export type LearningReviewDecision =
  Database["public"]["Enums"]["learning_review_decision"];

export interface SubmissionLink {
  label: string;
  url: string;
  kind?: "repository" | "pull_request" | "deployment" | "loom" | "other";
}

export interface LearningReviewItem {
  id: string;
  reviewerId: string;
  reviewerName: string;
  decision: LearningReviewDecision;
  feedback: string;
  createdAt: string;
}

export interface SubmissionVersionItem {
  id: string;
  versionNumber: number;
  missionVersionId: string | null;
  status: SubmissionVersionStatus;
  explanation: string | null;
  links: SubmissionLink[];
  testEvidence: string | null;
  evidencePaths: string[];
  includesPrivateRepository: boolean;
  submittedAt: string | null;
  createdAt: string;
  updatedAt: string;
  reviews: LearningReviewItem[];
}

export interface StudentMissionDetail {
  mission: {
    id: string;
    cohortId: string;
    code: string;
    dayNumber: number;
    title: string;
    objective: string | null;
    evidenceRequirements: string | null;
    starterUrl: string | null;
    deliberateFailureCase: string | null;
    estimatedMinutes: number | null;
    difficulty: Database["public"]["Enums"]["mission_difficulty"];
    kind: Database["public"]["Enums"]["mission_kind"];
    trackName: string | null;
    trackCode: string | null;
    publishedVersionId: string;
    publishedVersionNumber: number;
    prerequisites: {
      id: string;
      code: string;
      title: string;
      dayNumber: number;
      isAccepted: boolean;
    }[];
  };
  membership: {
    id: string;
    cohortId: string;
    status: Database["public"]["Enums"]["membership_status"];
    academicYear: number;
  };
  deadline: {
    standardDueDay: number;
    standardDueDate: string | null;
    extendedDueAt: string | null;
    visibleReason: string | null;
    isExtended: boolean;
  };
  submission: {
    id: string;
    status: LearningSubmissionStatus;
    currentVersionNumber: number | null;
    acceptedAt: string | null;
    versions: SubmissionVersionItem[];
    activeDraft: SubmissionVersionItem | null;
  } | null;
}

export interface MentorReviewQueueItem {
  submissionId: string;
  submissionVersionId: string;
  versionNumber: number;
  submittedAt: string;
  student: {
    membershipId: string;
    userId: string;
    fullName: string;
    displayName: string | null;
    avatarUrl: string | null;
    podName: string | null;
    trackName: string | null;
  };
  mission: {
    id: string;
    code: string;
    title: string;
    dayNumber: number;
    trackName: string | null;
  };
  explanation: string | null;
  links: SubmissionLink[];
  testEvidence: string | null;
  includesPrivateRepository: boolean;
}
