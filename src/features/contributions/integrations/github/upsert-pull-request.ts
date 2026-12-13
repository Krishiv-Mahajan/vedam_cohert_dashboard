import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import type { ResolvedPullRequest } from "../../types/pull-requests";
import {
  buildPullRequestUpsert,
  buildRepositoryUpsert,
} from "./build-upsert-payload";

export interface UpsertedPullRequest {
  pullRequestId: string;
  repositoryId: string;
}

/**
 * Writes the evidence rows. This runs on the service-role client because no
 * client session may insert repositories or pull requests: the table policies
 * only grant reads. Both writes are keyed on the GitHub identifiers, so a
 * repeated paste of the same URL returns the same rows.
 */
export async function upsertPullRequest(
  row: ResolvedPullRequest,
): Promise<UpsertedPullRequest> {
  const supabase = createAdminClient();
  const syncedAt = new Date().toISOString();

  const { data: repository, error: repositoryError } = await supabase
    .from("repositories")
    .upsert(buildRepositoryUpsert(row, syncedAt), {
      onConflict: "github_repo_id",
    })
    .select("id")
    .single();

  if (repositoryError || !repository) {
    throw new Error(
      repositoryError?.message ?? "Could not record the repository.",
    );
  }

  const { data: pullRequest, error: pullRequestError } = await supabase
    .from("pull_requests")
    .upsert(buildPullRequestUpsert(row, repository.id, syncedAt), {
      onConflict: "github_pr_id",
    })
    .select("id")
    .single();

  if (pullRequestError || !pullRequest) {
    throw new Error(
      pullRequestError?.message ?? "Could not record the pull request.",
    );
  }

  return { pullRequestId: pullRequest.id, repositoryId: repository.id };
}
