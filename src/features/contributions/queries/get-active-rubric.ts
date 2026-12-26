import { createClient } from "@/lib/supabase/server";

export interface RubricCriterion {
  key: string;
  max: number;
}

export interface ActiveRubric {
  versionId: string | null;
  criteria: RubricCriterion[];
  passThreshold: number | null;
  error: string | null;
}

interface RubricConfig {
  criteria?: unknown;
  pass_threshold?: unknown;
}

/**
 * Reads the approved quality rubric a reviewer scores against.
 *
 * The scoring command refuses anything that does not cover exactly the rubric's
 * criteria, so the form is built from the same values rather than from numbers
 * of our own.
 */
export function parseRubricConfig(config: RubricConfig | null): {
  criteria: RubricCriterion[];
  passThreshold: number | null;
} {
  const rawCriteria = Array.isArray(config?.criteria) ? config.criteria : [];
  const criteria: RubricCriterion[] = [];

  for (const entry of rawCriteria) {
    if (!entry || typeof entry !== "object") {
      continue;
    }

    const candidate = entry as { key?: unknown; max?: unknown };

    if (
      typeof candidate.key === "string" &&
      typeof candidate.max === "number" &&
      Number.isFinite(candidate.max) &&
      candidate.max > 0
    ) {
      criteria.push({ key: candidate.key, max: candidate.max });
    }
  }

  const threshold =
    typeof config?.pass_threshold === "number" &&
    Number.isFinite(config.pass_threshold)
      ? config.pass_threshold
      : null;

  return { criteria, passThreshold: threshold };
}

export async function getActiveRubric(): Promise<ActiveRubric> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("policy_versions")
    .select("id, config, policies!inner ( key )")
    .eq("status", "approved")
    .eq("policies.key", "quality_rubric")
    .order("effective_from", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    return {
      versionId: null,
      criteria: [],
      passThreshold: null,
      error: "Could not load the scoring rubric just now.",
    };
  }

  if (!data) {
    return {
      versionId: null,
      criteria: [],
      passThreshold: null,
      error: null,
    };
  }

  const parsed = parseRubricConfig(data.config as RubricConfig);

  return {
    versionId: data.id,
    criteria: parsed.criteria,
    passThreshold: parsed.passThreshold,
    error: null,
  };
}
