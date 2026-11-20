"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { ImportActionResult } from "../types/imports";

export async function cancelImportJob(
  jobId: string,
  reason?: string,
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

    // 1. Fetch job to verify status
    const { data: job, error: jobError } = await supabase
      .from("import_jobs")
      .select("id, status")
      .eq("id", jobId)
      .maybeSingle();

    if (jobError || !job) {
      return { success: false, error: "Import job not found" };
    }

    if (job.status !== "draft" && job.status !== "validated") {
      return {
        success: false,
        error: `Only draft or validated jobs can be cancelled (current status: ${job.status})`,
      };
    }

    // 2. Call command RPC
    const { error: rpcError } = await supabase.rpc("cancel_import_job", {
      p_job_id: jobId,
      p_reason: reason || "Cancelled by user",
    });

    if (rpcError) {
      console.error("[CANCEL_IMPORT_JOB_ERROR]", rpcError);
      return {
        success: false,
        error: rpcError.message || "Failed to cancel import job",
      };
    }

    revalidatePath("/settings/imports");
    revalidatePath(`/settings/imports/${jobId}`);

    return {
      success: true,
      jobId,
    };
  } catch (err: unknown) {
    console.error("[CANCEL_IMPORT_JOB_UNEXPECTED]", err);
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "An unexpected error occurred",
    };
  }
}
