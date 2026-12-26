"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import {
  canManagePlacements,
  hasGlobalAdmin,
} from "@/features/administration/utils/admin-authorization";
import type {
  CreatePodInput,
  AssignPodInput,
  AssignPodMentorInput,
  MentorshipActionResult,
} from "../types/pods";

/**
 * Server Action: Create a new Pod within a designated Cohort Track.
 *
 * Enforces:
 * - Scoped RBAC: Platform Admin, Governance, Curriculum Lead, or Track Lead.
 * - RLS policy: `pods: track leads manage pods`.
 * - Executes through caller's session client via `@/lib/supabase/server`.
 */
export async function createPod(
  input: CreatePodInput,
): Promise<MentorshipActionResult> {
  const { cohortId, cohortTrackId, name, charter, capacity } = input;

  if (!name || name.trim().length === 0 || name.length > 120) {
    return {
      success: false,
      fieldErrors: { name: "Pod name must be between 1 and 120 characters." },
      error: "Pod name must be between 1 and 120 characters.",
    };
  }

  if (capacity !== undefined && capacity !== null && capacity <= 0) {
    return {
      success: false,
      fieldErrors: { capacity: "Pod capacity must be greater than 0." },
      error: "Pod capacity must be greater than 0.",
    };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Authentication required." };
    }

    const authResult = await getUserAuthorization(supabase, user.id);
    if (!canManagePlacements(authResult, cohortId)) {
      return {
        success: false,
        error: "Unauthorized: only authorized placement staff can create pods.",
      };
    }

    const { data: newPod, error: insertError } = await supabase
      .from("pods")
      .insert({
        cohort_id: cohortId,
        cohort_track_id: cohortTrackId,
        name: name.trim(),
        charter: charter?.trim() || null,
        capacity: capacity ?? null,
        status: "active",
        created_by: user.id,
      })
      .select("id")
      .single();

    if (insertError) {
      if (insertError.code === "23505") {
        return {
          success: false,
          error: `A pod named "${name.trim()}" already exists in this cohort.`,
        };
      }
      return {
        success: false,
        error: insertError.message || "Failed to create pod.",
      };
    }

    revalidatePath("/work/placements");
    return { success: true, id: newPod.id };
  } catch (err) {
    console.error("[createPod] Action failed:", err);
    return { success: false, error: "An unexpected error occurred." };
  }
}

/**
 * Server Action: Assign or Transfer a Student to a Pod.
 *
 * Enforces:
 * - Single Primary Track Rule: Member must hold active placement in the same track as the pod.
 * - Pod capacity & status guards via public.assign_pod() database RPC.
 * - Idempotency and atomic previous membership termination with audit log.
 */
export async function assignStudentToPod(
  input: AssignPodInput,
): Promise<MentorshipActionResult> {
  const { membershipId, podId, reason, responsibility } = input;

  if (!reason || reason.trim().length === 0 || reason.length > 2000) {
    return {
      success: false,
      fieldErrors: {
        reason: "Assignment reason between 1 and 2000 characters is required.",
      },
      error: "Assignment reason between 1 and 2000 characters is required.",
    };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Authentication required." };
    }

    // Call database command RPC public.assign_pod
    const { data: podMembershipId, error: rpcError } = await supabase.rpc(
      "assign_pod",
      {
        p_membership_id: membershipId,
        p_pod_id: podId,
        p_reason: reason.trim(),
        p_responsibility: responsibility?.trim() || undefined,
      },
    );

    if (rpcError) {
      return {
        success: false,
        error: rpcError.message || "Failed to assign learner to pod.",
      };
    }

    revalidatePath("/work/placements");
    return { success: true, id: podMembershipId };
  } catch (err) {
    console.error("[assignStudentToPod] Action failed:", err);
    return { success: false, error: "An unexpected error occurred." };
  }
}

/**
 * Server Action: Request a Pod Mentor Grant (MEN role with pod scope).
 *
 * Enforces PostgreSQL RBAC and Separation of Duties:
 * - Global Governance / Platform Admin callers invoke `public.request_role_grant(...)` directly
 *   (creates a `pending_approval` grant in `public.role_grants` for independent Governance approval).
 * - Track Lead / Curriculum Lead callers invoke `public.submit_approval_request(...)` (F38),
 *   routing a formal Pod Mentor Assignment request to Governance with full audit logging.
 */
export async function assignPodMentor(
  input: AssignPodMentorInput,
): Promise<MentorshipActionResult> {
  const { podId, cohortId, userId, reason, validUntil } = input;

  const trimmedReason = reason?.trim() || "";
  if (trimmedReason.length === 0 || trimmedReason.length > 2000) {
    return {
      success: false,
      fieldErrors: {
        reason: "Grant reason between 1 and 2000 characters is required.",
      },
      error: "Grant reason between 1 and 2000 characters is required.",
    };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Authentication required." };
    }

    const authResult = await getUserAuthorization(supabase, user.id);
    if (!canManagePlacements(authResult, cohortId)) {
      return {
        success: false,
        error:
          "Unauthorized: only authorized placement staff can request pod mentors.",
      };
    }

    // Path A: Global Governance / Platform Admin can directly call public.request_role_grant
    if (hasGlobalAdmin(authResult)) {
      const { data: grantId, error: rpcError } = await supabase.rpc(
        "request_role_grant",
        {
          p_user_id: userId,
          p_role: "mentor",
          p_scope_type: "pod",
          p_scope_id: podId,
          p_reason: trimmedReason,
          p_valid_until: validUntil || undefined,
          p_is_senior: false,
        },
      );

      if (rpcError) {
        return {
          success: false,
          error: rpcError.message || "Failed to request pod mentor grant.",
        };
      }

      revalidatePath("/work/placements");
      revalidatePath("/settings/roles");
      return {
        success: true,
        id: grantId,
        message:
          "Pod mentor role grant request submitted to Governance for approval.",
      };
    }

    // Path B: Track Lead / Curriculum Lead submit a formal Governance approval request via F38 RPC
    const [{ data: podRow }, { data: mentorProfile }] = await Promise.all([
      supabase.from("pods").select("id, name").eq("id", podId).maybeSingle(),
      supabase
        .from("profiles")
        .select("id, full_name, display_name")
        .eq("id", userId)
        .maybeSingle(),
    ]);

    const podName = podRow?.name || "Pod";
    const mentorName =
      mentorProfile?.full_name ||
      mentorProfile?.display_name ||
      "Selected Mentor";
    const requestTitle =
      `Pod Mentor Assignment: ${mentorName} → ${podName}`.slice(0, 200);

    const { data: approvalId, error: approvalError } = await supabase.rpc(
      "submit_approval_request",
      {
        p_kind: "policy_exception",
        p_title: requestTitle,
        p_summary: trimmedReason.slice(0, 1000),
        p_cohort_id: cohortId,
        p_subject_table: "pods",
        p_subject_id: podId,
        p_payload: {
          requestType: "pod_mentor_assignment",
          podId,
          podName,
          cohortId,
          mentorUserId: userId,
          mentorName,
          requestedRole: "mentor",
          requestedScopeType: "pod",
          validUntil: validUntil ?? null,
          reason: trimmedReason,
        },
      },
    );

    if (approvalError) {
      return {
        success: false,
        error:
          approvalError.message ||
          "Failed to submit pod mentor request to Governance.",
      };
    }

    revalidatePath("/work/placements");
    revalidatePath("/approvals");
    return {
      success: true,
      id: approvalId,
      message: `Mentor assignment request for ${mentorName} sent to Governance for approval.`,
    };
  } catch (err) {
    console.error("[assignPodMentor] Action failed:", err);
    return { success: false, error: "An unexpected error occurred." };
  }
}
