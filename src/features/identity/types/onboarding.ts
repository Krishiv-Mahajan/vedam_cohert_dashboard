import type { Database } from "@/types/database";

export type DiagnosticStatus = Database["public"]["Enums"]["diagnostic_status"];
export type ReadinessPathway = Database["public"]["Enums"]["readiness_pathway"];

export interface DiagnosticAttempt {
  id: string;
  membership_id: string;
  attempt_number: number;
  status: DiagnosticStatus;
  git_evidence: string | null;
  code_evidence: string | null;
  debugging_evidence: string | null;
  submitted_at: string | null;
  recommended_pathway: ReadinessPathway | null;
  feedback: string | null;
  reattempt_plan: string | null;
  assessed_by: string | null;
  assessed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PathwayAssignment {
  id: string;
  membership_id: string;
  pathway: ReadinessPathway;
  reason: string;
  diagnostic_attempt_id: string | null;
  assigned_by: string;
  started_at: string;
  ended_at: string | null;
}

export type OnboardingStepCategory =
  "environment" | "git" | "runtime" | "verification";

export interface SetupChecklistItem {
  id: string;
  category: OnboardingStepCategory;
  title: string;
  description: string;
  commandSnippet?: string;
  required: boolean;
}

export interface OnboardingStepRecord {
  id: string;
  cohort_id: string | null;
  slug: string;
  category: OnboardingStepCategory;
  title: string;
  description: string;
  command_snippet: string | null;
  required: boolean;
  sort_order: number;
  is_active: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface OnboardingStepCompletionRecord {
  id: string;
  membership_id: string;
  step_id: string;
  completed_at: string;
  completed_by: string;
}

export interface StudentSetupProgressSummary {
  membershipId: string;
  userId: string;
  displayName: string;
  membershipStatus: string;
  totalActiveSteps: number;
  completedCount: number;
  requiredCount: number;
  completedRequiredCount: number;
  completedStepIds: string[];
  lastCompletedAt: string | null;
}

export interface ToggleOnboardingStepInput {
  membership_id: string;
  step_id: string;
  completed: boolean;
}

export interface ToggleOnboardingStepResult {
  success: boolean;
  data?: {
    membership_id: string;
    step_id: string;
    completed: boolean;
    completed_at: string | null;
  };
  error?: string;
  fieldErrors?: Record<string, string>;
}

export interface SaveOnboardingStepInput {
  step_id?: string | null;
  cohort_id?: string | null;
  title: string;
  description: string;
  category: OnboardingStepCategory;
  command_snippet?: string | null;
  required: boolean;
  sort_order: number;
  is_active?: boolean;
  reason?: string | null;
}

export interface SaveOnboardingStepResult {
  success: boolean;
  step?: OnboardingStepRecord;
  error?: string;
  fieldErrors?: Record<string, string>;
}

export interface SaveDiagnosticInput {
  attempt_id?: string | null;
  membership_id: string;
  git_evidence?: string | null;
  code_evidence?: string | null;
  debugging_evidence?: string | null;
  submit?: boolean;
}

export interface SaveDiagnosticResult {
  success: boolean;
  data?: {
    id: string;
    attempt_number: number;
    status: DiagnosticStatus;
    submitted_at: string | null;
  };
  error?: string;
  fieldErrors?: Record<string, string>;
}

export interface StartReattemptInput {
  membership_id: string;
}

export interface StartReattemptResult {
  success: boolean;
  data?: {
    attempt_id: string;
    attempt_number: number;
    status: DiagnosticStatus;
    is_new: boolean;
  };
  error?: string;
  fieldErrors?: Record<string, string>;
}

/**
 * Standard developer setup checklist for the 180-day software cohort (Days 0–14).
 * Static, config-driven developer guidance per Feature Book F04 / S06.
 */
export const ONBOARDING_SETUP_ITEMS: SetupChecklistItem[] = [
  {
    id: "terminal-shell",
    category: "environment",
    title: "Configure Unix Terminal & Shell",
    description:
      "Ensure a POSIX-compliant terminal environment (macOS Terminal/iTerm2, Linux bash/zsh, or Windows WSL2).",
    commandSnippet: "echo $SHELL && uname -a",
    required: true,
  },
  {
    id: "git-config",
    category: "git",
    title: "Configure Git Identity & Line Endings",
    description:
      "Configure your Git user name, registered email address, and global line ending preferences.",
    commandSnippet:
      'git config --global user.name "Your Name" && git config --global user.email "your.email@vedam.org"',
    required: true,
  },
  {
    id: "ssh-key",
    category: "git",
    title: "Generate and Test SSH Key",
    description:
      "Create an Ed25519 SSH keypair for authenticating repository pushes and verify connectivity.",
    commandSnippet:
      'ssh-keygen -t ed25519 -C "your.email@vedam.org" && ssh -T git@github.com',
    required: true,
  },
  {
    id: "editor-setup",
    category: "environment",
    title: "Install Code Editor & Extensions",
    description:
      "Install your development editor (VS Code, Cursor, Neovim) with TypeScript, ESLint, and Prettier formatting.",
    required: true,
  },
  {
    id: "node-runtime",
    category: "runtime",
    title: "Install Node.js & npm Package Manager",
    description:
      "Install LTS Node.js (v20+ or v22+) and verify that npm is accessible on your system PATH.",
    commandSnippet: "node -v && npm -v",
    required: true,
  },
  {
    id: "docker-runtime",
    category: "runtime",
    title: "Install Container Runtime (Docker / Podman)",
    description:
      "Install Docker Desktop, OrbStack, or Podman for running local PostgreSQL databases and service containers.",
    commandSnippet: "docker --version && docker compose version",
    required: true,
  },
  {
    id: "supabase-cli",
    category: "runtime",
    title: "Install Supabase CLI",
    description:
      "Install the official Supabase CLI for local database development, migrations, and pgTAP testing.",
    commandSnippet: "supabase --version",
    required: false,
  },
  {
    id: "verify-environment",
    category: "verification",
    title: "Clone Sample Repository & Execute Build",
    description:
      "Clone a sample Next.js / TypeScript repository, run npm install, and verify zero build warnings.",
    commandSnippet: "npm install && npm run build",
    required: true,
  },
];

/**
 * Validates diagnostic practical submission evidence.
 */
export function validateDiagnosticInput(input: unknown): {
  valid: boolean;
  data?: SaveDiagnosticInput;
  fieldErrors?: Record<string, string>;
} {
  const fieldErrors: Record<string, string> = {};

  if (!input || typeof input !== "object") {
    return {
      valid: false,
      fieldErrors: { form: "Invalid diagnostic payload." },
    };
  }

  const raw = input as Record<string, unknown>;

  const membership_id =
    typeof raw.membership_id === "string" ? raw.membership_id.trim() : "";
  if (!membership_id) {
    fieldErrors.membership_id = "Missing cohort membership identifier.";
  }

  let git_evidence: string | null = null;
  if (raw.git_evidence !== undefined && raw.git_evidence !== null) {
    if (typeof raw.git_evidence !== "string") {
      fieldErrors.git_evidence = "Git evidence must be text.";
    } else {
      const trimmed = raw.git_evidence.trim();
      if (trimmed.length > 2000) {
        fieldErrors.git_evidence =
          "Git evidence cannot exceed 2,000 characters.";
      } else if (trimmed.length > 0) {
        git_evidence = trimmed;
      }
    }
  }

  let code_evidence: string | null = null;
  if (raw.code_evidence !== undefined && raw.code_evidence !== null) {
    if (typeof raw.code_evidence !== "string") {
      fieldErrors.code_evidence = "Code evidence must be text.";
    } else {
      const trimmed = raw.code_evidence.trim();
      if (trimmed.length > 5000) {
        fieldErrors.code_evidence =
          "Code evidence cannot exceed 5,000 characters.";
      } else if (trimmed.length > 0) {
        code_evidence = trimmed;
      }
    }
  }

  let debugging_evidence: string | null = null;
  if (raw.debugging_evidence !== undefined && raw.debugging_evidence !== null) {
    if (typeof raw.debugging_evidence !== "string") {
      fieldErrors.debugging_evidence = "Debugging evidence must be text.";
    } else {
      const trimmed = raw.debugging_evidence.trim();
      if (trimmed.length > 5000) {
        fieldErrors.debugging_evidence =
          "Debugging evidence cannot exceed 5,000 characters.";
      } else if (trimmed.length > 0) {
        debugging_evidence = trimmed;
      }
    }
  }

  const submit = Boolean(raw.submit);
  if (submit) {
    // If submitting, require evidence in at least one category
    if (!git_evidence && !code_evidence && !debugging_evidence) {
      fieldErrors.evidence =
        "You must provide at least one piece of evidence (Git, Code, or Debugging) before submitting.";
    }
  }

  const attempt_id =
    typeof raw.attempt_id === "string" && raw.attempt_id.trim()
      ? raw.attempt_id.trim()
      : null;

  if (Object.keys(fieldErrors).length > 0) {
    return { valid: false, fieldErrors };
  }

  return {
    valid: true,
    data: {
      attempt_id,
      membership_id,
      git_evidence,
      code_evidence,
      debugging_evidence,
      submit,
    },
  };
}

export interface StaffDiagnosticItem {
  id: string;
  membership_id: string;
  attempt_number: number;
  status: DiagnosticStatus;
  git_evidence: string | null;
  code_evidence: string | null;
  debugging_evidence: string | null;
  submitted_at: string | null;
  recommended_pathway: ReadinessPathway | null;
  feedback: string | null;
  reattempt_plan: string | null;
  assessed_by: string | null;
  assessed_at: string | null;
  created_at: string;
  updated_at: string;
  member: {
    id: string;
    cohort_id: string;
    user_id: string;
    status: string;
    joined_at: string;
    profile: {
      id: string;
      display_name: string | null;
      avatar_url: string | null;
    } | null;
  };
  current_pathway?: {
    id: string;
    pathway: ReadinessPathway;
    reason: string;
    started_at: string;
  } | null;
}

export interface CohortDiagnosticsFilter {
  cohortId: string;
  status?: DiagnosticStatus | "all" | "pending";
  searchQuery?: string;
}

export interface CohortDiagnosticsSummary {
  total: number;
  pending: number;
  assessed: number;
  draft: number;
  foundationCount: number;
  acceleratedCount: number;
}

export interface CohortDiagnosticsQueryResult {
  diagnostics: StaffDiagnosticItem[];
  summary: CohortDiagnosticsSummary;
  cohort: {
    id: string;
    name: string;
  } | null;
}

export interface AssessDiagnosticInput {
  attempt_id: string;
  membership_id?: string;
  cohort_id?: string;
  pathway: ReadinessPathway;
  feedback: string;
  reattempt_plan?: string | null;
  reason?: string | null;
}

export interface AssessDiagnosticResult {
  success: boolean;
  data?: {
    attempt_id: string;
    membership_id: string;
    cohort_id: string;
    pathway: ReadinessPathway;
    pathway_assignment_id: string;
    assessed_by: string;
    assessed_at: string;
  };
  error?: string;
  fieldErrors?: Record<string, string>;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function validateAssessDiagnosticInput(raw: unknown): {
  valid: boolean;
  data?: AssessDiagnosticInput;
  fieldErrors?: Record<string, string>;
} {
  const fieldErrors: Record<string, string> = {};

  if (!raw || typeof raw !== "object") {
    return { valid: false, fieldErrors: { general: "Invalid input payload." } };
  }

  const payload = raw as Record<string, unknown>;

  if (
    typeof payload.attempt_id !== "string" ||
    !UUID_REGEX.test(payload.attempt_id.trim())
  ) {
    fieldErrors.attempt_id = "A valid diagnostic attempt ID is required.";
  }

  const pathway = payload.pathway;
  if (pathway !== "foundation" && pathway !== "accelerated") {
    fieldErrors.pathway =
      "Pathway must be either 'foundation' or 'accelerated'.";
  }

  let feedback = "";
  if (
    typeof payload.feedback !== "string" ||
    payload.feedback.trim().length === 0
  ) {
    fieldErrors.feedback = "Assessment feedback is required.";
  } else {
    feedback = payload.feedback.trim();
    if (feedback.length < 5) {
      fieldErrors.feedback =
        "Assessment feedback must be at least 5 characters.";
    } else if (feedback.length > 5000) {
      fieldErrors.feedback =
        "Assessment feedback cannot exceed 5,000 characters.";
    }
  }

  let reattempt_plan: string | null = null;
  if (
    payload.reattempt_plan !== undefined &&
    payload.reattempt_plan !== null &&
    typeof payload.reattempt_plan === "string"
  ) {
    const trimmed = payload.reattempt_plan.trim();
    if (trimmed.length > 5000) {
      fieldErrors.reattempt_plan =
        "Reattempt plan cannot exceed 5,000 characters.";
    } else if (trimmed.length > 0) {
      reattempt_plan = trimmed;
    }
  }

  let reason: string | null = null;
  if (
    payload.reason !== undefined &&
    payload.reason !== null &&
    typeof payload.reason === "string"
  ) {
    const trimmed = payload.reason.trim();
    if (trimmed.length > 2000) {
      fieldErrors.reason = "Reason cannot exceed 2,000 characters.";
    } else if (trimmed.length > 0) {
      reason = trimmed;
    }
  }

  let membership_id: string | undefined;
  if (
    typeof payload.membership_id === "string" &&
    payload.membership_id.trim()
  ) {
    if (UUID_REGEX.test(payload.membership_id.trim())) {
      membership_id = payload.membership_id.trim();
    } else {
      fieldErrors.membership_id = "Invalid membership ID.";
    }
  }

  let cohort_id: string | undefined;
  if (typeof payload.cohort_id === "string" && payload.cohort_id.trim()) {
    if (UUID_REGEX.test(payload.cohort_id.trim())) {
      cohort_id = payload.cohort_id.trim();
    } else {
      fieldErrors.cohort_id = "Invalid cohort ID.";
    }
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { valid: false, fieldErrors };
  }

  return {
    valid: true,
    data: {
      attempt_id: (payload.attempt_id as string).trim(),
      pathway: pathway as ReadinessPathway,
      feedback,
      reattempt_plan,
      reason,
      membership_id,
      cohort_id,
    },
  };
}

export function validateStartReattemptInput(raw: unknown): {
  valid: boolean;
  data?: StartReattemptInput;
  fieldErrors?: Record<string, string>;
} {
  const fieldErrors: Record<string, string> = {};

  if (!raw || typeof raw !== "object") {
    return { valid: false, fieldErrors: { general: "Invalid input payload." } };
  }

  const payload = raw as Record<string, unknown>;
  const membership_id =
    typeof payload.membership_id === "string"
      ? payload.membership_id.trim()
      : "";

  if (!membership_id || !UUID_REGEX.test(membership_id)) {
    fieldErrors.membership_id = "A valid cohort membership ID is required.";
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { valid: false, fieldErrors };
  }

  return {
    valid: true,
    data: { membership_id },
  };
}

const VALID_STEP_CATEGORIES = new Set<OnboardingStepCategory>([
  "environment",
  "git",
  "runtime",
  "verification",
]);

export function validateToggleOnboardingStepInput(raw: unknown): {
  valid: boolean;
  data?: ToggleOnboardingStepInput;
  fieldErrors?: Record<string, string>;
} {
  const fieldErrors: Record<string, string> = {};
  if (!raw || typeof raw !== "object") {
    return { valid: false, fieldErrors: { general: "Invalid input payload." } };
  }

  const payload = raw as Record<string, unknown>;
  const membership_id =
    typeof payload.membership_id === "string"
      ? payload.membership_id.trim()
      : "";
  const step_id =
    typeof payload.step_id === "string" ? payload.step_id.trim() : "";

  if (!membership_id || !UUID_REGEX.test(membership_id)) {
    fieldErrors.membership_id = "A valid cohort membership ID is required.";
  }
  if (!step_id || !UUID_REGEX.test(step_id)) {
    fieldErrors.step_id = "A valid onboarding step ID is required.";
  }
  if (typeof payload.completed !== "boolean") {
    fieldErrors.completed = "Completion state must be true or false.";
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { valid: false, fieldErrors };
  }

  return {
    valid: true,
    data: {
      membership_id,
      step_id,
      completed: payload.completed as boolean,
    },
  };
}

export function validateSaveOnboardingStepInput(raw: unknown): {
  valid: boolean;
  data?: SaveOnboardingStepInput;
  fieldErrors?: Record<string, string>;
} {
  const fieldErrors: Record<string, string> = {};
  if (!raw || typeof raw !== "object") {
    return { valid: false, fieldErrors: { general: "Invalid input payload." } };
  }

  const payload = raw as Record<string, unknown>;

  let step_id: string | null = null;
  if (
    payload.step_id !== undefined &&
    payload.step_id !== null &&
    payload.step_id !== ""
  ) {
    if (
      typeof payload.step_id !== "string" ||
      !UUID_REGEX.test(payload.step_id.trim())
    ) {
      fieldErrors.step_id = "Invalid onboarding step ID.";
    } else {
      step_id = payload.step_id.trim();
    }
  }

  let cohort_id: string | null = null;
  if (
    payload.cohort_id !== undefined &&
    payload.cohort_id !== null &&
    payload.cohort_id !== ""
  ) {
    if (
      typeof payload.cohort_id !== "string" ||
      !UUID_REGEX.test(payload.cohort_id.trim())
    ) {
      fieldErrors.cohort_id = "Invalid cohort ID.";
    } else {
      cohort_id = payload.cohort_id.trim();
    }
  }

  const title = typeof payload.title === "string" ? payload.title.trim() : "";
  if (title.length < 3 || title.length > 160) {
    fieldErrors.title = "Step title must be between 3 and 160 characters.";
  }

  const description =
    typeof payload.description === "string" ? payload.description.trim() : "";
  if (description.length < 5 || description.length > 2000) {
    fieldErrors.description =
      "Step description must be between 5 and 2000 characters.";
  }

  const category =
    typeof payload.category === "string"
      ? (payload.category.trim().toLowerCase() as OnboardingStepCategory)
      : ("" as OnboardingStepCategory);
  if (!VALID_STEP_CATEGORIES.has(category)) {
    fieldErrors.category =
      "Category must be environment, git, runtime, or verification.";
  }

  let command_snippet: string | null = null;
  if (
    payload.command_snippet !== undefined &&
    payload.command_snippet !== null
  ) {
    if (typeof payload.command_snippet !== "string") {
      fieldErrors.command_snippet = "Command snippet must be text.";
    } else {
      const trimmed = payload.command_snippet.trim();
      if (trimmed.length > 1000) {
        fieldErrors.command_snippet =
          "Command snippet cannot exceed 1000 characters.";
      } else if (trimmed.length > 0) {
        command_snippet = trimmed;
      }
    }
  }

  const sortOrderNum =
    typeof payload.sort_order === "number"
      ? payload.sort_order
      : typeof payload.sort_order === "string" &&
          payload.sort_order.trim() !== ""
        ? Number(payload.sort_order)
        : 100;
  if (
    !Number.isInteger(sortOrderNum) ||
    sortOrderNum < 0 ||
    sortOrderNum > 10000
  ) {
    fieldErrors.sort_order =
      "Sort order must be an integer between 0 and 10000.";
  }

  const required =
    typeof payload.required === "boolean" ? payload.required : true;
  const is_active =
    typeof payload.is_active === "boolean" ? payload.is_active : true;

  let reason: string | null = null;
  if (typeof payload.reason === "string" && payload.reason.trim().length > 0) {
    if (payload.reason.trim().length > 500) {
      fieldErrors.reason = "Reason cannot exceed 500 characters.";
    } else {
      reason = payload.reason.trim();
    }
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { valid: false, fieldErrors };
  }

  return {
    valid: true,
    data: {
      step_id,
      cohort_id,
      title,
      description,
      category,
      command_snippet,
      required,
      sort_order: sortOrderNum,
      is_active,
      reason,
    },
  };
}
