import { createClient } from "@/lib/supabase/server";
import type {
  PolicyDecisionItem,
  PolicyDecisionStatus,
} from "../types/policies";

/**
 * Retrieves launch decisions from public.policy_decisions (D01-D12).
 *
 * Enforces RLS:
 * - Everyone (anon and authenticated) can read the decision register.
 * - Ordered stably by decision code ascending.
 */
export async function getPolicyDecisions(
  status?: PolicyDecisionStatus,
): Promise<PolicyDecisionItem[]> {
  try {
    const supabase = await createClient();

    let query = supabase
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
      .order("code", { ascending: true });

    if (status) {
      query = query.eq("status", status);
    }

    const { data, error } = await query;

    if (error || !data) {
      return [];
    }

    return data.map((d) => ({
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
    }));
  } catch {
    return [];
  }
}
