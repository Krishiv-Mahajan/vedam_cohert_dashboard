import type { Database, Json } from "@/types/database";

export type Rubric =
  Database["public"]["Tables"]["assessment_definitions"]["Row"];
export type Evidence =
  Database["public"]["Tables"]["assessment_submissions"]["Row"];
export type AssessmentQuery = {
  assessment?: string | string[];
  submission?: string | string[];
  evaluator?: string | string[];
  page?: string | string[];
  status?: string | string[];
};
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

export const evaluatorRoles = [
  "curriculum_lead",
  "track_lead",
  "technical_lead",
  "mentor",
  "governance",
] as const;

export const outcomeLabels = {
  competent: "Competent",
  reattempt_required: "Reattempt required",
  not_yet_competent: "Not yet competent",
} satisfies Record<Database["public"]["Enums"]["assessment_outcome"], string>;

export const evaluationFields =
  "id,outcome,feedback,individual_explanation,failure_evidence,remediation_plan,signed_at";

export type Evaluation = Pick<
  Database["public"]["Tables"]["assessment_evaluations"]["Row"],
  | "id"
  | "outcome"
  | "feedback"
  | "individual_explanation"
  | "failure_evidence"
  | "remediation_plan"
  | "signed_at"
>;
