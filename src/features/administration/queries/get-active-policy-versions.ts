import { createClient } from "@/lib/supabase/server";
import type { PolicyVersionItem } from "../types/policies";

interface ActivePolicyRow {
  id: string;
  policy_id: string;
  version_number: number;
  status: PolicyVersionItem["status"];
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

/**
 * Retrieves the currently approved, active policy versions across all policy categories.
 *
 * Enforces RLS:
 * - Publicly readable (status = 'approved').
 * - Only includes versions that are currently active (effective_to is null or in the future).
 */
export async function getActivePolicyVersions(): Promise<PolicyVersionItem[]> {
  try {
    const supabase = await createClient();
    const now = new Date().toISOString();

    const { data, error } = await supabase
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
      .eq("status", "approved")
      .lte("effective_from", now)
      .or(`effective_to.is.null,effective_to.gt.${now}`)
      .order("created_at", { ascending: false });

    if (error || !data) {
      return [];
    }

    return (data as unknown as ActivePolicyRow[]).map((row) => {
      const policyObj = Array.isArray(row.policies)
        ? row.policies[0]
        : row.policies;
      const drafterObj = Array.isArray(row.drafter)
        ? row.drafter[0]
        : row.drafter;
      const approverObj = Array.isArray(row.approver)
        ? row.approver[0]
        : row.approver;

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
      };
    });
  } catch {
    return [];
  }
}
