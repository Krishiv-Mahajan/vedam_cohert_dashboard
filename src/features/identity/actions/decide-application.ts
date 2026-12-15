"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "../queries/get-user-authorization";
import { canAccessAdmissionsReview } from "../queries/get-admissions-applications";
import {
  validateDecideApplicationInput,
  type DecideApplicationInput,
  type DecideApplicationResult,
} from "../types/application";

/**
 * Server Action for deciding an applicant's admission status (F03 / A02 Admissions Desk).
 *
 * Enforces PostgreSQL database authority:
 * - Invokes public.decide_application(...) command RPC.
 * - Caller must hold an active 'governance' or 'curriculum_lead' role for the cohort.
 * - Enforces separation of duties (applicants cannot decide their own application).
 * - Enforces intake eligibility check prior to acceptance.
 * - Enforces required decision reason when declining or requesting additional information.
 * - Revalidates cohort administration and applicant routes upon success.
 */
export async function decideApplication(
  input: DecideApplicationInput,
): Promise<DecideApplicationResult> {
  // 1. Validate input structure
  const validation = validateDecideApplicationInput(input);
  if (!validation.valid || !validation.data) {
    return {
      success: false,
      fieldErrors: validation.fieldErrors,
      error: validation.error ?? "Invalid admissions decision parameters.",
    };
  }

  const { application_id, status, reason } = validation.data;

  try {
    const supabase = await createClient();

    // 2. Authenticate caller
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return {
        success: false,
        error:
          "Authentication required. Please sign in to decide this application.",
      };
    }

    // 3. Fetch application record to verify existence, ownership, and current state
    const { data: appData, error: fetchError } = await supabase
      .from("applications")
      .select(
        `
        id,
        applicant_id,
        cohort_id,
        academic_year,
        status,
        cohorts:cohort_id (
          id,
          code,
          name,
          eligible_academic_years
        )
      `,
      )
      .eq("id", application_id)
      .maybeSingle();

    if (fetchError || !appData) {
      return {
        success: false,
        error: "Application not found.",
      };
    }

    // 4. Separation of duties pre-check: applicants strictly cannot decide their own applications
    if (appData.applicant_id === user.id) {
      return {
        success: false,
        error:
          "Separation of duties: applicants cannot review or decide their own application.",
      };
    }

    // 5. Authorize caller role and cohort scope
    const authResult = await getUserAuthorization(supabase, user.id);
    if (!authResult.isAuthorized || !authResult.isStaff) {
      return {
        success: false,
        error: "Unauthorized: admissions staff permissions required.",
      };
    }

    const { permitted } = canAccessAdmissionsReview(
      authResult.activeRoles,
      appData.cohort_id,
    );

    if (!permitted) {
      return {
        success: false,
        error:
          "Unauthorized: you do not hold governance or curriculum lead permissions for this cohort.",
      };
    }

    // 6. Verify application status transition rules
    if (appData.status === "draft") {
      return {
        success: false,
        error:
          "Draft applications cannot be decided. The application must be submitted before an admission decision can be made.",
      };
    }

    if (appData.status === "needs_information") {
      return {
        success: false,
        error:
          "This application is currently awaiting additional information from the applicant and cannot be decided until resubmitted.",
      };
    }

    if (appData.status === "withdrawn") {
      return {
        success: false,
        error: "Withdrawn applications cannot be decided.",
      };
    }

    if (appData.status === "accepted" || appData.status === "declined") {
      return {
        success: false,
        error: `Application has already been ${appData.status} and cannot be decided again.`,
      };
    }

    // 7. Intake eligibility check when accepting
    const cohort = Array.isArray(appData.cohorts)
      ? appData.cohorts[0]
      : appData.cohorts;
    const eligibleYears: number[] = cohort?.eligible_academic_years || [];

    if (
      status === "accepted" &&
      !eligibleYears.includes(appData.academic_year)
    ) {
      return {
        success: false,
        error: `Cannot accept application: Cohort ${cohort?.code || ""} only admits Academic Year(s) ${eligibleYears.join(", ")}. Applicant is in Year ${appData.academic_year}.`,
      };
    }

    // 8. Invoke PostgreSQL command RPC: public.decide_application(...)
    const { data: membershipId, error: rpcError } = await supabase.rpc(
      "decide_application",
      {
        p_application_id: application_id,
        p_status: status,
        p_reason: reason ?? undefined,
      },
    );

    if (rpcError) {
      console.error("[DECIDE_APPLICATION_RPC_ERROR]", rpcError.message);

      if (rpcError.code === "42501") {
        if (rpcError.message.includes("Separation of duties")) {
          return {
            success: false,
            error:
              "Separation of duties: applicants cannot decide their own application.",
          };
        }
        return {
          success: false,
          error:
            "Permission denied: governance or curriculum lead role required for this cohort.",
        };
      }

      if (rpcError.code === "23505") {
        return {
          success: false,
          error:
            "A cohort membership record already exists for this applicant.",
        };
      }

      if (rpcError.message.includes("does not admit academic year")) {
        return {
          success: false,
          error:
            "Cannot accept application: this cohort does not admit the applicant's academic year.",
        };
      }

      if (rpcError.message.includes("cannot be decided")) {
        return {
          success: false,
          error: "Application is in an ineligible state and cannot be decided.",
        };
      }

      return {
        success: false,
        error:
          "Failed to record admission decision. Please refresh and try again.",
      };
    }

    // 9. Revalidate relevant routes
    revalidatePath("/settings/cohorts");
    revalidatePath(`/settings/cohorts/${appData.cohort_id}`);
    revalidatePath("/apply");

    return {
      success: true,
      membershipId: typeof membershipId === "string" ? membershipId : null,
    };
  } catch (err) {
    console.error("[DECIDE_APPLICATION_UNEXPECTED]", err);
    return {
      success: false,
      error:
        "An unexpected error occurred while processing the admission decision.",
    };
  }
}
