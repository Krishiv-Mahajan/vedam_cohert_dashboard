import { createClient } from "@/lib/supabase/server";
import type { PolicyItem } from "../types/policies";

/**
 * Retrieves the complete policy catalogue from public.policies.
 *
 * Enforces RLS:
 * - Read policy allows both anon and authenticated users to view the catalogue.
 * - Minimal fields returned with stable title-based ordering.
 */
export async function getPolicies(): Promise<PolicyItem[]> {
  try {
    const supabase = await createClient();

    const { data, error } = await supabase
      .from("policies")
      .select("id, key, title, description, created_by, created_at, updated_at")
      .order("title", { ascending: true });

    if (error || !data) {
      return [];
    }

    return data;
  } catch {
    return [];
  }
}
