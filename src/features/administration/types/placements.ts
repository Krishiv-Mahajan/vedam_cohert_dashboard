/**
 * F08 — Track Selection & Pod Formation: Integration Contracts & Domain Types
 *
 * Owned Scope Boundary (Krishiv — Modules 02 & 10):
 * - Staff-facing placement desk (W02)
 * - Authoritative track placement and transfer actions
 * - Database atomic capacity guards and row locks
 * - Day 49 transfer cutoff enforcement with governance override
 * - Immutable placement ledger history and audit events
 *
 * Arya's Scope Boundary (Modules 01, 03, 04, 09) — Preserved & Not Mutated:
 * - Student track discovery demonstrations
 * - Station trials submission (`track_trials`)
 * - Student track preferences submission (`track_preferences`)
 * - Pod formation & mentor pairing (`pods`, `pod_memberships`)
 * - Student-facing pod collaboration workflows
 *
 * Explicit Integration Contracts:
 * 1. PLACEMENT CANDIDATE CONTRACT (Arya -> Krishiv):
 *    - `public.track_trials`: Station trials submitted by student (evidence URL, notes).
 *    - `public.track_preferences`: Student's 1-4 ranked track choices.
 *    - `public.diagnostic_attempts`: Baseline diagnostic assessment (recommended pathway).
 *    Krishiv's placement desk consumes these as readiness signals to assist staff leads
 *    without mutating student trials or preference submissions.
 *
 * 2. AUTHORITATIVE PLACEMENT SIGNAL (Krishiv -> Arya / Downstream):
 *    - `public.track_placements`: Row created with `status = 'active'`, `decided_by`, `decision_reason`.
 *    - Audit event: `placement.track.assigned`.
 *    Downstream learning systems (missions, roadmap) read the student's active placement row
 *    to deliver track-specific sessions (F05/F06).
 *
 * 3. TRANSFER SIGNAL & POD UNASSIGNMENT (Krishiv -> Arya / Pod Formation):
 *    - Former placement row in `public.track_placements` is marked `status = 'ended'` with timestamp & reason.
 *    - Former `public.pod_memberships` in the previous track are atomically marked `status = 'ended'`.
 *    - New `public.track_placements` row is activated with `previous_placement_id` linking history.
 *    - Audit event: `placement.track.transferred`.
 *    Arya's pod formation system receives a clear unassignment signal (the student is no longer
 *    locked in an old track pod and can be formed into a new mixed-year pod in their target track).
 */

import type { Database } from "@/types/database";
import type { UserAuthorizationResult } from "@/features/identity/queries/get-user-authorization";
import type { CohortTrackStatus } from "./cohorts";

export type MembershipStatus = Database["public"]["Enums"]["membership_status"];
export type PlacementStatus = Database["public"]["Enums"]["placement_status"];
export type { CohortTrackStatus };

export type PlacementStatusCategory =
  | "eligible" // Active member, prerequisite/trials/diagnostic ready, awaiting track placement
  | "awaiting_review" // Active member, trial or diagnostic pending assessment
  | "placed" // Active member, currently placed in primary track
  | "ineligible" // Inactive member (paused, withdrawn, graduated, exited)
  | "blocked_capacity" // Target track is at maximum capacity
  | "blocked_prerequisites"; // Has not submitted trials or diagnostics

export interface PlacementCandidateCurrentTrack {
  id: string; // track_placement.id
  cohortTrackId: string;
  trackId: string;
  trackCode: string;
  trackName: string;
  status: "active";
  readinessSummary: string | null;
  decisionReason: string;
  decidedBy: string;
  decidedByName: string | null;
  startedAt: string;
}

export interface PlacementCandidateHistoryItem {
  id: string;
  cohortTrackId: string;
  trackId: string;
  trackCode: string;
  trackName: string;
  status: "ended";
  readinessSummary: string | null;
  decisionReason: string;
  decidedBy: string;
  decidedByName: string | null;
  startedAt: string;
  endedAt: string;
  endReason: string;
}

export interface CandidateTrackTrial {
  id: string;
  trackId: string;
  trackCode: string;
  trackName: string;
  evidenceUrl: string | null;
  notes: string | null;
  submittedAt: string;
}

export interface CandidateTrackPreference {
  id: string;
  trackId: string;
  trackCode: string;
  trackName: string;
  preferenceRank: number; // 1 to 4
}

export interface CandidateDiagnosticSignal {
  id: string;
  status: "draft" | "submitted" | "assessed";
  recommendedPathway: "foundation" | "accelerated" | null;
  feedback: string | null;
  assessedAt: string | null;
}

export interface PlacementCandidateItem {
  membershipId: string;
  userId: string;
  fullName: string;
  displayName: string | null;
  academicYear: number;
  membershipStatus: MembershipStatus;
  joinedAt: string;
  currentPlacement: PlacementCandidateCurrentTrack | null;
  placementHistory: PlacementCandidateHistoryItem[];
  trials: CandidateTrackTrial[];
  preferences: CandidateTrackPreference[];
  diagnostic: CandidateDiagnosticSignal | null;
  statusCategory: PlacementStatusCategory;
  statusExplanation: string;
  isEligibleForPlacement: boolean;
  isEligibleForTransfer: boolean;
  transferBlockReason: string | null;
}

export interface CohortTrackOffering {
  id: string; // cohort_tracks.id
  trackId: string;
  code: string;
  name: string;
  summary: string | null;
  status: CohortTrackStatus;
  capacity: number | null;
  placedCount: number;
  remainingSeats: number | null;
  isAtCapacity: boolean;
}

export interface CohortPlacementDeskData {
  cohortId: string;
  cohortCode: string;
  cohortName: string;
  programmeDay: number | null;
  transferCutoffDay: number; // 49
  placementTargetDay: number; // 35
  isTransferWindowOpen: boolean;
  isLateTransferGovernanceOnly: boolean;
  isCallerGovernance: boolean;
  canCallerPlace: boolean;
  tracks: CohortTrackOffering[];
  candidates: PlacementCandidateItem[];
  summary: {
    totalMembers: number;
    placedCount: number;
    awaitingPlacementCount: number;
    awaitingReviewCount: number;
    ineligibleCount: number;
    transferredCount: number;
  };
}

export interface PlaceStudentInput {
  membershipId: string;
  cohortTrackId: string;
  reason: string;
  readinessSummary?: string | null;
}

export interface TransferStudentInput {
  membershipId: string;
  targetCohortTrackId: string;
  reason: string;
  readinessSummary?: string | null;
}

export interface PlacementActionResult {
  success: boolean;
  placementId?: string;
  error?: string;
  fieldErrors?: Record<string, string>;
}

// ---------------------------------------------------------------------------
// Strict Input Validators (Field Allowlisting)
// ---------------------------------------------------------------------------

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function validatePlaceStudentInput(input: unknown): {
  valid: boolean;
  data?: PlaceStudentInput;
  error?: string;
  fieldErrors?: Record<string, string>;
} {
  const fieldErrors: Record<string, string> = {};

  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return {
      valid: false,
      error: "Invalid placement payload.",
      fieldErrors: { form: "Payload must be an object." },
    };
  }

  const raw = input as Record<string, unknown>;
  const ALLOWED_KEYS = new Set([
    "membershipId",
    "cohortTrackId",
    "reason",
    "readinessSummary",
  ]);

  for (const key of Object.keys(raw)) {
    if (!ALLOWED_KEYS.has(key)) {
      fieldErrors[key] = `Unexpected field '${key}' is not permitted.`;
    }
  }

  const membershipId =
    typeof raw.membershipId === "string" ? raw.membershipId.trim() : "";
  if (!membershipId || !UUID_REGEX.test(membershipId)) {
    fieldErrors.membershipId = "Valid membership UUID is required.";
  }

  const cohortTrackId =
    typeof raw.cohortTrackId === "string" ? raw.cohortTrackId.trim() : "";
  if (!cohortTrackId || !UUID_REGEX.test(cohortTrackId)) {
    fieldErrors.cohortTrackId = "Valid cohort track offering UUID is required.";
  }

  const reason = typeof raw.reason === "string" ? raw.reason.trim() : "";
  if (!reason || reason.length < 1 || reason.length > 2000) {
    fieldErrors.reason =
      "Placement decision reason must be between 1 and 2000 characters.";
  }

  const readinessSummary =
    typeof raw.readinessSummary === "string"
      ? raw.readinessSummary.trim()
      : raw.readinessSummary === null || raw.readinessSummary === undefined
        ? null
        : "";

  if (
    readinessSummary !== null &&
    (typeof raw.readinessSummary !== "string" || readinessSummary.length > 5000)
  ) {
    fieldErrors.readinessSummary =
      "Readiness summary must not exceed 5000 characters.";
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {
      valid: false,
      error: "Validation failed for placement input.",
      fieldErrors,
    };
  }

  return {
    valid: true,
    data: {
      membershipId,
      cohortTrackId,
      reason,
      readinessSummary: readinessSummary || null,
    },
  };
}

export function validateTransferStudentInput(input: unknown): {
  valid: boolean;
  data?: TransferStudentInput;
  error?: string;
  fieldErrors?: Record<string, string>;
} {
  const fieldErrors: Record<string, string> = {};

  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return {
      valid: false,
      error: "Invalid transfer payload.",
      fieldErrors: { form: "Payload must be an object." },
    };
  }

  const raw = input as Record<string, unknown>;
  const ALLOWED_KEYS = new Set([
    "membershipId",
    "targetCohortTrackId",
    "reason",
    "readinessSummary",
  ]);

  for (const key of Object.keys(raw)) {
    if (!ALLOWED_KEYS.has(key)) {
      fieldErrors[key] = `Unexpected field '${key}' is not permitted.`;
    }
  }

  const membershipId =
    typeof raw.membershipId === "string" ? raw.membershipId.trim() : "";
  if (!membershipId || !UUID_REGEX.test(membershipId)) {
    fieldErrors.membershipId = "Valid membership UUID is required.";
  }

  const targetCohortTrackId =
    typeof raw.targetCohortTrackId === "string"
      ? raw.targetCohortTrackId.trim()
      : "";
  if (!targetCohortTrackId || !UUID_REGEX.test(targetCohortTrackId)) {
    fieldErrors.targetCohortTrackId =
      "Valid target cohort track offering UUID is required.";
  }

  const reason = typeof raw.reason === "string" ? raw.reason.trim() : "";
  if (!reason || reason.length < 1 || reason.length > 2000) {
    fieldErrors.reason =
      "Transfer decision reason must be between 1 and 2000 characters.";
  }

  const readinessSummary =
    typeof raw.readinessSummary === "string"
      ? raw.readinessSummary.trim()
      : raw.readinessSummary === null || raw.readinessSummary === undefined
        ? null
        : "";

  if (
    readinessSummary !== null &&
    (typeof raw.readinessSummary !== "string" || readinessSummary.length > 5000)
  ) {
    fieldErrors.readinessSummary =
      "Readiness summary must not exceed 5000 characters.";
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {
      valid: false,
      error: "Validation failed for transfer input.",
      fieldErrors,
    };
  }

  return {
    valid: true,
    data: {
      membershipId,
      targetCohortTrackId,
      reason,
      readinessSummary: readinessSummary || null,
    },
  };
}

// ---------------------------------------------------------------------------
// Authorization Helpers
// ---------------------------------------------------------------------------

export function canAccessPlacementDesk(
  auth: UserAuthorizationResult,
  cohortId?: string,
  cohortTracks?: Array<{ id: string; trackId?: string; track_id?: string }>,
): boolean {
  if (!auth.isAuthorized || !auth.isStaff) return false;

  const roles = auth.activeRoles || [];
  if (
    roles.some(
      (r) =>
        (r.role === "platform_admin" || r.role === "governance") &&
        r.scope_type === "global",
    )
  ) {
    return true;
  }

  return roles.some((r) => {
    if (r.role === "platform_admin" || r.role === "governance") {
      return (
        r.scope_type === "global" ||
        (r.scope_type === "cohort" && (!cohortId || r.scope_id === cohortId))
      );
    }
    if (r.role === "curriculum_lead") {
      return (
        r.scope_type === "global" ||
        (r.scope_type === "cohort" && (!cohortId || r.scope_id === cohortId))
      );
    }
    if (r.role === "track_lead") {
      if (r.scope_type === "global") return true;
      if (r.scope_type === "cohort")
        return !cohortId || r.scope_id === cohortId;
      if (!cohortId) return true; // General access check for navigation
      // Scoped track lead: verify this cohort offers the track or cohort_track
      if (cohortTracks && cohortTracks.length > 0) {
        if (r.scope_type === "track") {
          return cohortTracks.some(
            (ct) => (ct.trackId ?? ct.track_id) === r.scope_id,
          );
        }
        if (r.scope_type === "cohort_track") {
          return cohortTracks.some((ct) => ct.id === r.scope_id);
        }
      }
      return false;
    }
    return false;
  });
}

export function canDecideTrackPlacement(
  auth: UserAuthorizationResult,
  cohortId: string,
  cohortTrackId?: string,
  trackId?: string,
): { permitted: boolean; reason?: string } {
  if (!auth.isAuthorized || !auth.isStaff) {
    return {
      permitted: false,
      reason: "Authentication and staff authorization required.",
    };
  }

  const roles = auth.activeRoles || [];
  if (
    roles.some(
      (r) =>
        (r.role === "platform_admin" || r.role === "governance") &&
        r.scope_type === "global",
    )
  ) {
    return { permitted: true };
  }

  const hasGovernanceOrCurriculum = roles.some(
    (r) =>
      (r.role === "platform_admin" ||
        r.role === "governance" ||
        r.role === "curriculum_lead") &&
      (r.scope_type === "global" ||
        (r.scope_type === "cohort" && r.scope_id === cohortId)),
  );

  if (hasGovernanceOrCurriculum) {
    return { permitted: true };
  }

  const hasMatchingTrackLead = roles.some((r) => {
    if (r.role !== "track_lead") return false;
    if (r.scope_type === "global") return true;
    if (r.scope_type === "cohort" && r.scope_id === cohortId) return true;
    if (
      r.scope_type === "cohort_track" &&
      cohortTrackId &&
      r.scope_id === cohortTrackId
    ) {
      return true;
    }
    if (r.scope_type === "track" && trackId && r.scope_id === trackId) {
      return true;
    }
    return false;
  });

  if (hasMatchingTrackLead) {
    return { permitted: true };
  }

  return {
    permitted: false,
    reason:
      "Unauthorized: placing into this track requires governance, curriculum_lead, or the track's track_lead role.",
  };
}

export function canDecideTrackTransfer(
  auth: UserAuthorizationResult,
  cohortId: string,
  programmeDay: number | null,
  targetCohortTrackId?: string,
  targetTrackId?: string,
): { permitted: boolean; reason?: string } {
  if (!auth.isAuthorized || !auth.isStaff) {
    return {
      permitted: false,
      reason: "Authentication and staff authorization required.",
    };
  }

  const roles = auth.activeRoles || [];
  const isGovernance = roles.some(
    (r) =>
      (r.role === "platform_admin" || r.role === "governance") &&
      (r.scope_type === "global" ||
        (r.scope_type === "cohort" && r.scope_id === cohortId)),
  );

  // Day 49 Transfer Cutoff Enforcement
  if (programmeDay !== null && programmeDay > 49) {
    if (!isGovernance) {
      return {
        permitted: false,
        reason:
          "The supported transfer window closed on day 49; governance approval is required for late transfers.",
      };
    }
    return { permitted: true };
  }

  // Inside Day 49 transfer window: governance, curriculum_lead, or target track_lead
  return canDecideTrackPlacement(
    auth,
    cohortId,
    targetCohortTrackId,
    targetTrackId,
  );
}
