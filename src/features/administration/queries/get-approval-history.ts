import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity/queries/get-user-authorization";
import { isAuthorizedForApprovals } from "../utils/approvals-authorization";
import type {
  ApprovalFilterOptions,
  ApprovalRequestItem,
  PaginatedResult,
} from "../types/approvals";

/**
 * Retrieves decided approval requests (approved, declined, withdrawn)
 * accessible to the authenticated user under RLS.
 */
interface ApprovalRow {
  id: string;
  kind: ApprovalRequestItem["kind"];
  title: string;
  summary: string | null;
  subject_table: string | null;
  subject_id: string | null;
  cohort_id: string | null;
  approver_role: ApprovalRequestItem["approver_role"];
  request_version: number;
  status: ApprovalRequestItem["status"];
  requested_by: string;
  created_at: string;
  updated_at: string;
  cohorts?: { name: string } | { name: string }[] | null;
  profiles?:
    | { full_name: string | null; display_name: string | null }
    | { full_name: string | null; display_name: string | null }[]
    | null;
}

export async function getApprovalHistory(
  options: ApprovalFilterOptions = {},
): Promise<PaginatedResult<ApprovalRequestItem>> {
  const page = Math.max(1, options.page ?? 1);
  const limit = Math.min(100, Math.max(1, options.limit ?? 20));
  const from = (page - 1) * limit;
  const to = from + limit - 1;

  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { items: [], total: 0, page, limit, totalPages: 0 };
    }

    const authResult = await getUserAuthorization(supabase, user.id);
    if (!isAuthorizedForApprovals(authResult)) {
      return { items: [], total: 0, page, limit, totalPages: 0 };
    }

    let query = supabase.from("approval_requests").select(
      `
        id,
        kind,
        title,
        summary,
        subject_table,
        subject_id,
        cohort_id,
        approver_role,
        request_version,
        status,
        requested_by,
        created_at,
        updated_at,
        cohorts ( name ),
        profiles:approval_requests_requested_by_fkey ( full_name, display_name )
      `,
      { count: "exact" },
    );

    // Filter by specific status if requested, otherwise include all historical (non-pending) statuses
    if (options.status) {
      query = query.eq("status", options.status);
    } else {
      query = query.in("status", [
        "approved",
        "declined",
        "withdrawn",
        "changes_requested",
      ]);
    }

    query = query.order("updated_at", { ascending: false }).range(from, to);

    if (options.kind) {
      query = query.eq("kind", options.kind);
    }

    if (options.cohortId) {
      query = query.eq("cohort_id", options.cohortId);
    }

    const { data, count, error } = await query;

    if (error || !data) {
      return { items: [], total: 0, page, limit, totalPages: 0 };
    }

    const total = count ?? data.length;
    const totalPages = Math.ceil(total / limit);

    const items: ApprovalRequestItem[] = (data as unknown as ApprovalRow[]).map(
      (row) => {
        const cohort = Array.isArray(row.cohorts)
          ? row.cohorts[0]
          : row.cohorts;
        const profile = Array.isArray(row.profiles)
          ? row.profiles[0]
          : row.profiles;

        return {
          id: row.id,
          kind: row.kind,
          title: row.title,
          summary: row.summary,
          subject_table: row.subject_table,
          subject_id: row.subject_id,
          cohort_id: row.cohort_id,
          cohort_name: cohort?.name ?? null,
          approver_role: row.approver_role,
          request_version: row.request_version,
          status: row.status,
          requested_by: row.requested_by,
          requester_name: profile?.display_name || profile?.full_name || null,
          created_at: row.created_at,
          updated_at: row.updated_at,
        };
      },
    );

    return {
      items,
      total,
      page,
      limit,
      totalPages,
    };
  } catch {
    return { items: [], total: 0, page, limit, totalPages: 0 };
  }
}
