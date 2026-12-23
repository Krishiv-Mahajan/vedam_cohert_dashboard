"use server";

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";

export interface ExecuteGitHubImportState {
  status: "idle" | "done" | "error";
  message?: string;
}

/** Runs an approved GitHub repository import, row by row. */
export async function executeGitHubImport(
  _previous: ExecuteGitHubImportState,
  formData: FormData,
): Promise<ExecuteGitHubImportState> {
  const jobId = String(formData.get("jobId") ?? "").trim();

  if (!jobId) {
    return { status: "error", message: "Choose the import to run." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { status: "error", message: "Sign in to run an import." };
  }

  const { data, error } = await supabase.rpc(
    "execute_github_repository_import",
    { p_job_id: jobId },
  );

  if (error) {
    console.error("[EXECUTE_GITHUB_IMPORT_ERROR]", error.code);
    return { status: "error", message: runFailureMessage(error.message) };
  }

  revalidatePath("/settings/imports/github");

  const result = (data ?? {}) as {
    applied?: number;
    failed?: number;
    skipped?: number;
  };

  return {
    status: "done",
    message: `Applied ${result.applied ?? 0}, failed ${result.failed ?? 0}, skipped ${result.skipped ?? 0}. Running it again retries only the failed rows.`,
  };
}

function runFailureMessage(message: string): string {
  if (message.includes("must be approved")) {
    return "This import needs a second person's approval before it can run.";
  }

  if (message.includes("not a GitHub repository import")) {
    return "That import is not a GitHub repository import.";
  }

  return "Could not run the import. Try again in a moment.";
}
