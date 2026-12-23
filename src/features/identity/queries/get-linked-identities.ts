import { createClient } from "@/lib/supabase/server";
import type { InstitutionalIdentity, GitHubAccount } from "../types/profile";

/**
 * Retrieves the current user's linked institutional and GitHub identities.
 * Enforces RLS:
 * - "institutional identities: users read own"
 * - "github accounts: users read own"
 * - "github login history: owners and verification staff read"
 */
export async function getLinkedIdentities(userId?: string): Promise<{
  institutionalIdentity: InstitutionalIdentity | null;
  githubAccount: GitHubAccount | null;
  isD08Resolved: boolean;
  error?: string;
}> {
  try {
    const supabase = await createClient();

    let targetUserId = userId;
    if (!targetUserId) {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError || !user) {
        return {
          institutionalIdentity: null,
          githubAccount: null,
          isD08Resolved: false,
          error: "Unauthenticated",
        };
      }
      targetUserId = user.id;
    }

    // 1. Fetch institutional identity
    const { data: instData, error: instError } = await supabase
      .from("institutional_identities")
      .select(
        "id, user_id, provider, subject, email, institution_name, status, verified_at, revoked_at, revoke_reason, created_at, updated_at",
      )
      .eq("user_id", targetUserId)
      .order("created_at", { ascending: false })
      .limit(1);

    if (instError) {
      console.error("[GET_INSTITUTIONAL_IDENTITY_ERROR]", instError.message);
    }

    const institutionalIdentity: InstitutionalIdentity | null =
      instData && instData.length > 0
        ? (instData[0] as InstitutionalIdentity)
        : null;

    // 2. Fetch GitHub account
    const { data: ghData, error: ghError } = await supabase
      .from("github_accounts")
      .select(
        "id, user_id, github_user_id, login, status, linked_at, unlinked_at, unlink_reason, created_at, updated_at",
      )
      .eq("user_id", targetUserId)
      .order("created_at", { ascending: false })
      .limit(1);

    if (ghError) {
      console.error("[GET_GITHUB_ACCOUNT_ERROR]", ghError.message);
    }

    const githubAccount: GitHubAccount | null =
      ghData && ghData.length > 0 ? (ghData[0] as GitHubAccount) : null;

    // 3. Fetch login history if GitHub account exists
    if (githubAccount) {
      const { data: historyData } = await supabase
        .from("github_login_history")
        .select("login, observed_at")
        .eq("github_account_id", githubAccount.id)
        .order("observed_at", { ascending: false });

      githubAccount.login_history = historyData || [];
    }

    const { data: d08Row } = await supabase
      .from("policy_decisions")
      .select("status")
      .eq("code", "D08")
      .maybeSingle();

    const isD08Resolved = d08Row?.status === "resolved";

    return {
      institutionalIdentity,
      githubAccount,
      isD08Resolved,
    };
  } catch (err) {
    console.error("[GET_LINKED_IDENTITIES_UNEXPECTED]", err);
    return {
      institutionalIdentity: null,
      githubAccount: null,
      isD08Resolved: false,
      error: "An unexpected error occurred while loading linked identities.",
    };
  }
}
