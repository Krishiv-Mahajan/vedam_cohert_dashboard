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

export async function approveImportJob(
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

    // 1. Fetch job to verify status, cohort scope, and separation of duties
    const { data: job, error: jobError } = await supabase
      .from("import_jobs")
      .select("id, import_type, status, requested_by, cohort_id")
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
            "Permission denied: Finance lead or governance access for this cohort is required to approve budget imports.",
        };
      }
    } else if (!canAccessImportsAdmin(authResult, job.cohort_id ?? undefined)) {
      return {
        success: false,
        error:
          "Permission denied: You do not have authorization to approve import jobs.",
      };
    }

    if (!isSupportedExecutableImportType(job.import_type)) {
      return {
        success: false,
        error:
          "This import type is not supported by the current import executor and cannot be approved.",
      };
    }

    if (job.status !== "validated") {
      return {
        success: false,
        error: `Job cannot be approved from status '${job.status}'. Status must be 'validated'.`,
      };
    }

    if (job.requested_by === user.id) {
      return {
        success: false,
        error:
          "Separation of duties violation: You cannot approve an import job you requested.",
      };
    }

    // 2. Call command RPC
    const { error: rpcError } = await supabase.rpc("approve_import_job", {
      p_job_id: jobId,
    });

    if (rpcError) {
      console.error("[APPROVE_IMPORT_JOB_ERROR]", rpcError);
      return {
        success: false,
        error: rpcError.message || "Failed to approve import job",
      };
    }

    revalidatePath("/settings/imports");
    revalidatePath(`/settings/imports/${jobId}`);

    return {
      success: true,
      jobId,
    };
  } catch (err: unknown) {
    console.error("[APPROVE_IMPORT_JOB_UNEXPECTED]", err);
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "An unexpected error occurred",
    };
  }
}
