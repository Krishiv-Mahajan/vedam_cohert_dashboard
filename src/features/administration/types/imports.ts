import { z } from "zod";
import type { Database } from "@/types/database";

export type ImportType = Database["public"]["Enums"]["import_type"];
export type ImportStatus = Database["public"]["Enums"]["import_status"];
export type ImportRowAction = Database["public"]["Enums"]["import_row_action"];
export type ImportRowStatus = Database["public"]["Enums"]["import_row_status"];

export const IMPORT_TYPES = [
  "cohort_days",
  "phases",
  "sessions",
  "missions",
  "speakers",
  "inventory_plan",
  "budget",
  "admissions_roster",
] as const satisfies readonly ImportType[];
export type SupportedImportType = (typeof IMPORT_TYPES)[number];

/**
 * All import types handled by `public.execute_import_job` (includes
 * `github_repositories`, which has its own staging flow).
 */
export const EXECUTABLE_IMPORT_TYPES = [
  ...IMPORT_TYPES,
  "github_repositories",
] as const satisfies readonly ImportType[];

export function isSupportedExecutableImportType(
  value: string,
): value is ImportType {
  return (EXECUTABLE_IMPORT_TYPES as readonly string[]).includes(value);
}

export const IMPORT_STATUSES: readonly ImportStatus[] = [
  "draft",
  "validated",
  "approved",
  "running",
  "completed",
  "failed",
  "partially_failed",
  "cancelled",
] as const;

export const IMPORT_ROW_ACTIONS: readonly ImportRowAction[] = [
  "create",
  "update",
  "skip",
  "conflict",
] as const;

export const IMPORT_ROW_STATUSES: readonly ImportRowStatus[] = [
  "pending",
  "applied",
  "failed",
  "skipped",
] as const;

// -----------------------------------------------------------------------------
// Domain Interfaces
// -----------------------------------------------------------------------------

export interface ImportPreviewStats {
  totalRows: number;
  additions: number;
  updates: number;
  skips: number;
  conflicts: number;
  errors?: string[];
}

export interface ImportJobItem {
  id: string;
  importType: ImportType;
  sourceReference: string;
  sourceChecksum: string | null;
  cohortId: string | null;
  cohortCode?: string | null;
  cohortName?: string | null;
  status: ImportStatus;
  preview: ImportPreviewStats | null;
  errorSummary: string | null;
  requestedBy: string;
  requesterName?: string | null;
  requesterEmail?: string | null;
  approvedBy: string | null;
  approverName?: string | null;
  approverEmail?: string | null;
  approvedAt: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  rowsCount?: number;
}

export interface ImportJobRowItem {
  id: string;
  jobId: string;
  rowNumber: number;
  sourceKey: string | null;
  action: ImportRowAction;
  status: ImportRowStatus;
  targetTable: string | null;
  targetId: string | null;
  payload: Record<string, unknown>;
  error: string | null;
}

export interface ImportJobDetail {
  job: ImportJobItem;
  rows: ImportJobRowItem[];
  canApprove: boolean;
  canExecute: boolean;
  canCancel: boolean;
  currentUserRole: string | null;
  currentUserId: string;
}

export interface ImportActionResult {
  success: boolean;
  error?: string;
  jobId?: string;
}

// -----------------------------------------------------------------------------
// Row Level Zod Schemas for Curriculum & Programme Datasets
// -----------------------------------------------------------------------------

export const rosterRowSchema = z.strictObject({
  email: z.string().trim().toLowerCase().email().max(320),
  academic_year: z
    .union([
      z.number(),
      z
        .string()
        .regex(/^[1-4]$/)
        .transform(Number),
    ])
    .pipe(z.number().int().min(1).max(4)),
});

export const cohortDaysRowSchema = z.strictObject({
  day_number: z.coerce
    .number()
    .int("Day number must be an integer")
    .min(1, "Day number must be at least 1")
    .max(180, "Cohort duration capped at 180 days"),
  phase_sequence: z.coerce.number().int().positive().optional().nullable(),
  title: z
    .string()
    .trim()
    .min(1, "Title is required")
    .max(300, "Title cannot exceed 300 characters"),
  planned_minutes: z.coerce
    .number()
    .int("Planned minutes must be an integer")
    .min(0, "Planned minutes cannot be negative")
    .max(1440, "Planned minutes cannot exceed 24 hours")
    .default(120),
  notes: z
    .string()
    .trim()
    .max(2000, "Notes cannot exceed 2000 characters")
    .optional()
    .nullable(),
});

export type CohortDaysRowInput = z.infer<typeof cohortDaysRowSchema>;

export const phasesRowSchema = z
  .strictObject({
    sequence: z.coerce
      .number()
      .int("Sequence must be an integer")
      .positive("Sequence must be positive"),
    name: z
      .string()
      .trim()
      .min(1, "Phase name is required")
      .max(200, "Phase name cannot exceed 200 characters"),
    summary: z
      .string()
      .trim()
      .max(2000, "Summary cannot exceed 2000 characters")
      .optional()
      .nullable(),
    start_day: z.coerce
      .number()
      .int()
      .positive("Start day must be greater than 0")
      .max(180),
    end_day: z.coerce
      .number()
      .int()
      .positive("End day must be greater than 0")
      .max(180),
  })
  .refine((data) => data.end_day >= data.start_day, {
    message: "End day must be greater than or equal to start day",
    path: ["end_day"],
  });

export type PhasesRowInput = z.infer<typeof phasesRowSchema>;

export const sessionsRowSchema = z.strictObject({
  code: z
    .string()
    .trim()
    .regex(
      /^S[0-9]{2,3}$/,
      "Code must follow session format (e.g., S01 or S101)",
    ),
  sequence: z.coerce
    .number()
    .int("Sequence must be an integer")
    .positive("Sequence must be positive"),
  day_number: z.coerce
    .number()
    .int()
    .min(1, "Day number must be at least 1")
    .max(180, "Day number cannot exceed 180"),
  track_code: z.string().trim().max(50).optional().nullable(),
  title: z
    .string()
    .trim()
    .min(1, "Title is required")
    .max(300, "Title cannot exceed 300 characters"),
  objectives: z
    .string()
    .trim()
    .max(2000, "Objectives cannot exceed 2000 characters")
    .optional()
    .nullable(),
  audience: z.enum(["cohort", "public", "track"]).default("cohort"),
  status: z.literal("draft").default("draft"),
});

export type SessionsRowInput = z.infer<typeof sessionsRowSchema>;

export const missionsRowSchema = z.strictObject({
  code: z
    .string()
    .trim()
    .regex(
      /^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$/,
      "Code must be 1-40 alphanumeric characters (hyphens/underscores allowed)",
    ),
  day_number: z.coerce
    .number()
    .int("Day number must be an integer")
    .min(1, "Day number must be at least 1")
    .max(180, "Day number cannot exceed 180"),
  track_code: z.string().trim().max(50).optional().nullable(),
  session_code: z
    .string()
    .trim()
    .regex(
      /^S[0-9]{2,3}$/,
      "Session code must follow session format (e.g., S01 or S101)",
    )
    .optional()
    .nullable(),
  kind: z.enum(["required", "elective", "catch_up"]).default("required"),
  title: z
    .string()
    .trim()
    .min(1, "Title is required")
    .max(300, "Title cannot exceed 300 characters"),
  objective: z
    .string()
    .trim()
    .max(4000, "Objective cannot exceed 4000 characters")
    .optional()
    .nullable(),
  evidence_requirements: z
    .string()
    .trim()
    .max(4000, "Evidence requirements cannot exceed 4000 characters")
    .optional()
    .nullable(),
  difficulty: z.enum(["foundation", "standard", "stretch"]).default("standard"),
  estimated_minutes: z.coerce
    .number()
    .int("Estimated minutes must be an integer")
    .min(0, "Estimated minutes cannot be negative")
    .max(1440, "Estimated minutes cannot exceed 24 hours")
    .optional()
    .nullable(),
  due_day_number: z.coerce
    .number()
    .int("Due day number must be an integer")
    .min(1, "Due day number must be at least 1")
    .max(180, "Due day number cannot exceed 180")
    .optional()
    .nullable(),
});

export type MissionsRowInput = z.infer<typeof missionsRowSchema>;

export const speakersRowSchema = z.strictObject({
  session_code: z
    .string()
    .trim()
    .regex(
      /^S[0-9]{2,3}$/,
      "Session code must follow session format (e.g., S01 or S101)",
    ),
  display_name: z
    .string()
    .trim()
    .min(1, "Display name is required")
    .max(200, "Display name cannot exceed 200 characters"),
  kind: z.enum(["internal", "external"]),
  status: z.literal("proposed").default("proposed"),
  public_bio: z
    .string()
    .trim()
    .max(2000, "Public bio cannot exceed 2000 characters")
    .optional()
    .nullable(),
  is_backup: z
    .union([
      z.boolean(),
      z.enum(["true", "false"]).transform((v) => v === "true"),
    ])
    .default(false),
});

export type SpeakersRowInput = z.infer<typeof speakersRowSchema>;

export const inventoryPlanRowSchema = z.strictObject({
  sku: z
    .string()
    .trim()
    .min(1, "SKU is required")
    .max(64, "SKU cannot exceed 64 characters"),
  proposed_quantity: z.coerce
    .number()
    .int("Proposed quantity must be an integer")
    .min(0, "Proposed quantity cannot be negative"),
  proposed_unit_cost: z.coerce
    .number()
    .min(0, "Proposed unit cost cannot be negative")
    .optional()
    .nullable(),
  notes: z
    .string()
    .trim()
    .max(2000, "Notes cannot exceed 2000 characters")
    .optional()
    .nullable(),
  variant_id: z
    .string()
    .uuid("Variant ID must be a valid UUID")
    .optional()
    .nullable(),
});

export type InventoryPlanRowInput = z.infer<typeof inventoryPlanRowSchema>;

export {
  budgetImportRowSchema as budgetRowSchema,
  type BudgetImportRow as BudgetRowInput,
} from "@/features/rewards/procurement/budget-import-contract";

// Generic schema for creating an import job
export const createImportJobSchema = z.strictObject({
  cohortId: z.string().uuid("Cohort ID must be a valid UUID"),
  importType: z.enum(IMPORT_TYPES),
  sourceReference: z
    .string()
    .trim()
    .min(1, "Source reference (filename/URL) is required")
    .max(300, "Source reference cannot exceed 300 characters"),
  sourceChecksum: z.string().trim().max(128).optional().nullable(),
  rawContent: z
    .string()
    .min(1, "File content is empty")
    .max(2_000_000, "Import exceeds the file size limit"),
  format: z.enum(["csv", "json"]).default("csv"),
});

export type CreateImportJobInput = z.infer<typeof createImportJobSchema>;
