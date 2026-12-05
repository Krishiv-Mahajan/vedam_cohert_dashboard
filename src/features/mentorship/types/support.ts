/**
 * Module 04: Feature F10 — Confidential Support & Accommodations (X03 & W14)
 *
 * Domain types and privacy-safe interfaces.
 */

import type { Database } from "@/types/database";

export type SupportCaseKind = Database["public"]["Enums"]["support_case_kind"];
export type SupportCaseStatus =
  Database["public"]["Enums"]["support_case_status"];
export type CaseNoteVisibility =
  Database["public"]["Enums"]["case_note_visibility"];

export interface SupportCaseNoteItem {
  id: string;
  caseId: string;
  authorId: string;
  authorName: string;
  visibility: CaseNoteVisibility;
  body: string;
  createdAt: string;
}

export interface SupportCaseItem {
  id: string;
  requesterId: string;
  requesterName: string;
  cohortId: string | null;
  membershipId: string | null;
  kind: SupportCaseKind;
  status: SupportCaseStatus;
  outcome: string | null;
  closedAt: string | null;
  createdAt: string;
  updatedAt: string;
  /** Content is null if the caller is a router who has not been explicitly assigned the case */
  details: {
    summary: string;
    description: string | null;
    contactPreference: string | null;
  } | null;
  activeAssignee: {
    assigneeId: string;
    assigneeName: string;
    assignedAt: string;
  } | null;
  notes: SupportCaseNoteItem[];
}

export interface MissionOption {
  id: string;
  code: string;
  title: string;
}

export interface StudentSupportPortalData {
  userId: string;
  membershipId: string | null;
  cohortId: string | null;
  cohortName: string | null;
  cases: SupportCaseItem[];
  missions: MissionOption[];
}

export interface SupportDeskData {
  userId: string;
  cases: SupportCaseItem[];
  missions: MissionOption[];
}

export interface SubmitSupportCaseInput {
  kind: SupportCaseKind;
  urgency: "Standard" | "Urgent" | "Critical";
  summary: string;
  description: string;
  contactPreference?: string;
  missionId?: string;
  requestedExtensionDate?: string;
  cohortId?: string | null;
  membershipId?: string | null;
}

export interface GrantAccommodationInput {
  caseId: string;
  membershipId: string;
  missionId: string;
  extendedDueAt: string;
  visibleReason: string;
}

export interface SupportActionResult {
  success: boolean;
  id?: string;
  message?: string;
  error?: string;
}
