import type { Database } from "@/types/database";

export type ApplicationStatus =
  Database["public"]["Enums"]["application_status"];

export interface ApplicationDraft {
  id: string;
  applicant_id: string;
  cohort_id: string;
  academic_year: number;
  institution_name: string | null;
  institutional_identity_id: string | null;
  programme_of_study: string | null;
  statement: string | null;
  consent_policy_version_id: string | null;
  consent_given_at: string | null;
  status: ApplicationStatus;
  submitted_at: string | null;
  decided_by: string | null;
  decided_at: string | null;
  decision_reason: string | null;
  created_at: string;
  updated_at: string;
}

export interface ApplicationStatusEvent {
  id: string;
  application_id: string;
  from_status: ApplicationStatus | null;
  to_status: ApplicationStatus;
  actor_id: string | null;
  reason: string | null;
  created_at: string;
}

export interface CohortOption {
  id: string;
  code: string;
  name: string;
  intake_number: number;
  status: Database["public"]["Enums"]["cohort_status"];
  eligible_academic_years: number[];
  planned_days: number;
  planned_sessions: number;
  summary: string | null;
}

export interface SaveDraftInput {
  id?: string | null;
  cohort_id: string;
  academic_year: number;
  institution_name?: string | null;
  programme_of_study?: string | null;
  statement?: string | null;
}

export interface SaveDraftResult {
  success: boolean;
  data?: {
    id: string;
    status: ApplicationStatus;
    updated_at: string;
  };
  error?: string;
  fieldErrors?: Record<string, string>;
  isLocked?: boolean;
}

/**
 * Validates draft application input against database constraints and cohort rules.
 * Strictly allowlists input fields and rejects unknown properties.
 */
export function validateDraftInput(
  input: unknown,
  eligibleAcademicYears?: number[],
): {
  valid: boolean;
  data?: SaveDraftInput;
  fieldErrors?: Record<string, string>;
} {
  const fieldErrors: Record<string, string> = {};

  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return {
      valid: false,
      fieldErrors: { form: "Invalid application submission payload." },
    };
  }

  const raw = input as Record<string, unknown>;

  // Reject unexpected keys (Field allowlisting)
  const ALLOWED_KEYS = new Set([
    "id",
    "cohort_id",
    "academic_year",
    "institution_name",
    "programme_of_study",
    "statement",
  ]);

  for (const key of Object.keys(raw)) {
    if (!ALLOWED_KEYS.has(key)) {
      fieldErrors[key] = `Unexpected field '${key}' is not permitted.`;
    }
  }

  // 1. Cohort ID validation
  const cohort_id =
    typeof raw.cohort_id === "string" ? raw.cohort_id.trim() : "";
  if (!cohort_id) {
    fieldErrors.cohort_id = "Please select a cohort.";
  }

  // 2. Academic Year validation (check between 1 and 5)
  const academic_year = Number(raw.academic_year);
  if (
    !Number.isInteger(academic_year) ||
    academic_year < 1 ||
    academic_year > 5
  ) {
    fieldErrors.academic_year =
      "Academic year must be an integer between 1 and 5.";
  } else if (
    eligibleAcademicYears &&
    eligibleAcademicYears.length > 0 &&
    !eligibleAcademicYears.includes(academic_year)
  ) {
    fieldErrors.academic_year = `Selected cohort does not admit year ${academic_year}. Eligible years: ${eligibleAcademicYears.join(", ")}.`;
  }

  // 3. Institution Name validation (max 300 chars)
  let institution_name: string | null = null;
  if (raw.institution_name !== undefined && raw.institution_name !== null) {
    if (typeof raw.institution_name !== "string") {
      fieldErrors.institution_name = "Institution name must be text.";
    } else {
      institution_name = raw.institution_name.trim();
      if (institution_name.length > 300) {
        fieldErrors.institution_name =
          "Institution name cannot exceed 300 characters.";
      }
      if (institution_name.length === 0) {
        institution_name = null;
      }
    }
  }

  // 4. Programme of Study validation (max 300 chars)
  let programme_of_study: string | null = null;
  if (raw.programme_of_study !== undefined && raw.programme_of_study !== null) {
    if (typeof raw.programme_of_study !== "string") {
      fieldErrors.programme_of_study = "Programme of study must be text.";
    } else {
      programme_of_study = raw.programme_of_study.trim();
      if (programme_of_study.length > 300) {
        fieldErrors.programme_of_study =
          "Programme of study cannot exceed 300 characters.";
      }
      if (programme_of_study.length === 0) {
        programme_of_study = null;
      }
    }
  }

  // 5. Statement validation (max 10000 chars)
  let statement: string | null = null;
  if (raw.statement !== undefined && raw.statement !== null) {
    if (typeof raw.statement !== "string") {
      fieldErrors.statement = "Statement must be text.";
    } else {
      statement = raw.statement.trim();
      if (statement.length > 10000) {
        fieldErrors.statement = "Statement cannot exceed 10,000 characters.";
      }
      if (statement.length === 0) {
        statement = null;
      }
    }
  }

  // 6. Optional application ID
  const id = typeof raw.id === "string" && raw.id.trim() ? raw.id.trim() : null;

  if (Object.keys(fieldErrors).length > 0) {
    return { valid: false, fieldErrors };
  }

  return {
    valid: true,
    data: {
      id,
      cohort_id,
      academic_year,
      institution_name,
      programme_of_study,
      statement,
    },
  };
}

// ---------------------------------------------------------------------------
// Admissions Operator Desk (A02) Types & Validation
// ---------------------------------------------------------------------------

export type AdmissionsDecisionStatus =
  "under_review" | "needs_information" | "accepted" | "declined";

export interface AdmissionsApplicationItem {
  id: string;
  applicant_id: string;
  applicant_name: string;
  applicant_display_name: string | null;
  applicant_avatar_url: string | null;
  cohort_id: string;
  cohort_code: string;
  cohort_name: string;
  cohort_eligible_years: number[];
  academic_year: number;
  institution_name: string | null;
  institutional_identity_id: string | null;
  institutional_email: string | null;
  institutional_verified: boolean;
  programme_of_study: string | null;
  statement: string | null;
  consent_policy_version_id: string | null;
  consent_given_at: string | null;
  status: ApplicationStatus;
  submitted_at: string | null;
  decided_by: string | null;
  decided_by_name: string | null;
  decided_at: string | null;
  decision_reason: string | null;
  created_at: string;
  updated_at: string;
  // Conflict / duplicate / eligibility indicators
  is_academic_year_eligible: boolean;
  has_conflict_or_duplicate: boolean;
  conflict_details?: string | null;
  decision_history?: ApplicationStatusEvent[];
}

export interface DecideApplicationInput {
  application_id: string;
  status: AdmissionsDecisionStatus;
  reason?: string | null;
}

export interface DecideApplicationResult {
  success: boolean;
  membershipId?: string | null;
  error?: string;
  fieldErrors?: Record<string, string>;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const VALID_DECISION_STATUSES = new Set<AdmissionsDecisionStatus>([
  "under_review",
  "needs_information",
  "accepted",
  "declined",
]);

/**
 * Validates inputs for the decideApplication server action (F03 / A02).
 * Strictly allowlists fields, enforces required reasons for declines and information requests,
 * and validates UUID format.
 */
export function validateDecideApplicationInput(input: unknown): {
  valid: boolean;
  data?: DecideApplicationInput;
  fieldErrors?: Record<string, string>;
  error?: string;
} {
  const fieldErrors: Record<string, string> = {};

  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return {
      valid: false,
      error: "Invalid admissions decision payload.",
      fieldErrors: { form: "Payload must be an object." },
    };
  }

  const raw = input as Record<string, unknown>;

  // Reject unexpected keys
  const ALLOWED_KEYS = new Set(["application_id", "status", "reason"]);
  for (const key of Object.keys(raw)) {
    if (!ALLOWED_KEYS.has(key)) {
      fieldErrors[key] = `Unexpected field: '${key}'.`;
    }
  }

  // 1. Application ID validation
  if (!raw.application_id || typeof raw.application_id !== "string") {
    fieldErrors.application_id = "Application ID is required.";
  } else {
    const trimmedId = raw.application_id.trim();
    if (!UUID_REGEX.test(trimmedId)) {
      fieldErrors.application_id = "Application ID must be a valid UUID.";
    }
  }

  // 2. Status validation
  if (!raw.status || typeof raw.status !== "string") {
    fieldErrors.status = "Decision status is required.";
  } else if (
    !VALID_DECISION_STATUSES.has(raw.status as AdmissionsDecisionStatus)
  ) {
    fieldErrors.status = `Status must be one of: ${Array.from(VALID_DECISION_STATUSES).join(", ")}.`;
  }

  const status = raw.status as AdmissionsDecisionStatus;

  // 3. Reason validation
  let reason: string | null = null;
  if (raw.reason !== undefined && raw.reason !== null) {
    if (typeof raw.reason !== "string") {
      fieldErrors.reason = "Reason must be text.";
    } else {
      reason = raw.reason.trim();
      if (reason.length > 2000) {
        fieldErrors.reason = "Decision reason cannot exceed 2,000 characters.";
      }
      if (reason.length === 0) {
        reason = null;
      }
    }
  }

  // Feature Book & DB constraint: A decline strictly requires a reason
  if (status === "declined" && (!reason || reason.length === 0)) {
    fieldErrors.reason =
      "A reason must be provided when declining an application.";
  }

  // When requesting additional information, a descriptive explanation is required
  if (status === "needs_information" && (!reason || reason.length === 0)) {
    fieldErrors.reason =
      "Please specify the additional information or clarification requested.";
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {
      valid: false,
      error: "Please correct the highlighted fields.",
      fieldErrors,
    };
  }

  return {
    valid: true,
    data: {
      application_id: (raw.application_id as string).trim(),
      status,
      reason,
    },
  };
}
