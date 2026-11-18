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

export type DecideApprovalInput = z.infer<typeof decideApprovalSchema>;
export type WithdrawApprovalInput = z.infer<typeof withdrawApprovalSchema>;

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

export function isValidApprovalKind(kind: string): kind is ApprovalKind {
  return VALID_KINDS.includes(kind as ApprovalKind);
}
