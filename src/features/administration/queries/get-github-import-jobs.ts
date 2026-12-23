import { createClient } from "@/lib/supabase/server";

export interface GitHubImportJob {
  id: string;
  status: string;
  cohortId: string | null;
  requestedBy: string;
  createdAt: string;
  preview: Record<string, unknown>;
  checkpoint: Record<string, unknown>;
  errorSummary: string | null;
}

export interface CohortOption {
  id: string;
  code: string;
  name: string;
}

/** The GitHub repository imports, newest first, with the cohorts they can target. */
export async function getGitHubImportJobs(): Promise<{
  jobs: GitHubImportJob[];
  cohorts: CohortOption[];
  error?: string;
}> {
  try {
    const supabase = await createClient();

    const { data: jobs, error: jobError } = await supabase
      .from("import_jobs")
      .select(
        "id, status, cohort_id, requested_by, created_at, preview, checkpoint, error_summary",
      )
      .eq("import_type", "github_repositories")
      .order("created_at", { ascending: false })
      .limit(25);

    if (jobError) {
      console.error("[GITHUB_IMPORT_JOBS_ERROR]", jobError.code);
      return {
        jobs: [],
        cohorts: [],
        error: "Could not load imports just now.",
      };
    }

    const { data: cohorts } = await supabase
      .from("cohorts")
      .select("id, code, name")
      .order("code", { ascending: true });

    return {
      jobs: (jobs ?? []).map((job) => ({
        id: job.id,
        status: job.status,
        cohortId: job.cohort_id ?? null,
        requestedBy: job.requested_by,
        createdAt: job.created_at,
        preview: (job.preview ?? {}) as Record<string, unknown>,
        checkpoint: (job.checkpoint ?? {}) as Record<string, unknown>,
        errorSummary: job.error_summary ?? null,
      })),
      cohorts: cohorts ?? [],
    };
  } catch (err) {
    console.error("[GITHUB_IMPORT_JOBS_UNEXPECTED]", err);
    return { jobs: [], cohorts: [], error: "Could not load imports just now." };
  }
}
