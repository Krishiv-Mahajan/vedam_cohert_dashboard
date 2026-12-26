import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import { canAccessImportsAdmin } from "../utils/admin-authorization";
import type { ImportJobItem, ImportPreviewStats } from "../types/imports";

interface ImportJobRow {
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

/**
 * Retrieves import jobs list for the A06 administrative desk.
 * Enforces RLS: callers must have role governance, curriculum_lead, or integration_worker.
 */
export async function getAdminImportJobs(params?: {
  cohortId?: string;
  status?: ImportJobItem["status"];
}): Promise<ImportJobItem[]> {
  try {
    const supabase = await createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return [];
    }

    const authResult = await getUserAuthorization(supabase, user.id);
    if (!canAccessImportsAdmin(authResult, params?.cohortId)) {
      return [];
    }

    let query = supabase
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
      .order("created_at", { ascending: false });

    if (params?.cohortId) {
      query = query.eq("cohort_id", params.cohortId);
    }
    if (params?.status) {
      query = query.eq("status", params.status);
    }

    const { data, error } = await query;

    if (error || !data) {
      console.error("[GET_ADMIN_IMPORT_JOBS_ERROR]", error?.message);
      return [];
    }

    return (data as unknown as ImportJobRow[]).map((job) => {
      let previewStats: ImportPreviewStats | null = null;
      if (job.preview && typeof job.preview === "object") {
        const rawP = job.preview as Record<string, unknown>;
        const additions = Number(rawP.additions ?? rawP.create ?? 0);
        const updates = Number(rawP.updates ?? rawP.update ?? 0);
        const skips = Number(rawP.skips ?? rawP.skip ?? 0);
        const conflicts = Number(rawP.conflicts ?? rawP.conflict ?? 0);
        previewStats = {
          totalRows: Number(
            rawP.totalRows ??
              rawP.rows_count ??
              additions + updates + skips + conflicts,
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

      return {
        id: job.id,
        importType: job.import_type,
        sourceReference: job.source_reference,
        sourceChecksum: job.source_checksum,
        cohortId: job.cohort_id,
        cohortCode: job.cohorts?.code ?? null,
        cohortName: job.cohorts?.name ?? null,
        status: job.status,
        preview: previewStats,
        errorSummary: job.error_summary,
        requestedBy: job.requested_by,
        requesterName: job.requester?.full_name ?? "Unknown",
        approvedBy: job.approved_by,
        approverName: job.approver?.full_name ?? null,
        approvedAt: job.approved_at,
        startedAt: job.started_at,
        finishedAt: job.finished_at,
        createdAt: job.created_at,
        updatedAt: job.updated_at,
        rowsCount: previewStats?.totalRows ?? 0,
      };
    });
  } catch (err: unknown) {
    console.error("[GET_ADMIN_IMPORT_JOBS_UNEXPECTED]", err);
    return [];
  }
}
