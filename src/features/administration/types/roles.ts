import { z } from "zod";
import type { Database } from "@/types/database";

export type AppRole = Database["public"]["Enums"]["app_role"];
export type GrantScopeType = Database["public"]["Enums"]["grant_scope_type"];
export type RoleGrantStatus = Database["public"]["Enums"]["role_grant_status"];

export const APP_ROLES: [AppRole, ...AppRole[]] = [
  "mentor",
  "track_lead",
  "curriculum_lead",
  "technical_lead",
  "scorer",
  "verification_lead",
  "appeals_panel",
  "event_operations",
  "rewards_custodian",
  "finance_lead",
  "community_publisher",
  "governance",
  "platform_admin",
  "integration_worker",
];

export const GRANT_SCOPE_TYPES: [GrantScopeType, ...GrantScopeType[]] = [
  "global",
  "cohort",
  "track",
  "cohort_track",
  "pod",
  "repository",
  "project",
];

export const ROLE_GRANT_STATUSES: [RoleGrantStatus, ...RoleGrantStatus[]] = [
  "pending_approval",
  "active",
  "rejected",
  "revoked",
];

/**
 * Zod schema for requesting a new scoped role grant.
 */
export const requestRoleGrantSchema = z
  .object({
    userId: z.string().uuid("Invalid user ID format."),
    role: z.enum(APP_ROLES, {
      message: "Invalid role specified.",
    }),
    scopeType: z.enum(GRANT_SCOPE_TYPES, {
      message: "Invalid scope type specified.",
    }),
    scopeId: z.string().uuid("Invalid scope ID format.").nullable().optional(),
    reason: z
      .string({ message: "Reason is required." })
      .trim()
      .min(1, "Reason is required.")
      .max(1000, "Reason must not exceed 1,000 characters."),
    validUntil: z
      .string()
      .datetime({
        message: "Invalid expiration date format (ISO-8601 string expected).",
      })
      .nullable()
      .optional(),
    isSenior: z.boolean().optional().default(false),
  })
  .superRefine((data, ctx) => {
    // 1. Global scope must have null/undefined scopeId
    if (data.scopeType === "global" && data.scopeId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Global scope cannot have a scope ID.",
        path: ["scopeId"],
      });
    }

    // 2. Non-global scope must have a valid scopeId
    if (data.scopeType !== "global" && !data.scopeId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Scope type '${data.scopeType}' requires a valid scope ID.`,
        path: ["scopeId"],
      });
    }

    // 3. Senior flag is only permitted for 'scorer' role (DB constraint: role_grants_senior_check)
    if (data.isSenior && data.role !== "scorer") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "The senior flag is only permitted for the 'scorer' role.",
        path: ["isSenior"],
      });
    }

    // 4. validUntil must be in the future if provided
    if (data.validUntil) {
      const expiry = new Date(data.validUntil).getTime();
      if (Number.isNaN(expiry) || expiry <= Date.now()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Expiration date must be in the future.",
          path: ["validUntil"],
        });
      }
    }
  });

export type RequestRoleGrantInput = z.infer<typeof requestRoleGrantSchema>;

/**
 * Zod schema for deciding a pending role grant request (approve or reject).
 */
export const decideRoleGrantSchema = z.object({
  grantId: z.string().uuid("Invalid grant ID format."),
  approve: z.boolean({
    message: "Approval decision (true or false) is required.",
  }),
  reason: z
    .string({ message: "Decision reason is required." })
    .trim()
    .min(1, "Decision reason is required.")
    .max(1000, "Decision reason must not exceed 1,000 characters."),
});

export type DecideRoleGrantInput = z.infer<typeof decideRoleGrantSchema>;

/**
 * Zod schema for revoking an active role grant.
 */
export const revokeRoleGrantSchema = z.object({
  grantId: z.string().uuid("Invalid grant ID format."),
  reason: z
    .string({ message: "Revocation reason is required." })
    .trim()
    .min(1, "Revocation reason is required.")
    .max(1000, "Revocation reason must not exceed 1,000 characters."),
});

export type RevokeRoleGrantInput = z.infer<typeof revokeRoleGrantSchema>;

/**
 * Helper function to validate requestRoleGrant input.
 */
export function validateRequestRoleGrantInput(input: unknown): {
  valid: boolean;
  data?: RequestRoleGrantInput;
  error?: string;
  fieldErrors?: Record<string, string[]>;
} {
  const result = requestRoleGrantSchema.safeParse(input);
  if (result.success) {
    return { valid: true, data: result.data };
  }
  const flattened = result.error.flatten();
  const firstError =
    Object.values(flattened.fieldErrors)[0]?.[0] ||
    flattened.formErrors[0] ||
    "Invalid role grant request parameters.";
  return {
    valid: false,
    error: firstError,
    fieldErrors: flattened.fieldErrors,
  };
}

/**
 * Helper function to validate decideRoleGrant input.
 */
export function validateDecideRoleGrantInput(input: unknown): {
  valid: boolean;
  data?: DecideRoleGrantInput;
  error?: string;
  fieldErrors?: Record<string, string[]>;
} {
  const result = decideRoleGrantSchema.safeParse(input);
  if (result.success) {
    return { valid: true, data: result.data };
  }
  const flattened = result.error.flatten();
  const firstError =
    Object.values(flattened.fieldErrors)[0]?.[0] ||
    flattened.formErrors[0] ||
    "Invalid role grant decision parameters.";
  return {
    valid: false,
    error: firstError,
    fieldErrors: flattened.fieldErrors,
  };
}

/**
 * Helper function to validate revokeRoleGrant input.
 */
export function validateRevokeRoleGrantInput(input: unknown): {
  valid: boolean;
  data?: RevokeRoleGrantInput;
  error?: string;
  fieldErrors?: Record<string, string[]>;
} {
  const result = revokeRoleGrantSchema.safeParse(input);
  if (result.success) {
    return { valid: true, data: result.data };
  }
  const flattened = result.error.flatten();
  const firstError =
    Object.values(flattened.fieldErrors)[0]?.[0] ||
    flattened.formErrors[0] ||
    "Invalid role grant revocation parameters.";
  return {
    valid: false,
    error: firstError,
    fieldErrors: flattened.fieldErrors,
  };
}

// ---------------------------------------------------------------------------
// Query Result Types
// ---------------------------------------------------------------------------

export interface RoleGrantProfileSummary {
  id: string;
  full_name: string;
  display_name: string | null;
  avatar_url?: string | null;
}

export interface RoleGrantItem {
  id: string;
  user_id: string;
  role: AppRole;
  scope_type: GrantScopeType;
  scope_id: string | null;
  is_senior: boolean;
  status: RoleGrantStatus;
  reason: string;
  valid_from: string;
  valid_until: string | null;
  requested_by: string;
  decided_by: string | null;
  decided_at: string | null;
  decision_reason: string | null;
  revoked_by: string | null;
  revoked_at: string | null;
  revoke_reason: string | null;
  created_at: string;
  updated_at: string;
  // Computed helpers for UI
  isExpired?: boolean;
  scopeLabel?: string | null;
  grantee?: RoleGrantProfileSummary | null;
  requester?: RoleGrantProfileSummary | null;
  decider?: RoleGrantProfileSummary | null;
  revoker?: RoleGrantProfileSummary | null;
}

export interface RoleGrantsFilterOptions {
  page?: number;
  limit?: number;
  role?: AppRole;
  scopeType?: GrantScopeType;
  scopeId?: string;
  status?: RoleGrantStatus | "expired" | "all";
  userId?: string;
}

export interface RoleGrantsPaginatedResult {
  items: RoleGrantItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface MemberSearchResult {
  id: string;
  full_name: string;
  display_name: string | null;
  avatar_url: string | null;
}

export interface RoleActionResult {
  success: boolean;
  error?: string;
  fieldErrors?: Record<string, string[]>;
  data?: {
    id: string;
    status?: RoleGrantStatus;
  };
}
