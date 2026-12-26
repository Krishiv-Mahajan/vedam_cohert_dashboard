import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import { canAccessImportsAdmin } from "../utils/admin-authorization";
import type {
  ImportJobDetail,
  ImportJobItem,
  ImportJobRowItem,
  ImportPreviewStats,
} from "../types/imports";

interface ImportJobDetailRow {
  id: string;
  import_type: ImportJobItem["importType"];
  source_reference: string;
  source_checksum: string | null;
  cohort_id: string | null;
  status: ImportJobItem["status"];
  preview: unknown;
  error_summary: string | null;
  requested_by: string;
  approved_by: string | null;
  approved_at: string | null;
  started_at: string | null;
  finished_at: string | null;
  created_at: string;
  updated_at: string;
  cohorts?: { code: string; name: string } | null;
  requester?: { full_name: string | null } | null;
  approver?: { full_name: string | null } | null;
}

interface StagedRowData {
  id: string;
  job_id: string;
  row_number: number;
  source_key: string | null;
  action: ImportJobRowItem["action"];
  status: ImportJobRowItem["status"];
  target_table: string | null;
  target_id: string | null;
  payload: unknown;
  error: string | null;
}

/**
 * Retrieves full details and staged rows for an import job,
 * calculating caller capability flags with separation of duties enforcement.
 */
export async function getImportJobDetail(
  jobId: string,
): Promise<ImportJobDetail | null> {
  try {
    const supabase = await createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return null;
    }

    const authResult = await getUserAuthorization(supabase, user.id);
    if (!canAccessImportsAdmin(authResult)) {
      return null;
    }

    // 1. Fetch import job
    const { data: jobData, error: jobError } = await supabase
      .from("import_jobs")
      .select(
        `
        id,
        import_type,
        source_reference,
        source_checksum,
        cohort_id,
        status,
        preview,
        error_summary,
        requested_by,
        approved_by,
        approved_at,
        started_at,
        finished_at,
        created_at,
        updated_at,
        cohorts:cohort_id ( code, name ),
        requester:requested_by ( full_name ),
        approver:approved_by ( full_name )
      `,
      )
      .eq("id", jobId)
      .maybeSingle();

    if (jobError || !jobData) {
      console.error("[GET_IMPORT_JOB_DETAIL_ERROR]", jobError?.message);
      return null;
    }

    const row = jobData as unknown as ImportJobDetailRow;

    if (row.cohort_id && !canAccessImportsAdmin(authResult, row.cohort_id)) {
      return null;
    }

    // 2. Fetch staged rows
    const { data: rowsData, error: rowsError } = await supabase
      .from("import_job_rows")
      .select(
        `
        id,
        job_id,
        row_number,
        source_key,
        action,
        status,
        target_table,
        target_id,
        payload,
        error
      `,
      )
      .eq("job_id", jobId)
      .order("row_number", { ascending: true });

    if (rowsError) {
      console.error("[GET_IMPORT_JOB_ROWS_ERROR]", rowsError.message);
    }

    const stagedRows: ImportJobRowItem[] = (
      (rowsData as unknown as StagedRowData[]) || []
    ).map((r) => ({
      id: r.id,
      jobId: r.job_id,
      rowNumber: r.row_number,
      sourceKey: r.source_key,
      action: r.action,
      status: r.status,
      targetTable: r.target_table,
      targetId: r.target_id,
      payload:
        typeof r.payload === "object" && r.payload !== null
          ? (r.payload as Record<string, unknown>)
          : {},
      error: r.error,
    }));

    // Parse preview stats
    let previewStats: ImportPreviewStats | null = null;
    if (row.preview && typeof row.preview === "object") {
      const rawP = row.preview as Record<string, unknown>;
      const additions = Number(rawP.additions ?? rawP.create ?? 0);
      const updates = Number(rawP.updates ?? rawP.update ?? 0);
      const skips = Number(rawP.skips ?? rawP.skip ?? 0);
      const conflicts = Number(rawP.conflicts ?? rawP.conflict ?? 0);
      previewStats = {
        totalRows: Number(
          rawP.totalRows ?? rawP.rows_count ?? stagedRows.length,
        ),
        additions,
        updates,
        skips,
        conflicts,
        errors: Array.isArray(rawP.errors)
          ? (rawP.errors as string[])
          : undefined,
      };
    }

    // 3. Determine caller permissions (fail-closed)
    let isGovernanceOrCurriculum = false;
    let currentUserRole: string | null = null;
    const currentUserId = user?.id ?? "";

    if (user) {
      const now = new Date();
      const nowIso = now.toISOString();

      const { data: roleGrants, error: roleError } = await supabase
        .from("role_grants")
        .select("role, valid_until, revoked_at")
        .eq("user_id", user.id)
        .eq("status", "active")
        .is("revoked_at", null)
        .in("role", [
          "governance",
          "curriculum_lead",
          "platform_admin",
          "rewards_custodian",
          "finance_lead",
        ])
        .or(`valid_until.is.null,valid_until.gt.${nowIso}`);

      if (!roleError && roleGrants && roleGrants.length > 0) {
        const activeGrant = roleGrants.find((grant) => {
          if (grant.revoked_at) return false;
          if (grant.valid_until && new Date(grant.valid_until) <= now) {
            return false;
          }
          return true;
        });

        if (activeGrant) {
          isGovernanceOrCurriculum = true;
          currentUserRole = activeGrant.role;
        }
      }
    }

    const isRequester = currentUserId === row.requested_by;
    const isUnapproved = row.status === "draft" || row.status === "validated";

    // Separation of duties: requester CANNOT approve
    const canApprove =
      isGovernanceOrCurriculum && row.status === "validated" && !isRequester;
    const canExecute =
      isGovernanceOrCurriculum &&
      (row.status === "approved" || row.status === "partially_failed");
    const canCancel = (isRequester || isGovernanceOrCurriculum) && isUnapproved;

    const jobItem: ImportJobItem = {
      id: row.id,
      importType: row.import_type,
      sourceReference: row.source_reference,
      sourceChecksum: row.source_checksum,
      cohortId: row.cohort_id,
      cohortCode: row.cohorts?.code ?? null,
      cohortName: row.cohorts?.name ?? null,
      status: row.status,
      preview: previewStats,
      errorSummary: row.error_summary,
      requestedBy: row.requested_by,
      requesterName: row.requester?.full_name ?? "Unknown",
      approvedBy: row.approved_by,
      approverName: row.approver?.full_name ?? null,
      approvedAt: row.approved_at,
      startedAt: row.started_at,
      finishedAt: row.finished_at,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      rowsCount: stagedRows.length,
    };

    return {
      job: jobItem,
      rows: stagedRows,
      canApprove,
      canExecute,
      canCancel,
      currentUserRole,
      currentUserId,
    };
  } catch (err: unknown) {
    console.error("[GET_IMPORT_JOB_DETAIL_UNEXPECTED]", err);
    return null;
  }
}
