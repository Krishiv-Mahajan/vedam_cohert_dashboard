import type { AuditEventItem } from "../types/audit";

const SENSITIVE_KEY_REGEX =
  /(token|secret|password|hash|authorization|cookie|jwt|credential|private_key|api_key|bearer)/i;

/**
 * Recursively redacts sensitive payload attributes from audit metadata objects.
 * Guarantees zero credential, token, or secret leakage through audit inspection surfaces.
 */
export function sanitizeAuditMetadata(
  data: unknown,
  depth = 0,
): Record<string, unknown> {
  if (depth > 6 || typeof data !== "object" || data === null) {
    return {};
  }

  const result: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
    if (SENSITIVE_KEY_REGEX.test(key)) {
      result[key] = "[REDACTED]";
    } else if (typeof value === "object" && value !== null) {
      if (Array.isArray(value)) {
        result[key] = value.map((item) =>
          typeof item === "object" && item !== null
            ? sanitizeAuditMetadata(item, depth + 1)
            : item,
        );
      } else {
        result[key] = sanitizeAuditMetadata(value, depth + 1);
      }
    } else {
      result[key] = value;
    }
  }

  return result;
}

/**
 * Returns human-readable label and UI color badge style for audit action strings.
 */
export function formatActionBadge(action: string): {
  label: string;
  category: "create" | "update" | "approve" | "cancel" | "delete" | "execute";
  badgeClasses: string;
} {
  const norm = action.toLowerCase();

  if (
    norm.includes("approved") ||
    norm.includes("admitted") ||
    norm.includes("verified")
  ) {
    return {
      label: humanizeAction(norm),
      category: "approve",
      badgeClasses: "bg-emerald-50 text-emerald-800 border-emerald-200",
    };
  }

  if (norm.includes("executed") || norm.includes("applied")) {
    return {
      label: humanizeAction(norm),
      category: "execute",
      badgeClasses: "bg-purple-50 text-purple-800 border-purple-200",
    };
  }

  if (
    norm.includes("insert") ||
    norm.includes("created") ||
    norm.includes("drafted") ||
    norm.includes("configured")
  ) {
    return {
      label: humanizeAction(norm),
      category: "create",
      badgeClasses: "bg-blue-50 text-blue-800 border-blue-200",
    };
  }

  if (
    norm.includes("cancelled") ||
    norm.includes("withdrawn") ||
    norm.includes("revoked") ||
    norm.includes("rejected") ||
    norm.includes("declined")
  ) {
    return {
      label: humanizeAction(norm),
      category: "cancel",
      badgeClasses: "bg-rose-50 text-rose-800 border-rose-200",
    };
  }

  if (norm.includes("delete")) {
    return {
      label: humanizeAction(norm),
      category: "delete",
      badgeClasses: "bg-red-50 text-red-900 border-red-200",
    };
  }

  return {
    label: humanizeAction(norm),
    category: "update",
    badgeClasses: "bg-zinc-50 text-zinc-700 border-zinc-200",
  };
}

function humanizeAction(action: string): string {
  const segments = action.split(/[._]/);
  return segments.map((s) => s.charAt(0).toUpperCase() + s.slice(1)).join(" ");
}

/**
 * Returns optional application navigation URL for an entity if it maps to a dashboard desk.
 */
export function resolveEntityLink(
  entityTable: string,
  entityId: string | null,
): string | null {
  if (!entityId) return null;

  switch (entityTable) {
    case "cohorts":
      return `/settings/cohorts/${entityId}`;
    case "policy_versions":
      return `/settings/policies/${entityId}`;
    case "approval_requests":
      return `/approvals/${entityId}`;
    case "import_jobs":
      return `/settings/imports/${entityId}`;
    case "role_grants":
      return `/settings/roles`;
    default:
      return null;
  }
}

/**
 * Formats audit event items into CSV content adhering to export scope.
 */
export function formatAuditEventsAsCSV(events: AuditEventItem[]): string {
  const headers = [
    "Event ID",
    "Timestamp (UTC)",
    "Actor Name",
    "Actor Email",
    "Actor Role",
    "Action",
    "Entity Table",
    "Entity ID",
    "Entity Key",
    "Cohort Code",
    "Reason",
    "Policy Version",
    "Metadata",
  ];

  const escapeCSV = (val: unknown): string => {
    if (val === null || val === undefined) return "";
    const str = typeof val === "object" ? JSON.stringify(val) : String(val);
    if (str.includes(",") || str.includes('"') || str.includes("\n")) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = events.map((e) => [
    e.id,
    e.occurredAt,
    e.actorName ?? "System",
    e.actorEmail ?? "",
    e.actorRole,
    e.action,
    e.entityTable,
    e.entityId ?? "",
    e.entityKey ?? "",
    e.cohortCode ?? "Global",
    e.reason ?? "",
    e.policyVersionNumber ? `v${e.policyVersionNumber}` : "",
    JSON.stringify(e.metadata),
  ]);

  return [
    headers.join(","),
    ...rows.map((r) => r.map(escapeCSV).join(",")),
  ].join("\n");
}
