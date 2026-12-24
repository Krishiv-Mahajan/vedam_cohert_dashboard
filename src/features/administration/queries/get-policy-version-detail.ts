import { createClient } from "@/lib/supabase/server";
import type {
  PolicyDecisionItem,
  PolicyVersionCommentItem,
  PolicyVersionDetail,
} from "../types/policies";

interface VersionDetailRow {
  id: string;
  policy_id: string;
  version_number: number;
  status: PolicyVersionDetail["status"];
  config: unknown;
  unresolved_keys: string[];
  public_summary: string | null;
  effective_from: string | null;
  effective_to: string | null;
  drafted_by: string;
  approved_by: string | null;
  approved_at: string | null;
  created_at: string;
  updated_at: string;
  policies?:
    { key: string; title: string } | { key: string; title: string }[] | null;
  drafter?:
    { full_name: string | null } | { full_name: string | null }[] | null;
  approver?:
    { full_name: string | null } | { full_name: string | null }[] | null;
}

interface CommentRow {
  id: string;
  policy_version_id: string;
  author_id: string;
  body: string;
  created_at: string;
  author?: { full_name: string | null } | { full_name: string | null }[] | null;
}

/**
 * Retrieves full details for a policy version, including audit comments,
 * associated launch decisions resolved by this version, and caller capability flags.
 */
export async function getPolicyVersionDetail(
  versionId: string,
): Promise<PolicyVersionDetail | null> {
  try {
    const supabase = await createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    // 1. Fetch version record with parent policy and actor names
    const { data: versionData, error: versionError } = await supabase
      .from("policy_versions")
      .select(
        `
        id,
        policy_id,
        version_number,
        status,
        config,
        unresolved_keys,
        public_summary,
        effective_from,
        effective_to,
        drafted_by,
        approved_by,
        approved_at,
        created_at,
        updated_at,
        policies:policy_versions_policy_id_fkey ( key, title ),
        drafter:policy_versions_drafted_by_fkey ( full_name ),
        approver:policy_versions_approved_by_fkey ( full_name )
      `,
      )
      .eq("id", versionId)
      .maybeSingle();

    if (versionError || !versionData) {
      return null;
    }

    const row = versionData as unknown as VersionDetailRow;
    const policyObj = Array.isArray(row.policies)
      ? row.policies[0]
      : row.policies;
    const drafterObj = Array.isArray(row.drafter)
      ? row.drafter[0]
      : row.drafter;
    const approverObj = Array.isArray(row.approver)
      ? row.approver[0]
      : row.approver;

    // 2. Fetch comments for this version
    const { data: commentData } = await supabase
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

    const comments: PolicyVersionCommentItem[] = (
      (commentData || []) as unknown as CommentRow[]
    ).map((c) => {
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

    // 3. Fetch decisions resolved by this version
    const { data: decisionData } = await supabase
      .from("policy_decisions")
      .select(
        `
        code,
        title,
        description,
        required_control,
        status,
        resolved_by_version_id,
        resolved_by,
        resolved_at,
        resolution_notes,
        created_at,
        updated_at
      `,
      )
      .eq("resolved_by_version_id", versionId)
      .order("code", { ascending: true });

    const resolvedDecisions: PolicyDecisionItem[] = (decisionData || []).map(
      (d) => ({
        code: d.code,
        title: d.title,
        description: d.description,
        required_control: d.required_control,
        status: d.status,
        resolved_by_version_id: d.resolved_by_version_id,
        resolved_by: d.resolved_by,
        resolved_at: d.resolved_at,
        resolution_notes: d.resolution_notes,
        created_at: d.created_at,
        updated_at: d.updated_at,
      }),
    );

    // 4. Determine caller permissions (fail-closed if query fails or grant is expired/revoked)
    let isGovernance = false;
    if (user) {
      const now = new Date();
      const nowIso = now.toISOString();

      const { data: roleGrants, error: roleError } = await supabase
        .from("role_grants")
        .select("role, valid_until, revoked_at")
        .eq("user_id", user.id)
        .eq("status", "active")
        .is("revoked_at", null)
        .in("role", ["governance", "platform_admin"])
        .or(`valid_until.is.null,valid_until.gt.${nowIso}`);

      if (!roleError && roleGrants && roleGrants.length > 0) {
        // Double-check expiration and revocation in memory to guarantee fail-closed behavior
        isGovernance = roleGrants.some((grant) => {
          if (grant.revoked_at) return false;
          if (grant.valid_until && new Date(grant.valid_until) <= now) {
            return false;
          }
          return grant.role === "governance" || grant.role === "platform_admin";
        });
      }
    }

    const isDrafter = user ? user.id === row.drafted_by : false;
    const isUnapproved = row.status === "draft" || row.status === "in_review";

    const canEdit = isGovernance && isUnapproved;
    const canSubmit = isGovernance && row.status === "draft";
    const canApprove = isGovernance && isUnapproved && !isDrafter;
    const canWithdraw = isGovernance && isUnapproved;

    return {
      id: row.id,
      policy_id: row.policy_id,
      policy_key: policyObj?.key,
      policy_title: policyObj?.title,
      version_number: row.version_number,
      status: row.status,
      config: (typeof row.config === "object" && row.config !== null
        ? row.config
        : {}) as Record<string, unknown>,
      unresolved_keys: Array.isArray(row.unresolved_keys)
        ? row.unresolved_keys
        : [],
      public_summary: row.public_summary,
      effective_from: row.effective_from,
      effective_to: row.effective_to,
      drafted_by: row.drafted_by,
      drafter_name: drafterObj?.full_name ?? null,
      approved_by: row.approved_by,
      approver_name: approverObj?.full_name ?? null,
      approved_at: row.approved_at,
      created_at: row.created_at,
      updated_at: row.updated_at,
      comments,
      resolvedDecisions,
      canEdit,
      canSubmit,
      canApprove,
      canWithdraw,
      isDrafter,
    };
  } catch {
    return null;
  }
}
