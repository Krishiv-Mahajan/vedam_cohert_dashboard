import { createClient } from "@/lib/supabase/server";

/**
 * Checks whether a programme launch decision (e.g. D01, D07) is resolved.
 * Fails closed (returns false) if the row cannot be read.
 */
export async function isDecisionResolved(code: string): Promise<boolean> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("policy_decisions")
    .select("status")
    .eq("code", code)
    .maybeSingle();

  if (error || !data) {
    return false;
  }

  return data.status === "resolved";
}
