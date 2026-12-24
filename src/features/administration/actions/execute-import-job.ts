"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import {
  canAccessImportsAdmin,
  canManageBudgetImports,
} from "../utils/admin-authorization";
import {
  isSupportedExecutableImportType,
  type ImportActionResult,
} from "../types/imports";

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
      if (!canManageBudgetImports(authResult, job.cohort_id)) {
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

    if (!isSupportedExecutableImportType(job.import_type)) {
      return {
        success: false,
        error:
          "This import type is not supported by the current import executor.",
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
      const rawMessage = rpcError.message || "";
      if (rawMessage.includes("Unsupported import type")) {
        return {
          success: false,
          error:
            "This import type is not supported by the current import executor.",
        };
      }
      return {
        success: false,
        error: rawMessage || "Failed to execute import job",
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
