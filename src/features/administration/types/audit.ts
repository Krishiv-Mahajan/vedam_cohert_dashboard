import { z } from "zod";

export interface AuditEventItem {
  id: string;
  occurredAt: string;
  actorId: string | null;
  actorName: string | null;
  actorEmail: string | null;
  actorRole: string;
  action: string;
  entityTable: string;
  entityId: string | null;
  entityKey: string | null;
  cohortId: string | null;
  cohortCode: string | null;
  cohortName: string | null;
  reason: string | null;
  policyVersionId: string | null;
  policyVersionNumber: number | null;
  requestId: string | null;
  metadata: Record<string, unknown>;
}

export interface LinkedCorrectionInfo {
  type: "reversal" | "award_correction" | "superseding_decision";
  originalId?: string;
  targetId?: string;
  reason: string | null;
  occurredAt?: string;
  actorName?: string | null;
}

export interface SourceDecisionInfo {
  type:
    "approval_decision" | "claim_decision" | "policy_version" | "role_grant";
  id: string;
  status: string;
  decidedBy?: string | null;
  decidedAt?: string | null;
  reason?: string | null;
  versionNumber?: number | null;
}

export interface AuditEventDetail {
  event: AuditEventItem;
  sourceDecision?: SourceDecisionInfo | null;
  linkedCorrection?: LinkedCorrectionInfo | null;
  canViewRecord: boolean;
}

export const auditFilterSchema = z.object({
  entityTable: z.string().trim().max(100).optional().nullable(),
  entityId: z.string().uuid().optional().nullable(),
  actorId: z.string().uuid().optional().nullable(),
  cohortId: z.string().uuid().optional().nullable(),
  action: z.string().trim().max(100).optional().nullable(),
  startDate: z.string().datetime().optional().nullable(),
  endDate: z.string().datetime().optional().nullable(),
  searchQuery: z.string().trim().max(200).optional().nullable(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(10).max(100).default(25),
});

export type AuditFilterInput = z.infer<typeof auditFilterSchema>;

export const auditExportSchema = z.object({
  entityTable: z.string().trim().max(100).optional().nullable(),
  entityId: z.string().uuid().optional().nullable(),
  actorId: z.string().uuid().optional().nullable(),
  cohortId: z.string().uuid().optional().nullable(),
  action: z.string().trim().max(100).optional().nullable(),
  startDate: z.string().datetime().optional().nullable(),
  endDate: z.string().datetime().optional().nullable(),
  searchQuery: z.string().trim().max(200).optional().nullable(),
  format: z.enum(["csv", "json"]).default("csv"),
  limit: z.coerce.number().int().min(1).max(1000).default(500),
});

export type AuditExportInput = z.infer<typeof auditExportSchema>;

export interface AuditTrailResponse {
  events: AuditEventItem[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  canExport: boolean;
  currentUserRole: string | null;
}

export interface AuditExportResult {
  success: boolean;
  format: "csv" | "json";
  fileName: string;
  data?: string;
  rowCount?: number;
  error?: string;
}
