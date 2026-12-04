"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import { canManageSupport } from "@/features/administration/utils/admin-authorization";
import type {
  SubmitSupportCaseInput,
  GrantAccommodationInput,
  SupportActionResult,
  SupportCaseStatus,
  CaseNoteVisibility,
} from "../types/support";

/**
 * Server Action: Student submits a confidential support or deadline-accommodation request (X03).
 * Creates metadata in `public.support_cases` and restricted content in `public.support_case_details`.
 */
export async function submitSupportCase(
  input: SubmitSupportCaseInput,
): Promise<SupportActionResult> {
  const summary = input.summary?.trim() || "";
  if (summary.length === 0 || summary.length > 300) {
    return {
      success: false,
      error: "Summary must be between 1 and 300 characters.",
    };
  }

  const detailsParts: string[] = [`Urgency: ${input.urgency}`];
  if (input.missionId) {
    detailsParts.push(`Requested Mission ID: ${input.missionId}`);
  }
  if (input.requestedExtensionDate) {
    detailsParts.push(
      `Requested Extension Date: ${input.requestedExtensionDate}`,
    );
  }
  if (input.description?.trim()) {
    detailsParts.push(input.description.trim());
  }
  const composedDescription = detailsParts.join("\n\n").slice(0, 20000);

  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Authentication required." };
    }

    const { data: createdCase, error: caseError } = await supabase
      .from("support_cases")
      .insert({
        requester_id: user.id,
        cohort_id: input.cohortId || null,
        membership_id: input.membershipId || null,
        kind: input.kind,
        status: "open",
      })
      .select("id")
      .single();

    if (caseError || !createdCase) {
      return {
        success: false,
        error: caseError?.message || "Failed to create support case.",
      };
    }

    const { error: detailsError } = await supabase
      .from("support_case_details")
      .insert({
        case_id: createdCase.id,
        summary,
        description: composedDescription || null,
        contact_preference:
          input.contactPreference?.trim().slice(0, 500) || null,
      });

    if (detailsError) {
      return {
        success: false,
        error: detailsError.message || "Failed to save case details.",
      };
    }

    revalidatePath("/support");
    revalidatePath("/work/support");
    return {
      success: true,
      id: createdCase.id,
      message:
        "Your confidential support request has been submitted safely to the Welfare & Support team.",
    };
  } catch (err) {
    console.error("[submitSupportCase] Error:", err);
    return { success: false, error: "An unexpected error occurred." };
  }
}

/**
 * Server Action: Student posts a requester-visible follow-up note on their own case.
 */
export async function postStudentSupportNote(
  caseId: string,
  body: string,
): Promise<SupportActionResult> {
  const trimmed = body?.trim() || "";
  if (trimmed.length === 0 || trimmed.length > 10000) {
    return {
      success: false,
      error: "Note must be between 1 and 10000 characters.",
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

    const { error: insertError } = await supabase
      .from("support_case_notes")
      .insert({
        case_id: caseId,
        author_id: user.id,
        visibility: "requester_visible",
        body: trimmed,
      });

    if (insertError) {
      return {
        success: false,
        error: insertError.message || "Failed to post message.",
      };
    }

    revalidatePath("/support");
    revalidatePath("/work/support");
    return { success: true, id: caseId, message: "Message added to case." };
  } catch (err) {
    console.error("[postStudentSupportNote] Error:", err);
    return { success: false, error: "An unexpected error occurred." };
  }
}

/**
 * Server Action: Student closes their own support case.
 */
export async function closeOwnSupportCase(
  caseId: string,
): Promise<SupportActionResult> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Authentication required." };
    }

    const { data: updated, error: updateError } = await supabase
      .from("support_cases")
      .update({
        status: "closed",
        closed_at: new Date().toISOString(),
      })
      .eq("id", caseId)
      .select("id")
      .maybeSingle();

    if (updateError) {
      return {
        success: false,
        error: updateError.message || "Failed to close case.",
      };
    }

    if (!updated) {
      return {
        success: false,
        error:
          "Support case not found or you do not have permission to close it.",
      };
    }

    revalidatePath("/support");
    revalidatePath("/work/support");
    return { success: true, id: updated.id, message: "Support case closed." };
  } catch (err) {
    console.error("[closeOwnSupportCase] Error:", err);
    return { success: false, error: "An unexpected error occurred." };
  }
}

/**
 * Server Action (W14): Welfare officer takes ownership / assigns a support case via `public.assign_support_case`.
 */
export async function assignSupportCaseAction(
  caseId: string,
  reason: string,
): Promise<SupportActionResult> {
  const trimmedReason = reason?.trim() || "Assigned for welfare review";
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Authentication required." };
    }

    const auth = await getUserAuthorization(supabase, user.id);
    if (!canManageSupport(auth)) {
      return {
        success: false,
        error:
          "Unauthorized: only authorized welfare/support officers can route support cases.",
      };
    }

    const { data: assignmentId, error: rpcError } = await supabase.rpc(
      "assign_support_case",
      {
        p_case_id: caseId,
        p_assignee_id: user.id,
        p_reason: trimmedReason.slice(0, 1000),
      },
    );

    if (rpcError) {
      return {
        success: false,
        error: rpcError.message || "Failed to assign support case.",
      };
    }

    revalidatePath("/work/support");
    revalidatePath("/support");
    return {
      success: true,
      id: assignmentId,
      message: "Case assigned to you. Confidential details are now unlocked.",
    };
  } catch (err) {
    console.error("[assignSupportCaseAction] Error:", err);
    return { success: false, error: "An unexpected error occurred." };
  }
}

/**
 * Server Action (W14): Welfare officer updates case status and safe outcome summary.
 */
export async function updateSupportCaseStatus(
  caseId: string,
  status: SupportCaseStatus,
  outcome?: string,
): Promise<SupportActionResult> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Authentication required." };
    }

    const auth = await getUserAuthorization(supabase, user.id);
    if (!canManageSupport(auth)) {
      return {
        success: false,
        error: "Unauthorized: W14 Support Desk access required.",
      };
    }

    const updatePayload: {
      status: SupportCaseStatus;
      outcome?: string | null;
      closed_at?: string | null;
    } = {
      status,
      closed_at: status === "closed" ? new Date().toISOString() : null,
    };

    if (outcome !== undefined) {
      updatePayload.outcome = outcome.trim().slice(0, 5000) || null;
    }

    const { data: updated, error: updateError } = await supabase
      .from("support_cases")
      .update(updatePayload)
      .eq("id", caseId)
      .select("id")
      .maybeSingle();

    if (updateError) {
      return {
        success: false,
        error: updateError.message || "Failed to update case status.",
      };
    }

    if (!updated) {
      return {
        success: false,
        error:
          "Support case not found or you are not assigned to update this case.",
      };
    }

    revalidatePath("/work/support");
    revalidatePath("/support");
    return {
      success: true,
      id: updated.id,
      message: `Case status updated to ${status.replace("_", " ")}.`,
    };
  } catch (err) {
    console.error("[updateSupportCaseStatus] Error:", err);
    return { success: false, error: "An unexpected error occurred." };
  }
}

/**
 * Server Action (W14): Welfare officer appends an internal (W14-only) or requester-visible note.
 */
export async function postWelfareCaseNote(
  caseId: string,
  body: string,
  visibility: CaseNoteVisibility,
): Promise<SupportActionResult> {
  const trimmed = body?.trim() || "";
  if (trimmed.length === 0 || trimmed.length > 10000) {
    return {
      success: false,
      error: "Note must be between 1 and 10000 characters.",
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

    const auth = await getUserAuthorization(supabase, user.id);
    if (!canManageSupport(auth)) {
      return {
        success: false,
        error: "Unauthorized: W14 Support Desk access required.",
      };
    }

    const { error: insertError } = await supabase
      .from("support_case_notes")
      .insert({
        case_id: caseId,
        author_id: user.id,
        visibility,
        body: trimmed,
      });

    if (insertError) {
      return {
        success: false,
        error: insertError.message || "Failed to append case note.",
      };
    }

    revalidatePath("/work/support");
    revalidatePath("/support");
    return {
      success: true,
      id: caseId,
      message:
        visibility === "internal"
          ? "Internal welfare note recorded (locked to W14)."
          : "Safe update shared with learner.",
    };
  } catch (err) {
    console.error("[postWelfareCaseNote] Error:", err);
    return { success: false, error: "An unexpected error occurred." };
  }
}

/**
 * Server Action (W14): Welfare officer grants a clean `public.deadline_extensions` accommodation.
 * Uses `public.grant_deadline_extension` RPC — exposes ONLY `visible_reason` and `extended_due_at`
 * to learning pages; confidential case notes are never copied.
 */
export async function grantSupportAccommodation(
  input: GrantAccommodationInput,
): Promise<SupportActionResult> {
  const visibleReason = input.visibleReason?.trim() || "Approved extension";
  if (visibleReason.length > 300) {
    return {
      success: false,
      error: "Visible reason must not exceed 300 characters.",
    };
  }

  if (!input.extendedDueAt) {
    return { success: false, error: "Adjusted due date is required." };
  }

  const parsedDueTimestamp = Date.parse(input.extendedDueAt);
  if (Number.isNaN(parsedDueTimestamp)) {
    return {
      success: false,
      error: "Please provide a valid adjusted due date.",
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

    const auth = await getUserAuthorization(supabase, user.id);
    if (!canManageSupport(auth)) {
      return {
        success: false,
        error: "Unauthorized: W14 Support Desk access required.",
      };
    }

    const { data: extId, error: rpcError } = await supabase.rpc(
      "grant_deadline_extension",
      {
        p_membership_id: input.membershipId,
        p_mission_id: input.missionId,
        p_extended_due_at: new Date(parsedDueTimestamp).toISOString(),
        p_support_case_id: input.caseId,
        p_visible_reason: visibleReason,
      },
    );

    if (rpcError) {
      return {
        success: false,
        error: rpcError.message || "Failed to grant deadline extension.",
      };
    }

    revalidatePath("/work/support");
    revalidatePath("/support");
    return {
      success: true,
      id: extId,
      message:
        "Deadline accommodation granted. Only the clean visible reason and adjusted due date are exposed on learning pages.",
    };
  } catch (err) {
    console.error("[grantSupportAccommodation] Error:", err);
    return { success: false, error: "An unexpected error occurred." };
  }
}
