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
 * only grant reads.
 *
 * Two rules the writer has to hold:
 *
 * 1. An existing row is refreshed, never re-seeded. `sync_status` and
 *    `last_sync_error` are written on insert only, so a member pasting a URL
 *    cannot overwrite the integration state staff or a scheduled sync set.
 * 2. The pair is written together. If the pull request cannot be recorded and
 *    this call created the repository row, that row is removed only when
 *    nothing references it, so a failed paste does not leave an orphan and a
 *    concurrent paste that is already using the row is not pulled out from
 *    under it.
 */
export async function upsertPullRequest(
  row: ResolvedPullRequest,
): Promise<UpsertedPullRequest> {
  const supabase = createAdminClient();
  const syncedAt = new Date().toISOString();

  const { repositoryId, createdRepository } = await recordRepository(
    supabase,
    row,
    syncedAt,
  );

  try {
    const pullRequestId = await recordPullRequest(
      supabase,
      row,
      repositoryId,
      syncedAt,
    );
    return { pullRequestId, repositoryId };
  } catch (error) {
    if (createdRepository) {
      await discardRepository(supabase, repositoryId);
    }
    throw error;
  }
}

/**
 * Removes a repository row this call created, but only when nothing points at
 * it. A concurrent paste can read the row as existing while this call is still
 * failing, so the reference count is checked first and a foreign-key refusal
 * from the delete is treated as "someone is using it", not as an error to
 * swallow.
 */
async function discardRepository(
  supabase: AdminClient,
  repositoryId: string,
): Promise<void> {
  const { count, error: countError } = await supabase
    .from("pull_requests")
    .select("id", { count: "exact", head: true })
    .eq("repository_id", repositoryId);

  if (countError) {
    console.error(
      "Could not check references before removing a repository row",
      countError,
    );
    return;
  }

  if ((count ?? 0) > 0) {
    return;
  }

  const { error } = await supabase
    .from("repositories")
    .delete()
    .eq("id", repositoryId);

  if (error) {
    console.error("Repository row was kept because it is referenced", error);
  }
}

type AdminClient = ReturnType<typeof createAdminClient>;

async function recordRepository(
  supabase: AdminClient,
  row: ResolvedPullRequest,
  syncedAt: string,
): Promise<{ repositoryId: string; createdRepository: boolean }> {
  const { data: existing, error: readError } = await supabase
    .from("repositories")
    .select("id")
    .eq("github_repo_id", row.repository.githubRepoId)
    .maybeSingle();

  if (readError) {
    throw new Error(readError.message);
  }

  if (existing?.id) {
    const { error } = await supabase
      .from("repositories")
      .update(buildRepositoryUpsert(row, syncedAt, "sync"))
      .eq("id", existing.id);

    if (error) {
      throw new Error(error.message);
    }

    return { repositoryId: existing.id, createdRepository: false };
  }

  const { data: created, error: insertError } = await supabase
    .from("repositories")
    .insert(buildRepositoryUpsert(row, syncedAt, "insert"))
    .select("id")
    .single();

  if (created?.id) {
    return { repositoryId: created.id, createdRepository: true };
  }

  // A concurrent paste can win the unique constraint between the read and the
  // insert. When it does, the row exists now, so refresh it instead of failing.
  const { data: raced } = await supabase
    .from("repositories")
    .select("id")
    .eq("github_repo_id", row.repository.githubRepoId)
    .maybeSingle();

  if (raced?.id) {
    const { error } = await supabase
      .from("repositories")
      .update(buildRepositoryUpsert(row, syncedAt, "sync"))
      .eq("id", raced.id);

    if (error) {
      throw new Error(error.message);
    }

    return { repositoryId: raced.id, createdRepository: false };
  }

  throw new Error(insertError?.message ?? "Could not record the repository.");
}

async function recordPullRequest(
  supabase: AdminClient,
  row: ResolvedPullRequest,
  repositoryId: string,
  syncedAt: string,
): Promise<string> {
  const { data: existing, error: readError } = await supabase
    .from("pull_requests")
    .select("id")
    .eq("github_pr_id", row.githubPrId)
    .maybeSingle();

  if (readError) {
    throw new Error(readError.message);
  }

  if (existing?.id) {
    const { error } = await supabase
      .from("pull_requests")
      .update(buildPullRequestUpsert(row, repositoryId, syncedAt, "sync"))
      .eq("id", existing.id);

    if (error) {
      throw new Error(error.message);
    }

    return existing.id;
  }

  const { data: created, error: insertError } = await supabase
    .from("pull_requests")
    .insert(buildPullRequestUpsert(row, repositoryId, syncedAt, "insert"))
    .select("id")
    .single();

  if (created?.id) {
    return created.id;
  }

  // A concurrent paste can win the unique constraint between the read and the
  // insert. When it does, the row exists now, so refresh it exactly as the
  // existing-row path does rather than returning it untouched.
  const { data: raced } = await supabase
    .from("pull_requests")
    .select("id")
    .eq("github_pr_id", row.githubPrId)
    .maybeSingle();

  if (raced?.id) {
    const { error } = await supabase
      .from("pull_requests")
      .update(buildPullRequestUpsert(row, repositoryId, syncedAt, "sync"))
      .eq("id", raced.id);

    if (error) {
      throw new Error(error.message);
    }

    return raced.id;
  }

  throw new Error(insertError?.message ?? "Could not record the pull request.");
}
