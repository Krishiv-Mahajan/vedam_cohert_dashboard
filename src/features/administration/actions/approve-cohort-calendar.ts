"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import {
  validateApproveCohortCalendarInput,
  type ApproveCohortCalendarInput,
  type CohortActionResult,
} from "../types/cohorts";

/**
 * Server Action for approving a draft cohort calendar version (A01 / S02).
 *
 * Enforces PostgreSQL authority via approve_cohort_calendar RPC:
 * - Requires active `governance` role grant.
 * - Separation of duties: the drafter cannot approve their own calendar version.
 * - D03 Launch Decision must be resolved prior to approval.
 * - Cohort schedule completeness: cohort_days must have exactly planned_days rows (e.g. 180 days).
 */
export async function approveCohortCalendar(
  input: ApproveCohortCalendarInput,
): Promise<CohortActionResult> {
  const validation = validateApproveCohortCalendarInput(input);
  if (!validation.valid || !validation.data) {
    return {
      success: false,
      fieldErrors: validation.fieldErrors
        ? Object.fromEntries(
            Object.entries(validation.fieldErrors).map(([k, v]) => [
              k,
              v[0] ?? "",
            ]),
          )
        : undefined,
      error: validation.error ?? "Invalid calendar approval parameters.",
    };
  }

  const { calendarVersionId } = validation.data;

  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return {
        success: false,
        error:
          "Authentication required. Please sign in to approve a calendar version.",
      };
    }

    // 1. Fetch calendar version & parent cohort
    const { data: calendarVersion, error: calError } = await supabase
      .from("cohort_calendar_versions")
      .select("cohort_id, version_number, status, drafted_by")
      .eq("id", calendarVersionId)
      .maybeSingle();

    if (calError || !calendarVersion) {
      return {
        success: false,
        error: "Calendar version not found.",
      };
    }

    const authResult = await getUserAuthorization(supabase, user.id);
    const isGovernance =
      authResult.isAuthorized &&
      (authResult.activeRoles || []).some(
        (r) =>
          r.role === "governance" &&
          (r.scope_type === "global" ||
            (r.scope_type === "cohort" &&
              r.scope_id === calendarVersion.cohort_id)),
      );

    if (!isGovernance) {
      return {
        success: false,
        error:
          "Unauthorized: only governance officers can approve cohort calendars.",
      };
    }

    if (calendarVersion.status !== "draft") {
      return {
        success: false,
        error: `Calendar version ${calendarVersion.version_number} is already ${calendarVersion.status}. Only draft versions can be approved.`,
      };
    }

    // 2. Separation of duties pre-check
    if (calendarVersion.drafted_by === user.id) {
      return {
        success: false,
        error:
          "Separation of duties violation: you drafted this calendar version and cannot approve your own draft. Another governance officer must review and approve it.",
      };
    }

    // 3. D03 Launch Decision pre-check
    const { data: d03Decision } = await supabase
      .from("policy_decisions")
      .select("status")
      .eq("code", "D03")
      .maybeSingle();

    if (d03Decision?.status !== "resolved") {
      return {
        success: false,
        error:
          "Calendar approval blocked: launch decision D03 (Operational Timezone) remains unresolved. Governance must resolve D03 in the policy catalogue before any calendar can be approved.",
      };
    }

    // 4. Day count completeness pre-check
    const { data: cohortRow } = await supabase
      .from("cohorts")
      .select("code, planned_days")
      .eq("id", calendarVersion.cohort_id)
      .single();

    if (cohortRow) {
      const { data: daysRows } = await supabase
        .from("cohort_days")
        .select("day_number")
        .eq("cohort_id", calendarVersion.cohort_id);

      const dayCount = daysRows?.length ?? 0;
      if (dayCount !== cohortRow.planned_days) {
        return {
          success: false,
          error: `Calendar approval blocked: cohort ${cohortRow.code} schedule has ${dayCount} days configured (${cohortRow.planned_days} days expected). Import or seed the complete 180-day programme plan first.`,
        };
      }
    }

    // 5. Invoke database RPC: approve_cohort_calendar
    const { error: rpcError } = await supabase.rpc("approve_cohort_calendar", {
      p_calendar_version_id: calendarVersionId,
    });

    if (rpcError) {
      if (rpcError.message.includes("Separation of duties")) {
        return {
          success: false,
          error:
            "Separation of duties violation: the drafter cannot approve this calendar.",
        };
      }
      if (rpcError.message.includes("D03")) {
        return {
          success: false,
          error: "Calendar approval blocked by unresolved launch decision D03.",
        };
      }
      if (rpcError.code === "42501") {
        return {
          success: false,
          error:
            "Unauthorized: calendar approval requires an active governance role grant.",
        };
      }
      return {
        success: false,
        error: rpcError.message,
      };
    }

    revalidatePath("/settings/cohorts");
    revalidatePath(`/settings/cohorts/${calendarVersion.cohort_id}`);

    return { success: true };
  } catch (err) {
    console.error("[APPROVE_COHORT_CALENDAR_UNEXPECTED]", err);
    return {
      success: false,
      error:
        "An unexpected error occurred while approving the calendar version.",
    };
  }
}
