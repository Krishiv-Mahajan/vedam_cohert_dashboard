import { z } from "zod";
import type { Database } from "@/types/database";

export type CohortStatus = Database["public"]["Enums"]["cohort_status"];
export type CalendarVersionStatus =
  Database["public"]["Enums"]["calendar_version_status"];
export type CohortTrackStatus =
  Database["public"]["Enums"]["cohort_track_status"];

export const COHORT_STATUSES: readonly CohortStatus[] = [
  "draft",
  "scheduled",
  "active",
  "paused",
  "completed",
  "archived",
] as const;

export const CALENDAR_VERSION_STATUSES: readonly CalendarVersionStatus[] = [
  "draft",
  "approved",
  "superseded",
] as const;

export const COHORT_TRACK_STATUSES: readonly CohortTrackStatus[] = [
  "planned",
  "open",
  "full",
  "closed",
] as const;

export const VALID_ACADEMIC_YEARS = [1, 2, 3, 4, 5] as const;

/**
 * Standard IANA timezones frequently used or supported by the programme.
 * Launch decision D03 defines the authoritative operational timezone.
 */
export const COMMON_TIMEZONES = [
  "Asia/Kolkata",
  "America/Los_Angeles",
  "America/New_York",
  "UTC",
  "Europe/London",
  "Asia/Singapore",
] as const;

// -----------------------------------------------------------------------------
// Domain Models
// -----------------------------------------------------------------------------

export interface CohortPauseItem {
  id: string;
  calendarVersionId: string;
  startDate: string;
  endDate: string;
  reason: string;
  createdBy: string;
  creatorName?: string | null;
  createdAt: string;
}

export interface CohortCalendarVersionSummary {
  id: string;
  versionNumber: number;
  status: CalendarVersionStatus;
  startDate: string;
  timezone: string;
  changeReason: string;
  draftedBy: string;
  drafterName?: string | null;
  approvedBy: string | null;
  approverName?: string | null;
  approvedAt: string | null;
  pausesCount: number;
}

export interface CohortItem {
  id: string;
  code: string;
  name: string;
  intakeNumber: number;
  status: CohortStatus;
  eligibleAcademicYears: number[];
  plannedDays: number;
  plannedSessions: number;
  summary: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  approvedCalendar?: CohortCalendarVersionSummary | null;
  currentProgrammeDay?: number | null;
  tracksCount: number;
  totalCapacity: number;
  isD03Resolved: boolean;
}

export interface CohortPhaseItem {
  id: string;
  cohortId: string;
  sequence: number;
  name: string;
  summary: string | null;
  startDay: number;
  endDay: number;
  dayCount: number;
}

export interface CohortTrackDetailItem {
  id: string; // cohort_tracks.id
  cohortId: string;
  trackId: string;
  code: string;
  name: string;
  summary: string | null;
  sortOrder: number;
  status: CohortTrackStatus;
  capacity: number | null;
  enrolledCount: number;
}

export interface CohortDayItem {
  id: string;
  cohortId: string;
  dayNumber: number;
  phaseId: string | null;
  phaseName?: string | null;
  title: string | null;
  plannedMinutes: number;
  notes: string | null;
  calendarDate?: string | null;
  isBreak?: boolean;
}

export interface CohortCalendarVersionDetail extends CohortCalendarVersionSummary {
  cohortId: string;
  createdAt: string;
  updatedAt: string;
  pauses: CohortPauseItem[];
}

export interface CohortCallerCapabilities {
  canEditCohort: boolean;
  canDraftCalendar: boolean;
  canApproveCalendar: boolean;
  canManageTracks: boolean;
  canPauseCohort: boolean;
  isProgrammeDirector: boolean;
  isCurriculumLead: boolean;
}

export interface CohortDetail extends CohortItem {
  calendarVersions: CohortCalendarVersionDetail[];
  phases: CohortPhaseItem[];
  tracks: CohortTrackDetailItem[];
  daysCount: number;
  maxDayNumber: number;
  d03Decision: {
    code: string;
    title: string;
    status: "open" | "resolved";
    resolutionNotes?: string | null;
  } | null;
  callerCapabilities: CohortCallerCapabilities;
}

export interface CohortActionResult<T = void> {
  success: boolean;
  error?: string;
  data?: T;
  fieldErrors?: Record<string, string>;
}

// -----------------------------------------------------------------------------
// Validation Schemas
// -----------------------------------------------------------------------------

export const createCohortSchema = z
  .object({
    code: z
      .string()
      .trim()
      .regex(
        /^[A-Z0-9][A-Z0-9_-]{1,31}$/,
        "Code must be 2-32 uppercase alphanumeric characters, hyphens or underscores (e.g. C01, COHORT_2027)",
      ),
    name: z
      .string()
      .trim()
      .min(1, "Name is required")
      .max(200, "Name must not exceed 200 characters"),
    intakeNumber: z
      .number()
      .int("Intake number must be an integer")
      .positive("Intake number must be positive"),
    eligibleAcademicYears: z
      .array(z.number().int().min(1).max(5))
      .min(1, "At least one academic year is required"),
    plannedDays: z
      .number()
      .int()
      .positive("Planned days must be positive")
      .default(180),
    plannedSessions: z
      .number()
      .int()
      .positive("Planned sessions must be positive")
      .default(26),
    summary: z
      .string()
      .trim()
      .max(2000, "Summary must not exceed 2000 characters")
      .optional()
      .nullable(),
  })
  .refine(
    (data) => {
      // Cohort 01 is a mixed Year 1 / Year 2 intake; later intakes admit first-years only.
      if (data.intakeNumber > 1) {
        return (
          data.eligibleAcademicYears.length === 1 &&
          data.eligibleAcademicYears[0] === 1
        );
      }
      return true;
    },
    {
      message:
        "Later intakes (intake > 1) must admit first-year students only (Year 1).",
      path: ["eligibleAcademicYears"],
    },
  );

export type CreateCohortInput = z.infer<typeof createCohortSchema>;

export const updateCohortSettingsSchema = z.object({
  cohortId: z.string().uuid("Invalid cohort ID"),
  name: z
    .string()
    .trim()
    .min(1, "Name is required")
    .max(200, "Name must not exceed 200 characters"),
  summary: z
    .string()
    .trim()
    .max(2000, "Summary must not exceed 2000 characters")
    .optional()
    .nullable(),
  // Modifiable only while in draft status:
  intakeNumber: z.number().int().positive().optional(),
  eligibleAcademicYears: z
    .array(z.number().int().min(1).max(5))
    .min(1)
    .optional(),
  plannedDays: z.number().int().positive().optional(),
  plannedSessions: z.number().int().positive().optional(),
});

export type UpdateCohortSettingsInput = z.infer<
  typeof updateCohortSettingsSchema
>;

export const draftCalendarVersionSchema = z.object({
  cohortId: z.string().uuid("Invalid cohort ID"),
  startDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Start date must be in YYYY-MM-DD format"),
  timezone: z
    .string()
    .trim()
    .min(1, "Timezone is required")
    .max(100, "Timezone must not exceed 100 characters"),
  changeReason: z
    .string()
    .trim()
    .min(1, "Change reason is required")
    .max(2000, "Change reason must not exceed 2000 characters"),
});

export type DraftCalendarVersionInput = z.infer<
  typeof draftCalendarVersionSchema
>;

export const addCalendarPauseSchema = z
  .object({
    calendarVersionId: z.string().uuid("Invalid calendar version ID"),
    startDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Start date must be in YYYY-MM-DD format"),
    endDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "End date must be in YYYY-MM-DD format"),
    reason: z
      .string()
      .trim()
      .min(1, "Reason is required")
      .max(2000, "Reason must not exceed 2000 characters"),
  })
  .refine(
    (data) => {
      return data.endDate >= data.startDate;
    },
    {
      message: "End date must be greater than or equal to start date",
      path: ["endDate"],
    },
  );

export type AddCalendarPauseInput = z.infer<typeof addCalendarPauseSchema>;

export const approveCohortCalendarSchema = z.object({
  calendarVersionId: z.string().uuid("Invalid calendar version ID"),
});

export type ApproveCohortCalendarInput = z.infer<
  typeof approveCohortCalendarSchema
>;

export const updateCohortTrackCapacitySchema = z.object({
  cohortTrackId: z.string().uuid("Invalid cohort track ID"),
  cohortId: z.string().uuid("Invalid cohort ID"),
  capacity: z
    .number()
    .int("Capacity must be an integer")
    .positive("Capacity must be positive")
    .nullable()
    .optional(),
  status: z.enum(
    COHORT_TRACK_STATUSES as [CohortTrackStatus, ...CohortTrackStatus[]],
  ),
});

export type UpdateCohortTrackCapacityInput = z.infer<
  typeof updateCohortTrackCapacitySchema
>;

export const transitionCohortStatusSchema = z.object({
  cohortId: z.string().uuid("Invalid cohort ID"),
  targetStatus: z.enum(COHORT_STATUSES as [CohortStatus, ...CohortStatus[]]),
  reason: z.string().trim().max(2000).optional(),
});

export type TransitionCohortStatusInput = z.infer<
  typeof transitionCohortStatusSchema
>;

// ============================================================================
// Validation Helpers
// ============================================================================

export interface CohortValidationOutcome<T> {
  valid: boolean;
  data?: T;
  error?: string;
  fieldErrors?: Record<string, string[]>;
}

function formatZodCohortErrors<T>(
  error: z.ZodError,
): CohortValidationOutcome<T> {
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

export function validateCreateCohortInput(
  input: unknown,
): CohortValidationOutcome<CreateCohortInput> {
  const result = createCohortSchema.safeParse(input);
  if (!result.success) return formatZodCohortErrors(result.error);
  return { valid: true, data: result.data };
}

export function validateUpdateCohortSettingsInput(
  input: unknown,
): CohortValidationOutcome<UpdateCohortSettingsInput> {
  const result = updateCohortSettingsSchema.safeParse(input);
  if (!result.success) return formatZodCohortErrors(result.error);
  return { valid: true, data: result.data };
}

export function validateDraftCalendarVersionInput(
  input: unknown,
): CohortValidationOutcome<DraftCalendarVersionInput> {
  const result = draftCalendarVersionSchema.safeParse(input);
  if (!result.success) return formatZodCohortErrors(result.error);
  return { valid: true, data: result.data };
}

export function validateAddCalendarPauseInput(
  input: unknown,
): CohortValidationOutcome<AddCalendarPauseInput> {
  const result = addCalendarPauseSchema.safeParse(input);
  if (!result.success) return formatZodCohortErrors(result.error);
  return { valid: true, data: result.data };
}

export function validateApproveCohortCalendarInput(
  input: unknown,
): CohortValidationOutcome<ApproveCohortCalendarInput> {
  const result = approveCohortCalendarSchema.safeParse(input);
  if (!result.success) return formatZodCohortErrors(result.error);
  return { valid: true, data: result.data };
}

export function validateUpdateCohortTrackCapacityInput(
  input: unknown,
): CohortValidationOutcome<UpdateCohortTrackCapacityInput> {
  const result = updateCohortTrackCapacitySchema.safeParse(input);
  if (!result.success) return formatZodCohortErrors(result.error);
  return { valid: true, data: result.data };
}

export function validateTransitionCohortStatusInput(
  input: unknown,
): CohortValidationOutcome<TransitionCohortStatusInput> {
  const result = transitionCohortStatusSchema.safeParse(input);
  if (!result.success) return formatZodCohortErrors(result.error);
  return { valid: true, data: result.data };
}
