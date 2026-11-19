import { createClient } from "@/lib/supabase/server";
import type { PolicyVersionCommentItem } from "../types/policies";

interface CommentRow {
  id: string;
  policy_version_id: string;
  author_id: string;
  body: string;
  created_at: string;
  author?: { full_name: string | null } | { full_name: string | null }[] | null;
}

/**
 * Retrieves audit and discussion comments for a policy version, ordered chronologically.
 *
 * Enforces RLS:
 * - Read access restricted to governance members by RLS.
 */
export async function getPolicyVersionComments(
  versionId: string,
): Promise<PolicyVersionCommentItem[]> {
  try {
    const supabase = await createClient();

    const { data, error } = await supabase
      .from("policy_version_comments")
      .select(
        `
        id,
        policy_version_id,
        author_id,
        body,
        created_at,
        author:policy_version_comments_author_id_fkey ( full_name )
      `,
      )
      .eq("policy_version_id", versionId)
      .order("created_at", { ascending: true });

    if (error || !data) {
      return [];
    }

    return (data as unknown as CommentRow[]).map((c) => {
      const authorObj = Array.isArray(c.author) ? c.author[0] : c.author;
      return {
        id: c.id,
        policy_version_id: c.policy_version_id,
        author_id: c.author_id,
        author_name: authorObj?.full_name ?? null,
        body: c.body,
        created_at: c.created_at,
      };
    });
  } catch {
    return [];
  }
}
