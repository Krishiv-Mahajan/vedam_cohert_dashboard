"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import { canAccessImportsAdmin } from "../utils/admin-authorization";
import type { ImportActionResult } from "../types/imports";

export async function executeImportJob(
  jobId: string,
): Promise<ImportActionResult> {
  try {
    if (!jobId) {
      return { success: false, error: "Import job ID is required" };
    }

    const supabase = await createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { success: false, error: "Authentication required" };
    }

    // 1. Fetch job to verify status and cohort scope
    const { data: job, error: jobError } = await supabase
      .from("import_jobs")
      .select("id, import_type, status, cohort_id")
      .eq("id", jobId)
      .maybeSingle();

    if (jobError || !job) {
      return { success: false, error: "Import job not found" };
    }

    const authResult = await getUserAuthorization(supabase, user.id);
    if (job.import_type === "budget") {
      const canExecuteBudget = authResult.activeRoles.some(
        (grant) =>
          (grant.role === "governance" || grant.role === "finance_lead") &&
          (grant.scope_type === "global" ||
            (grant.scope_type === "cohort" &&
              grant.scope_id === job.cohort_id)),
      );
      if (authResult.error || !canExecuteBudget) {
        return {
          success: false,
          error:
            "Permission denied: Finance lead or governance access for this cohort is required to execute budget imports.",
        };
      }
    } else if (!canAccessImportsAdmin(authResult, job.cohort_id ?? undefined)) {
      return {
        success: false,
        error:
          "Permission denied: You do not have authorization to execute import jobs.",
      };
    }

    if (job.status !== "approved" && job.status !== "partially_failed") {
      return {
        success: false,
        error: `Import job must be approved or in partially_failed state to execute/resume (current status: ${job.status})`,
      };
    }

    // 2. Call command RPC
    const { error: rpcError } = await supabase.rpc("execute_import_job", {
      p_job_id: jobId,
    });

    if (rpcError) {
      console.error("[EXECUTE_IMPORT_JOB_ERROR]", rpcError);
      return {
        success: false,
        error: rpcError.message || "Failed to execute import job",
      };
    }

    revalidatePath("/settings/imports");
    revalidatePath(`/settings/imports/${jobId}`);
    if (job.cohort_id) {
      revalidatePath(`/settings/cohorts/${job.cohort_id}`);
    }
    if (job.import_type === "budget") {
      revalidatePath("/rewards/procurement", "layout");
    }

    return {
      success: true,
      jobId,
    };
  } catch (err: unknown) {
    console.error("[EXECUTE_IMPORT_JOB_UNEXPECTED]", err);
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "An unexpected error occurred",
    };
  }
}
