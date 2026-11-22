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

export interface SetupChecklistItem {
  id: string;
  category: "environment" | "git" | "runtime" | "verification";
  title: string;
  description: string;
  commandSnippet?: string;
  required: boolean;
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
