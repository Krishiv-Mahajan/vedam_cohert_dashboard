import { createClient } from "@/lib/supabase/server";
import {
  mapRecordedPullRequest,
  type RecordedPullRequest,
  type RecordedPullRequestRowInput,
} from "../types/recorded-pull-requests";

export interface MyRecordedPullRequestsResult {
  pullRequests: RecordedPullRequest[];
  error: string | null;
}

/**
 * The pull requests recorded against the member (F12 / S09).
 *
 * This reads `pull_requests`, not `contribution_claims`: recording a pull
 * request and filing a claim are two steps, and a member who has recorded a
 * pull request but not claimed it had no page showing it. The select policy
 * "pull requests: authors read own" limits the rows to the caller through
 * their linked GitHub account, and the claim embed is filtered by the claim
 * policies in the same way, so no filter here is doing security work.
 */
export async function getMyRecordedPullRequests(
  userId?: string,
): Promise<MyRecordedPullRequestsResult> {
  const supabase = await createClient();

  // The page has already resolved the caller, so it passes the id in and this
  // query does not repeat the auth round trip. Called without one, it resolves
  // the caller itself.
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

  return { pullRequests: rows.map(mapRecordedPullRequest), error: null };
}
