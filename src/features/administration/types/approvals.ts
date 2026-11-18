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

export interface DecideApprovalInput {
  requestId: string;
  requestVersion: number;
  decision: ApprovalDecisionValue;
  reason: string;
}

export interface WithdrawApprovalInput {
  requestId: string;
  reason: string;
}

export interface ActionResult<T = { id: string }> {
  success: boolean;
  data?: T;
  error?: string;
  fieldErrors?: Record<string, string>;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const VALID_DECISIONS: ApprovalDecisionValue[] = [
  "approved",
  "declined",
  "changes_requested",
];

const VALID_KINDS: ApprovalKind[] = [
  "budget",
  "quote",
  "commitment",
  "stock_exception",
  "policy_exception",
  "emergency_exception",
];

/**
 * Validates input for decideApproval Server Action.
 */
export function validateDecideInput(input: unknown): {
  valid: boolean;
  data?: DecideApprovalInput;
  error?: string;
  fieldErrors?: Record<string, string>;
} {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { valid: false, error: "Invalid submission payload." };
  }

  const raw = input as Record<string, unknown>;
  const fieldErrors: Record<string, string> = {};

  // 1. Validate requestId
  if (typeof raw.requestId !== "string" || !UUID_REGEX.test(raw.requestId)) {
    fieldErrors.requestId = "A valid request ID is required.";
  }

  // 2. Validate requestVersion
  const version = Number(raw.requestVersion);
  if (!Number.isInteger(version) || version <= 0) {
    fieldErrors.requestVersion =
      "A valid positive request version is required.";
  }

  // 3. Validate decision
  if (
    typeof raw.decision !== "string" ||
    !VALID_DECISIONS.includes(raw.decision as ApprovalDecisionValue)
  ) {
    fieldErrors.decision =
      "Decision must be 'approved', 'declined', or 'changes_requested'.";
  }

  // 4. Validate reason
  if (typeof raw.reason !== "string" || raw.reason.trim().length === 0) {
    fieldErrors.reason = "A decision reason is mandatory.";
  } else if (raw.reason.trim().length > 5000) {
    fieldErrors.reason = "Reason cannot exceed 5,000 characters.";
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {
      valid: false,
      fieldErrors,
      error: "Please correct the highlighted validation errors.",
    };
  }

  return {
    valid: true,
    data: {
      requestId: raw.requestId as string,
      requestVersion: version,
      decision: raw.decision as ApprovalDecisionValue,
      reason: (raw.reason as string).trim(),
    },
  };
}

/**
 * Validates input for withdrawApproval Server Action.
 */
export function validateWithdrawInput(input: unknown): {
  valid: boolean;
  data?: WithdrawApprovalInput;
  error?: string;
  fieldErrors?: Record<string, string>;
} {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { valid: false, error: "Invalid submission payload." };
  }

  const raw = input as Record<string, unknown>;
  const fieldErrors: Record<string, string> = {};

  // 1. Validate requestId
  if (typeof raw.requestId !== "string" || !UUID_REGEX.test(raw.requestId)) {
    fieldErrors.requestId = "A valid request ID is required.";
  }

  // 2. Validate reason
  if (typeof raw.reason !== "string" || raw.reason.trim().length === 0) {
    fieldErrors.reason = "A withdrawal reason is required.";
  } else if (raw.reason.trim().length > 1000) {
    fieldErrors.reason = "Reason cannot exceed 1,000 characters.";
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {
      valid: false,
      fieldErrors,
      error: "Please correct the highlighted validation errors.",
    };
  }

  return {
    valid: true,
    data: {
      requestId: raw.requestId as string,
      reason: (raw.reason as string).trim(),
    },
  };
}

export function isValidApprovalKind(kind: string): kind is ApprovalKind {
  return VALID_KINDS.includes(kind as ApprovalKind);
}
