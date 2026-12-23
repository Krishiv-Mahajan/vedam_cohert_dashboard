import { z } from "zod";
import type { Database } from "@/types/database";

export type PolicyVersionStatus =
  Database["public"]["Enums"]["policy_version_status"];
export type PolicyDecisionStatus =
  Database["public"]["Enums"]["policy_decision_status"];

export const POLICY_VERSION_STATUSES: readonly PolicyVersionStatus[] = [
  "draft",
  "in_review",
  "approved",
  "superseded",
  "withdrawn",
] as const;

export const POLICY_DECISION_STATUSES: readonly PolicyDecisionStatus[] = [
  "open",
  "resolved",
] as const;

/**
 * Known launch decision codes defined in Feature Book (D01-D12).
 */
export const POLICY_DECISION_CODES = [
  "D01",
  "D02",
  "D03",
  "D04",
  "D05",
  "D06",
  "D07",
  "D08",
  "D09",
  "D10",
  "D11",
  "D12",
] as const;

export type PolicyDecisionCode = (typeof POLICY_DECISION_CODES)[number];

/**
 * Authoritative policy-to-decision associations established in database RPC approve_policy_version.
 *
 * This mirrors the case arms of public.approve_policy_version. The screen can
 * only offer a decision the database will accept, so a missing entry here makes
 * a decision unapprovable through the product even though the database allows
 * it. A unit test compares this map with the migrations so the two cannot drift.
 */
export const AUTHORIZED_DECISION_RESOLUTIONS: Record<string, string[]> = {
  contribution_awards: ["D01", "D06"],
  consent: ["D07"],
  graduate_terms: ["D12"],
  inventory_planning: ["D02"],
  reservation_terms: ["D05"],
  github_access: ["D08"],
  repository_eligibility: ["D11"],
};

// ============================================================================
// Entity Interfaces
// ============================================================================

export interface PolicyItem {
  id: string;
  key: string;
  title: string;
  description: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface PolicyVersionItem {
  id: string;
  policy_id: string;
  policy_key?: string;
  policy_title?: string;
  version_number: number;
  status: PolicyVersionStatus;
  config: Record<string, unknown>;
  unresolved_keys: string[];
  public_summary: string | null;
  effective_from: string | null;
  effective_to: string | null;
  drafted_by: string;
  drafter_name?: string | null;
  approved_by: string | null;
  approver_name?: string | null;
  approved_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PolicyVersionCommentItem {
  id: string;
  policy_version_id: string;
  author_id: string;
  author_name?: string | null;
  body: string;
  created_at: string;
}

export interface PolicyDecisionItem {
  code: string;
  title: string;
  description: string;
  required_control: string;
  status: PolicyDecisionStatus;
  resolved_by_version_id: string | null;
  resolved_by: string | null;
  resolved_at: string | null;
  resolution_notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface PolicyVersionDetail extends PolicyVersionItem {
  comments: PolicyVersionCommentItem[];
  resolvedDecisions: PolicyDecisionItem[];
  canEdit: boolean;
  canSubmit: boolean;
  canApprove: boolean;
  canWithdraw: boolean;
  isDrafter: boolean;
}

export interface PolicyVersionFilterOptions {
  policyId?: string;
  status?: PolicyVersionStatus;
  page?: number;
  limit?: number;
}

export interface PolicyActionResult {
  success: boolean;
  versionId?: string;
  commentId?: string;
  error?: string;
  fieldErrors?: Record<string, string[]>;
}

// ============================================================================
// Zod Validation Schemas
// ============================================================================

// Accept standard 8-4-4-4-12 hex UUIDs (including non-v4 seed IDs like 10000000-...)
const UUID_FORMAT_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const createPolicyDraftSchema = z.object({
  policyId: z.string().regex(UUID_FORMAT_REGEX, "Invalid policy UUID."),
  config: z
    .record(z.string(), z.unknown())
    .refine(
      (val) => typeof val === "object" && val !== null && !Array.isArray(val),
      {
        message: "Policy config must be a valid JSON object.",
      },
    )
    .default({}),
  unresolvedKeys: z
    .array(
      z
        .string()
        .min(1, "Unresolved key cannot be empty.")
        .max(100, "Unresolved key cannot exceed 100 characters."),
    )
    .default([]),
  publicSummary: z
    .string()
    .max(2000, "Public summary cannot exceed 2000 characters.")
    .optional()
    .nullable(),
});

export const updatePolicyDraftSchema = z.object({
  versionId: z.string().regex(UUID_FORMAT_REGEX, "Invalid version UUID."),
  config: z
    .record(z.string(), z.unknown())
    .refine(
      (val) => typeof val === "object" && val !== null && !Array.isArray(val),
      {
        message: "Policy config must be a valid JSON object.",
      },
    ),
  unresolvedKeys: z
    .array(
      z
        .string()
        .min(1, "Unresolved key cannot be empty.")
        .max(100, "Unresolved key cannot exceed 100 characters."),
    )
    .default([]),
  publicSummary: z
    .string()
    .max(2000, "Public summary cannot exceed 2000 characters.")
    .optional()
    .nullable(),
});

export const submitPolicyForReviewSchema = z.object({
  versionId: z.string().regex(UUID_FORMAT_REGEX, "Invalid version UUID."),
  notes: z
    .string()
    .max(1000, "Submission notes cannot exceed 1000 characters.")
    .optional()
    .nullable(),
});

export const addPolicyVersionCommentSchema = z.object({
  versionId: z.string().regex(UUID_FORMAT_REGEX, "Invalid version UUID."),
  body: z
    .string()
    .trim()
    .min(1, "Comment body cannot be empty.")
    .max(5000, "Comment body cannot exceed 5000 characters."),
});

export const approvePolicyVersionSchema = z
  .object({
    versionId: z.string().regex(UUID_FORMAT_REGEX, "Invalid version UUID."),
    effectiveFrom: z
      .string()
      .refine((val) => !isNaN(Date.parse(val)), {
        message: "Effective date must be a valid ISO date-time string.",
      })
      .refine(
        (val) => {
          const date = new Date(val);
          // Allow up to 5 minutes in the past to absorb slight clock skew, matching DB constraint
          return date.getTime() >= Date.now() - 5 * 60 * 1000;
        },
        {
          message:
            "Policies cannot take effect retroactively. Effective date must be now or in the future.",
        },
      ),
    resolvesDecisions: z
      .array(
        z
          .string()
          .regex(
            /^D[0-9]{2}$/,
            "Malformed decision code format. Expected D## (e.g. D01).",
          ),
      )
      .optional()
      .default([])
      .refine((items) => new Set(items).size === items.length, {
        message:
          "Duplicate decision codes in resolution list are not permitted.",
      }),
    resolutionNotes: z
      .string()
      .max(2000, "Resolution notes cannot exceed 2000 characters.")
      .optional()
      .nullable(),
  })
  .refine(
    (data) => {
      const hasNotes =
        data.resolutionNotes && data.resolutionNotes.trim().length > 0;
      const hasDecisions =
        data.resolvesDecisions && data.resolvesDecisions.length > 0;
      if (hasNotes && !hasDecisions) {
        return false;
      }
      return true;
    },
    {
      message:
        "Resolution notes provided but no decisions were specified to resolve.",
      path: ["resolutionNotes"],
    },
  );

export const withdrawPolicyVersionSchema = z.object({
  versionId: z.string().regex(UUID_FORMAT_REGEX, "Invalid version UUID."),
  reason: z
    .string()
    .max(1000, "Withdrawal reason cannot exceed 1000 characters.")
    .optional()
    .nullable(),
});

// ============================================================================
// Type Inference
// ============================================================================

export type CreatePolicyDraftInput = z.infer<typeof createPolicyDraftSchema>;
export type UpdatePolicyDraftInput = z.infer<typeof updatePolicyDraftSchema>;
export type SubmitPolicyForReviewInput = z.infer<
  typeof submitPolicyForReviewSchema
>;
export type AddPolicyVersionCommentInput = z.infer<
  typeof addPolicyVersionCommentSchema
>;
export type ApprovePolicyVersionInput = z.infer<
  typeof approvePolicyVersionSchema
>;
export type WithdrawPolicyVersionInput = z.infer<
  typeof withdrawPolicyVersionSchema
>;

// ============================================================================
// Validation Helpers
// ============================================================================

export interface ValidationOutcome<T> {
  valid: boolean;
  data?: T;
  error?: string;
  fieldErrors?: Record<string, string[]>;
}

function formatZodErrors<T>(error: z.ZodError): ValidationOutcome<T> {
  const fieldErrors: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const field = issue.path.join(".") || "root";
    if (!fieldErrors[field]) fieldErrors[field] = [];
    fieldErrors[field].push(issue.message);
  }
  return {
    valid: false,
    error: error.issues[0]?.message ?? "Validation failed.",
    fieldErrors,
  };
}

export function validateCreatePolicyDraftInput(
  input: unknown,
): ValidationOutcome<CreatePolicyDraftInput> {
  const result = createPolicyDraftSchema.safeParse(input);
  if (!result.success) return formatZodErrors(result.error);
  return { valid: true, data: result.data };
}

export function validateUpdatePolicyDraftInput(
  input: unknown,
): ValidationOutcome<UpdatePolicyDraftInput> {
  const result = updatePolicyDraftSchema.safeParse(input);
  if (!result.success) return formatZodErrors(result.error);
  return { valid: true, data: result.data };
}

export function validateSubmitPolicyForReviewInput(
  input: unknown,
): ValidationOutcome<SubmitPolicyForReviewInput> {
  const result = submitPolicyForReviewSchema.safeParse(input);
  if (!result.success) return formatZodErrors(result.error);
  return { valid: true, data: result.data };
}

export function validateAddPolicyVersionCommentInput(
  input: unknown,
): ValidationOutcome<AddPolicyVersionCommentInput> {
  const result = addPolicyVersionCommentSchema.safeParse(input);
  if (!result.success) return formatZodErrors(result.error);
  return { valid: true, data: result.data };
}

export function validateApprovePolicyVersionInput(
  input: unknown,
): ValidationOutcome<ApprovePolicyVersionInput> {
  const result = approvePolicyVersionSchema.safeParse(input);
  if (!result.success) return formatZodErrors(result.error);
  return { valid: true, data: result.data };
}

export function validateWithdrawPolicyVersionInput(
  input: unknown,
): ValidationOutcome<WithdrawPolicyVersionInput> {
  const result = withdrawPolicyVersionSchema.safeParse(input);
  if (!result.success) return formatZodErrors(result.error);
  return { valid: true, data: result.data };
}
