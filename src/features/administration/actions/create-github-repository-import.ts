"use server";

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import {
  MAX_REPOSITORIES_PER_IMPORT,
  parseRepositoryList,
} from "@/features/contributions/integrations/github/parse-repository-list";
import { fetchGitHubJson } from "@/features/contributions/integrations/github/client";
import { GitHubIngestionError } from "@/features/contributions/types/pull-requests";
import type { Database, Json } from "@/types/database";

export interface GitHubImportState {
  status: "idle" | "created" | "error";
  message?: string;
  jobId?: string;
}

interface GitHubRepositoryPayload {
  id?: number;
  full_name?: string;
  html_url?: string;
  archived?: boolean;
}

/**
 * Stages a GitHub repository import: reads each repository through the App
 * installation, then writes the job and its rows as drafts.
 *
 * Nothing is imported here. The job has to be approved by a second person and
 * then run, which is the same two-person path every other import takes. The
 * GitHub read happens in the app because the database has no way to call GitHub;
 * the command applies what was read.
 */
export async function createGitHubRepositoryImport(
  _previous: GitHubImportState,
  formData: FormData,
): Promise<GitHubImportState> {
  const cohortId = String(formData.get("cohortId") ?? "").trim();
  const rawList = String(formData.get("repositories") ?? "");

  if (!cohortId) {
    return {
      status: "error",
      message: "Choose the cohort this import is for.",
    };
  }

  const parsed = parseRepositoryList(rawList);

  if (parsed.names.length === 0) {
    return {
      status: "error",
      message:
        parsed.rejected.length > 0
          ? `None of those look like repositories. First rejected: ${parsed.rejected[0]}`
          : "Paste at least one repository, one per line.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { status: "error", message: "Sign in to create an import." };
  }

  const auth = await getUserAuthorization(supabase, user.id);
  const canStageGitHubImport = auth.activeRoles.some(
    (grant) =>
      grant.role === "verification_lead" ||
      (grant.role === "platform_admin" && grant.scope_type === "global"),
  );

  // Staging is a verification lead's (or global platform admin's) job.
  if (!canStageGitHubImport) {
    return {
      status: "error",
      message:
        "Only a verification lead can stage a GitHub import. An imports administrator approves it afterwards.",
    };
  }

  type Row = {
    row_number: number;
    source_key: string;
    action: "create" | "update" | "conflict";
    payload: NonNullable<Json>;
    error: string | null;
  };

  const rows: Row[] = [];

  for (const [index, name] of parsed.names.entries()) {
    const { data: allowed } = await supabase.rpc("reserve_github_import_slot", {
      p_cohort_id: cohortId,
      p_limit: MAX_REPOSITORIES_PER_IMPORT,
    });

    if (allowed !== true) {
      return {
        status: "error",
        message:
          "This cohort's GitHub import allowance is spent for now. Try again later, or import fewer repositories.",
      };
    }

    try {
      const repository = await fetchGitHubJson<GitHubRepositoryPayload>(
        `/repos/${name}`,
      );

      if (
        typeof repository.id !== "number" ||
        !repository.full_name ||
        !repository.html_url
      ) {
        rows.push({
          row_number: index + 1,
          source_key: name,
          action: "conflict",
          payload: { full_name: name },
          error: "GitHub did not describe this repository",
        });
        continue;
      }

      const { data: existing } = await supabase
        .from("repositories")
        .select("id")
        .eq("github_repo_id", repository.id)
        .maybeSingle();

      rows.push({
        row_number: index + 1,
        source_key: name,
        action: existing ? "update" : "create",
        payload: {
          github_repo_id: repository.id,
          full_name: repository.full_name,
          html_url: repository.html_url,
          is_archived: repository.archived ?? false,
        },
        error: null,
      });
    } catch (error) {
      const failure =
        error instanceof GitHubIngestionError ? error.failure : "unavailable";

      if (failure === "rate_limited" || failure === "unavailable") {
        return {
          status: "error",
          message:
            failure === "rate_limited"
              ? "GitHub is rate limiting us just now. Nothing was staged; try again later."
              : "Could not reach GitHub just now. Nothing was staged; try again.",
        };
      }

      rows.push({
        row_number: index + 1,
        source_key: name,
        action: "conflict",
        payload: { full_name: name },
        error:
          failure === "not_found"
            ? "Repository not found, or the App cannot read it"
            : "GitHub refused this repository",
      });
    }
  }

  const counts = rows.reduce(
    (totals, row) => {
      totals[row.action] += 1;
      return totals;
    },
    { create: 0, update: 0, conflict: 0 },
  );

  const { data: job, error: jobError } = await supabase
    .from("import_jobs")
    .insert({
      import_type: "github_repositories",
      source_reference: `GitHub repositories (${rows.length})`,
      cohort_id: cohortId,
      status: "draft",
      requested_by: user.id,
      preview: {
        create: counts.create,
        update: counts.update,
        conflict: counts.conflict,
        rejected: parsed.rejected,
        truncated: parsed.truncated,
      },
    })
    .select("id")
    .single();

  if (jobError || !job) {
    console.error("[GITHUB_IMPORT_JOB_ERROR]", jobError?.code);
    return { status: "error", message: "Could not stage the import." };
  }

  const rowInserts: Database["public"]["Tables"]["import_job_rows"]["Insert"][] =
    rows.map((row) => ({
      job_id: job.id,
      row_number: row.row_number,
      source_key: row.source_key,
      action: row.action,
      payload: row.payload,
      error: row.error,
    }));

  const { error: rowError } = await supabase
    .from("import_job_rows")
    .insert(rowInserts);

  if (rowError) {
    console.error("[GITHUB_IMPORT_ROWS_ERROR]", rowError.code);
    return { status: "error", message: "Could not stage the import rows." };
  }

  // Validated means the preview is complete and the job is ready for a second
  // person to approve. Conflicts do not block staging; they block approval.
  const { error: validateError } = await supabase
    .from("import_jobs")
    .update({ status: "validated" })
    .eq("id", job.id);

  if (validateError) {
    console.error("[GITHUB_IMPORT_VALIDATE_ERROR]", validateError.code);
    return {
      status: "error",
      message: "Could not validate the staged import.",
    };
  }

  revalidatePath("/settings/imports/github");

  return {
    status: "created",
    jobId: job.id,
    message: `Staged ${rows.length} repositories: ${counts.create} new, ${counts.update} updates, ${counts.conflict} conflicts. A second person has to approve it before it runs.`,
  };
}
