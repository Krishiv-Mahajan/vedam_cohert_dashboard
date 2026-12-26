import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import type { ResolvedPullRequest } from "../../types/pull-requests";
import {
  buildPullRequestUpsert,
  buildRepositoryUpsert,
} from "./build-upsert-payload";
import type { LinkedIssueEvidence } from "./linked-issue";

export interface UpsertedPullRequest {
  pullRequestId: string;
  repositoryId: string;
}

interface RecordedEvidence {
  repository_id?: string;
  pull_request_id?: string;
}

/**
 * Records the evidence rows through one database command.
 *
 * `public.record_github_evidence` does both upserts in a single function body,
 * so a failure records neither: the earlier version made two writes and could
 * leave a repository row with nothing pointing at it. The function is
 * executable only by the service role, and the member's authorization is still
 * decided in the route on the signed-in session before this is called.
 *
 * Idempotency is unchanged: both rows are keyed on their GitHub identifiers, so
 * pasting the same URL twice returns the same records, and an existing row is
 * refreshed without its sync state being touched.
 */
export async function upsertPullRequest(
  row: ResolvedPullRequest,
  actorId: string,
  linkedIssue: LinkedIssueEvidence = { status: "unknown", number: null },
  observedAt: Date = new Date(),
  coauthors: number[] | null = null,
): Promise<UpsertedPullRequest> {
  const supabase = createAdminClient();
  // The observation time is when the read started, not when the write happens:
  // two requests can be in flight and the slower one carries older facts, so the
  // writer has to know which evidence it is holding.
  const syncedAt = observedAt.toISOString();

  const pullRequestPayload = buildPullRequestUpsert(
    row,
    "",
    syncedAt,
    "insert",
    linkedIssue,
    coauthors,
  );
  // The function takes the repository from its own upsert, so the payload
  // carries no foreign key.
  delete (pullRequestPayload as { repository_id?: string }).repository_id;

  const { data, error } = await supabase.rpc("record_github_evidence", {
    p_actor: actorId,
    p_repository: buildRepositoryUpsert(row, syncedAt),
    p_pull_request: pullRequestPayload,
  });

  const recorded = (Array.isArray(data) ? data[0] : data) as
    RecordedEvidence | null | undefined;

  if (error || !recorded?.pull_request_id || !recorded?.repository_id) {
    throw new Error(error?.message ?? "Could not record the pull request.");
  }

  return {
    pullRequestId: recorded.pull_request_id,
    repositoryId: recorded.repository_id,
  };
}
