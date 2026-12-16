"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { parseProjectEvidenceUrl } from "../project-evidence-url";

const version = z.preprocess(
  (value) => (value === "" ? undefined : value),
  z.iso.datetime({ offset: true }).optional(),
);
const lines = (value: string) =>
  value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
const httpsLink = z
  .string()
  .refine(
    (value) =>
      /^https:\/\//i.test(value) && parseProjectEvidenceUrl(value) !== null,
  );
const evidence = z.object({
  definitionId: z.uuid(),
  membershipId: z.uuid(),
  version,
  action: z.enum(["draft", "submit", "withdraw", "reattempt"]),
  evidence: z.string().trim().max(50000).optional(),
  links: z
    .string()
    .max(18000)
    .transform(lines)
    .pipe(z.array(httpsLink).max(8))
    .optional(),
});
const rubric = z.object({
  id: z.uuid(),
  cohortId: z.uuid(),
  version,
  action: z.enum(["draft", "publish"]),
  code: z
    .string()
    .trim()
    .regex(/^[a-z0-9][a-z0-9_-]{0,39}$/i),
  kind: z.enum(["milestone", "capstone", "technical_defense"]),
  day: z
    .string()
    .regex(/^\d{1,3}$/)
    .transform(Number)
    .pipe(z.number().int().min(1).max(999)),
  title: z.string().trim().min(1).max(300),
  criteria: z
    .string()
    .max(12000)
    .transform(lines)
    .pipe(z.array(z.string().max(500)).max(20)),
  expectations: z.string().trim().max(10000),
  individual: z.string().trim().max(2000),
  failure: z.string().trim().max(2000),
});

const messages: Record<string, string> = {
  "42501": "This assessment is unavailable.",
  "23505": "This assessment code is already in use for the cohort.",
  P2401: "This assessment changed. Reload before trying again.",
  P2402: "Select a day from the cohort schedule.",
  P2403:
    "Add criteria and evidence expectations. Final rubrics also need individual explanation and failure evidence.",
  P2405:
    "Withdraw submitted evidence or receive a signed remediation outcome before starting another attempt.",
  P2406: "End the current assignment before choosing another evaluator.",
  P2404: "Add notes or an HTTPS link before submitting.",
  P2407: "Submit evidence before withdrawing it.",
  "22023": "Check the assessment fields and try again.",
};

export async function saveEvidence(
  _previous: string,
  form: FormData,
): Promise<string> {
  const parsed = evidence.safeParse(Object.fromEntries(form));
  if (!parsed.success)
    return "Check your evidence. You can add up to eight HTTPS links, one per line.";
  const db = await createClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) return "Sign in again to save evidence.";
  const draft = parsed.data;
  const { data, error } = await db.rpc("save_assessment_evidence", {
    p_definition_id: draft.definitionId,
    p_membership_id: draft.membershipId,
    p_action: draft.action,
    p_evidence: draft.evidence ?? "",
    p_links: draft.links ?? [],
    ...(draft.version ? { p_expected_updated_at: draft.version } : {}),
  });
  if (error || !data)
    return (
      messages[error?.code ?? ""] ?? "Evidence could not be saved. Try again."
    );
  revalidatePath("/app/assessments");
  if (draft.action !== "draft") {
    revalidatePath("/work/assessments");
    revalidatePath("/work/assessments/review");
  }
  redirect(`/app/assessments?assessment=${draft.definitionId}`);
}

export async function saveRubric(
  _previous: string,
  form: FormData,
): Promise<string> {
  const parsed = rubric.safeParse(Object.fromEntries(form));
  if (!parsed.success) return "Check the rubric fields and try again.";
  const db = await createClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) return "Sign in again to save the rubric.";
  const draft = parsed.data;
  const { data, error } = await db.rpc("save_assessment_definition", {
    p_id: draft.id,
    p_cohort_id: draft.cohortId,
    p_code: draft.code,
    p_kind: draft.kind,
    p_day_number: draft.day,
    p_title: draft.title,
    p_rubric: {
      criteria: draft.criteria,
      individual_explanation: draft.individual,
      failure_evidence: draft.failure,
    },
    p_evidence_expectations: draft.expectations,
    ...(draft.version ? { p_expected_updated_at: draft.version } : {}),
    p_publish: draft.action === "publish",
  });
  if (error || !data)
    return (
      messages[error?.code ?? ""] ?? "The rubric could not be saved. Try again."
    );
  revalidatePath("/work/assessments");
  if (draft.action === "publish") revalidatePath("/app/assessments");
  redirect(`/work/assessments?assessment=${data}`);
}

const assignmentCommand = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("assign"),
    submissionId: z.uuid(),
    evaluatorId: z.uuid(),
  }),
  z.object({
    action: z.literal("end"),
    submissionId: z.uuid(),
    assignmentId: z.uuid(),
    reason: z.string().trim().min(1).max(2000),
  }),
]);
const signedEvaluation = z.object({
  submissionId: z.uuid(),
  assignmentId: z.uuid(),
  outcome: z.enum(["competent", "reattempt_required", "not_yet_competent"]),
  feedback: z.string().trim().min(1).max(20000),
  individual: z.string().trim().max(20000),
  failure: z.string().trim().max(20000),
  remediation: z.string().trim().max(20000),
});

function revalidateReview() {
  revalidatePath("/work/assessments");
  revalidatePath("/work/assessments/review");
  revalidatePath("/app/assessments");
}

export async function manageEvaluator(
  _previous: string,
  form: FormData,
): Promise<string> {
  const parsed = assignmentCommand.safeParse(Object.fromEntries(form));
  if (!parsed.success)
    return "Choose an evaluator or give a reason to end the assignment.";
  const command = parsed.data;
  const db = await createClient();
  const { error } =
    command.action === "assign"
      ? await db.rpc("assign_assessment_evaluator", {
          p_submission_id: command.submissionId,
          p_evaluator_id: command.evaluatorId,
        })
      : await db.rpc("end_assessment_evaluator", {
          p_submission_id: command.submissionId,
          p_assignment_id: command.assignmentId,
          p_reason: command.reason,
        });
  if (error)
    return (
      messages[error.code] ?? "The evaluator assignment could not be saved."
    );
  revalidateReview();
  return "";
}

export async function signEvaluation(
  _previous: string,
  form: FormData,
): Promise<string> {
  const parsed = signedEvaluation.safeParse(Object.fromEntries(form));
  if (!parsed.success) return "Check the assessment outcome and feedback.";
  const evaluation = parsed.data;
  if (evaluation.outcome !== "competent" && !evaluation.remediation)
    return "Add a remediation plan for an incomplete assessment.";
  const db = await createClient();
  const { error } = await db.rpc("sign_assessment_evaluation", {
    p_submission_id: evaluation.submissionId,
    p_assignment_id: evaluation.assignmentId,
    p_outcome: evaluation.outcome,
    p_feedback: evaluation.feedback,
    p_individual_explanation: evaluation.individual,
    p_failure_evidence: evaluation.failure,
    p_remediation_plan: evaluation.remediation,
  });
  if (error)
    return error.code === "22023"
      ? "Check feedback, remediation, and the required defense evidence."
      : (messages[error.code] ?? "The assessment outcome could not be signed.");
  revalidateReview();
  return "";
}
