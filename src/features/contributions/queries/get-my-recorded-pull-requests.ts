import { createClient } from "@/lib/supabase/server";
import {
  mapRecordedPullRequest,
  type RecordedPullRequest,
  type RecordedPullRequestRowInput,
  type RepositoryClassificationWindow,
} from "../types/recorded-pull-requests";

export interface MyRecordedPullRequestsResult {
  pullRequests: RecordedPullRequest[];
  error: string | null;
}

/**
 * The pull requests recorded against the member (F12 / S09).
 */
export async function getMyRecordedPullRequests(
  userId?: string,
): Promise<MyRecordedPullRequestsResult> {
  const supabase = await createClient();

  let callerId = userId ?? null;

  if (!callerId) {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { pullRequests: [], error: "Sign in to see your contributions." };
    }

    callerId = user.id;
  }

  const { data, error } = await supabase
    .from("pull_requests")
    .select(
      `
      id,
      repository_id,
      number,
      title,
      html_url,
      state,
      merged_at,
      repositories ( full_name ),
      contribution_claims ( status )
    `,
    )
    .order("merged_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false });

  if (error) {
    return {
      pullRequests: [],
      error: "Could not load your recorded pull requests just now.",
    };
  }

  const rows = (data ?? []) as unknown as RecordedPullRequestRowInput[];
  const repoIds = Array.from(
    new Set(rows.map((r) => r.repository_id).filter(Boolean)),
  );

  const byRepo = new Map<string, RepositoryClassificationWindow[]>();
  if (repoIds.length > 0) {
    const { data: classifications } = await supabase
      .from("repository_classifications")
      .select("repository_id, category, effective_period")
      .in("repository_id", repoIds);

    for (const c of classifications ?? []) {
      const list = byRepo.get(c.repository_id) ?? [];
      list.push({
        repositoryId: c.repository_id,
        category: c.category,
        effectivePeriod: String(c.effective_period),
      });
      byRepo.set(c.repository_id, list);
    }
  }

  return {
    pullRequests: rows.map((row) =>
      mapRecordedPullRequest(row, byRepo.get(row.repository_id) ?? []),
    ),
    error: null,
  };
}
