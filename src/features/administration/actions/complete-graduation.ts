"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import { canAccessCohortAdmin } from "../utils/admin-authorization";
import {
  completeGraduationSchema,
  type CompleteGraduationInput,
  type CompleteGraduationResult,
} from "@/features/portfolio/types/alumni";

export async function completeGraduation(
  input: CompleteGraduationInput,
  cohortId?: string,
): Promise<CompleteGraduationResult> {
  try {
    const validated = completeGraduationSchema.safeParse(input);

    if (!validated.success) {
      return {
        success: false,
        error:
          validated.error.issues[0]?.message ||
          "Validation failed for graduation input.",
      };
    }

    const supabase = await createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return {
        success: false,
        error: "Authentication required to complete graduation.",
      };
    }

    // Pre-check membership, separation of duties, and cohort authority
    const { data: membership, error: memberError } = await supabase
      .from("cohort_memberships")
      .select("id, user_id, cohort_id, status")
      .eq("id", validated.data.membershipId)
      .maybeSingle();

    if (memberError || !membership) {
      return {
        success: false,
        error: "Cohort membership not found.",
      };
    }

    if (membership.user_id === user.id) {
      return {
        success: false,
        error:
          "Self-signing graduation is prohibited. Graduation must be authorized by an independent curriculum lead or governance reviewer.",
      };
    }

    const authResult = await getUserAuthorization(supabase, user.id);
    if (!canAccessCohortAdmin(authResult, membership.cohort_id)) {
      return {
        success: false,
        error:
          "You do not possess the required curriculum_lead or governance role grant for this cohort to sign graduations.",
      };
    }

    // Call command RPC public.complete_graduation
    const { data, error } = await supabase.rpc("complete_graduation", {
      p_membership_id: validated.data.membershipId,
      p_learning_outcome: validated.data.learningOutcome,
      p_handover_completed_at: validated.data.handoverCompletedAt,
      p_transcript_summary: validated.data.transcriptSummary || undefined,
    });

    if (error) {
      console.error("Database error in complete_graduation RPC:", error);

      // Sanitize specific known business rule / authorization errors
      if (error.code === "P0001" && error.message.includes("D12")) {
        return {
          success: false,
          error:
            "Blocked: Policy decision D12 (Graduate and college-exit terms) is currently unresolved. Programme director or governance must approve an authoritative graduate_terms policy before graduating members.",
        };
      }

      if (
        error.code === "42501" ||
        error.message.includes("cannot sign their own")
      ) {
        return {
          success: false,
          error:
            "Self-signing graduation is prohibited. Graduation must be authorized by an independent curriculum lead or governance reviewer.",
        };
      }

      if (
        error.code === "42501" ||
        error.message.includes("Missing required role")
      ) {
        return {
          success: false,
          error:
            "You do not possess the required curriculum_lead or governance role grant for this cohort to sign graduations.",
        };
      }

      if (
        error.code === "23505" ||
        error.message.includes("already graduated")
      ) {
        return {
          success: false,
          error:
            "This student is already graduated. Graduation records are permanent and append-only.",
        };
      }

      if (error.code === "P2408") {
        return {
          success: false,
          error:
            "Publish the final assessments and resolve missing evidence or remediation with signed competent outcomes before signing graduation.",
        };
      }

      if (error.code === "22023") {
        return {
          success: false,
          error: error.message || "Invalid graduation parameters submitted.",
        };
      }

      return {
        success: false,
        error:
          error.message ||
          "Failed to complete graduation lifecycle transition.",
      };
    }

    if (cohortId) {
      revalidatePath(`/settings/cohorts/${cohortId}`);
    }
    revalidatePath("/settings/cohorts");
    revalidatePath("/alumni");
    revalidatePath("/app/assessments");
    revalidatePath("/work/assessments");

    return {
      success: true,
      graduationId: data as string,
    };
  } catch (err: unknown) {
    console.error("Unexpected error in completeGraduation action:", err);
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "An unexpected error occurred while completing graduation.",
    };
  }
}
