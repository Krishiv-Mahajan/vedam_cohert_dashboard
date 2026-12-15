import type { Database, Json } from "@/types/database";

export type Rubric =
  Database["public"]["Tables"]["assessment_definitions"]["Row"];
export type Evidence =
  Database["public"]["Tables"]["assessment_submissions"]["Row"];
export type AssessmentQuery = { assessment?: string | string[] };
export type AssessmentCohort = { id: string; name: string };

export const rubricKinds = [
  "milestone",
  "capstone",
  "technical_defense",
] as const;
export const fieldClass =
  "w-full rounded-md border border-input bg-background px-3 py-2";

export function textList(value: Json | undefined): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

export function rubricSections(value: Json) {
  const data =
    value && typeof value === "object" && !Array.isArray(value) ? value : {};
  return {
    criteria: textList(data.criteria),
    individual:
      typeof data.individual_explanation === "string"
        ? data.individual_explanation
        : "",
    failure:
      typeof data.failure_evidence === "string" ? data.failure_evidence : "",
  };
}
