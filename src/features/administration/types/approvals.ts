import { z } from "zod";
import type { Database } from "@/types/database";

export type ApprovalKind = Database["public"]["Enums"]["approval_kind"];
export type ApprovalStatus = Database["public"]["Enums"]["approval_status"];
export type ApprovalDecisionValue =
  Database["public"]["Enums"]["approval_decision_value"];
export type AppRole = Database["public"]["Enums"]["app_role"];

export interface ApprovalRequestItem {
  id: string;
  kind: ApprovalKind;
  title: string;
  summary: string | null;
  subject_table: string | null;
  subject_id: string | null;
  cohort_id: string | null;
  cohort_name: string | null;
  approver_role: AppRole;
  request_version: number;
  status: ApprovalStatus;
  requested_by: string;
  requester_name: string | null;
  created_at: string;
  updated_at: string;
}

export interface ApprovalDecisionItem {
  id: string;
  request_id: string;
  request_version: number;
  decision: ApprovalDecisionValue;
  reason: string;
  decided_by: string;
  decider_name: string | null;
  created_at: string;
}

export interface ApprovalRequestDetail extends ApprovalRequestItem {
  payload: Record<string, unknown>;
  stockVariantSku?: string;
  procurementRevisionHref?: string;
  decisions: ApprovalDecisionItem[];
  canDecide: boolean;
  canWithdraw: boolean;
  isRequester: boolean;
}

export interface ApprovalFilterOptions {
  cohortId?: string;
  kind?: ApprovalKind;
  status?: ApprovalStatus;
  page?: number;
  limit?: number;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

// ============================================================================
// Zod Schemas for Approval Boundary Validation
// ============================================================================

export const VALID_DECISIONS: ApprovalDecisionValue[] = [
  "approved",
  "declined",
  "changes_requested",
];

export const VALID_KINDS: ApprovalKind[] = [
  "budget",
  "quote",
  "commitment",
  "stock_exception",
  "policy_exception",
  "emergency_exception",
];

export const VALID_STATUSES: ApprovalStatus[] = [
  "submitted",
  "approved",
  "declined",
  "changes_requested",
  "withdrawn",
];

export const decideApprovalSchema = z.object({
  requestId: z
    .string({ message: "A valid request ID is required." })
    .uuid("A valid request ID is required."),
  requestVersion: z
    .number({ message: "A valid positive request version is required." })
    .int("Request version must be an integer.")
    .positive("A valid positive request version is required."),
  decision: z.enum(["approved", "declined", "changes_requested"], {
    message: "Decision must be 'approved', 'declined', or 'changes_requested'.",
  }),
  reason: z
    .string({ message: "A decision reason is mandatory." })
    .trim()
    .min(1, "A decision reason is mandatory.")
    .max(5000, "Reason cannot exceed 5,000 characters."),
});

export const withdrawApprovalSchema = z.object({
  requestId: z
    .string({ message: "A valid request ID is required." })
    .uuid("A valid request ID is required."),
  reason: z
    .string({ message: "A withdrawal reason is required." })
    .trim()
    .min(1, "A withdrawal reason is required.")
    .max(1000, "Reason cannot exceed 1,000 characters."),
});

export const submitApprovalRequestSchema = z
  .object({
    kind: z.enum(
      [
        "budget",
        "quote",
        "commitment",
        "stock_exception",
        "policy_exception",
        "emergency_exception",
      ],
      {
        message: "Please select a valid operational approval kind.",
      },
    ),
    title: z
      .string({ message: "Title is mandatory." })
      .trim()
      .min(3, "Title must be at least 3 characters.")
      .max(200, "Title cannot exceed 200 characters."),
    summary: z
      .string()
      .trim()
      .max(1000, "Summary cannot exceed 1,000 characters.")
      .optional()
      .or(z.literal("")),
    cohortId: z
      .string()
      .uuid("Invalid cohort ID format.")
      .nullable()
      .optional()
      .or(z.literal("")),
    payload: z.record(z.string(), z.unknown()).default({}),
    subjectTable: z
      .string()
      .trim()
      .max(100, "Subject table name cannot exceed 100 characters.")
      .nullable()
      .optional()
      .or(z.literal("")),
    subjectId: z
      .string()
      .uuid("Invalid subject ID format.")
      .nullable()
      .optional()
      .or(z.literal("")),
  })
  .superRefine((data, ctx) => {
    const hasTable =
      typeof data.subjectTable === "string" &&
      data.subjectTable.trim().length > 0;
    const hasId =
      typeof data.subjectId === "string" && data.subjectId.trim().length > 0;
    if (hasTable !== hasId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          "Subject table and subject ID must both be specified or both be empty.",
        path: ["subjectId"],
      });
    }
  });

export const reviseApprovalRequestSchema = z.object({
  requestId: z
    .string({ message: "A valid request ID is required." })
    .uuid("A valid request ID is required."),
  title: z
    .string({ message: "Title is mandatory." })
    .trim()
    .min(3, "Title must be at least 3 characters.")
    .max(200, "Title cannot exceed 200 characters."),
  summary: z
    .string()
    .trim()
    .max(1000, "Summary cannot exceed 1,000 characters.")
    .optional()
    .or(z.literal("")),
  payload: z.record(z.string(), z.unknown()).default({}),
  reason: z
    .string({ message: "A revision reason is mandatory." })
    .trim()
    .min(1, "A revision reason is mandatory.")
    .max(2000, "Reason cannot exceed 2,000 characters."),
});

export type DecideApprovalInput = z.infer<typeof decideApprovalSchema>;
export type WithdrawApprovalInput = z.infer<typeof withdrawApprovalSchema>;
export type SubmitApprovalRequestInput = z.infer<
  typeof submitApprovalRequestSchema
>;
export type ReviseApprovalRequestInput = z.infer<
  typeof reviseApprovalRequestSchema
>;

export interface ActionResult<T = { id: string }> {
  success: boolean;
  data?: T;
  error?: string;
  fieldErrors?: Record<string, string>;
}

/**
 * Validates input for decideApproval Server Action using Zod schema.
 */
export function validateDecideInput(input: unknown): {
  valid: boolean;
  data?: DecideApprovalInput;
  error?: string;
  fieldErrors?: Record<string, string>;
} {
  const result = decideApprovalSchema.safeParse(input);
  if (!result.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of result.error.issues) {
      const field = issue.path[0] ? String(issue.path[0]) : "general";
      if (!fieldErrors[field]) {
        fieldErrors[field] = issue.message;
      }
    }
    return {
      valid: false,
      fieldErrors,
      error:
        Object.values(fieldErrors)[0] ||
        "Please correct the highlighted validation errors.",
    };
  }

  return {
    valid: true,
    data: result.data,
  };
}

/**
 * Validates input for withdrawApproval Server Action using Zod schema.
 */
export function validateWithdrawInput(input: unknown): {
  valid: boolean;
  data?: WithdrawApprovalInput;
  error?: string;
  fieldErrors?: Record<string, string>;
} {
  const result = withdrawApprovalSchema.safeParse(input);
  if (!result.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of result.error.issues) {
      const field = issue.path[0] ? String(issue.path[0]) : "general";
      if (!fieldErrors[field]) {
        fieldErrors[field] = issue.message;
      }
    }
    return {
      valid: false,
      fieldErrors,
      error:
        Object.values(fieldErrors)[0] ||
        "Please correct the highlighted validation errors.",
    };
  }

  return {
    valid: true,
    data: result.data,
  };
}

/**
 * Validates input for submitApprovalRequest Server Action using Zod schema.
 */
export function validateSubmitInput(input: unknown): {
  valid: boolean;
  data?: SubmitApprovalRequestInput;
  error?: string;
  fieldErrors?: Record<string, string>;
} {
  const result = submitApprovalRequestSchema.safeParse(input);
  if (!result.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of result.error.issues) {
      const field = issue.path[0] ? String(issue.path[0]) : "general";
      if (!fieldErrors[field]) {
        fieldErrors[field] = issue.message;
      }
    }
    return {
      valid: false,
      fieldErrors,
      error:
        Object.values(fieldErrors)[0] ||
        "Please correct the highlighted validation errors.",
    };
  }

  return {
    valid: true,
    data: result.data,
  };
}

/**
 * Validates input for reviseApprovalRequest Server Action using Zod schema.
 */
export function validateReviseInput(input: unknown): {
  valid: boolean;
  data?: ReviseApprovalRequestInput;
  error?: string;
  fieldErrors?: Record<string, string>;
} {
  const result = reviseApprovalRequestSchema.safeParse(input);
  if (!result.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of result.error.issues) {
      const field = issue.path[0] ? String(issue.path[0]) : "general";
      if (!fieldErrors[field]) {
        fieldErrors[field] = issue.message;
      }
    }
    return {
      valid: false,
      fieldErrors,
      error:
        Object.values(fieldErrors)[0] ||
        "Please correct the highlighted validation errors.",
    };
  }

  return {
    valid: true,
    data: result.data,
  };
}

export function isValidApprovalKind(kind: string): kind is ApprovalKind {
  return VALID_KINDS.includes(kind as ApprovalKind);
}
