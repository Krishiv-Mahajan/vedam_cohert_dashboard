import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import { canManageSupport } from "@/features/administration/utils/admin-authorization";
import type {
  SupportDeskData,
  SupportCaseItem,
  SupportCaseNoteItem,
} from "../types/support";

/**
 * Fetches confidential support cases for the W14 Welfare & Support Desk.
 * Strictly gated to global governance / platform_admin welfare officers via `canManageSupport`.
 * Content (`support_case_details`) and internal notes (`support_case_notes`) are enforced by PostgreSQL RLS.
 */
export async function getSupportDesk(): Promise<SupportDeskData | null> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) return null;

    const auth = await getUserAuthorization(supabase, user.id);
    if (!canManageSupport(auth)) return null;

    const [{ data: caseRows }, { data: missionRows }] = await Promise.all([
      supabase
        .from("support_cases")
        .select(
          `
          id,
          requester_id,
          cohort_id,
          membership_id,
          kind,
          status,
          outcome,
          closed_at,
          created_at,
          updated_at,
          requester:profiles!support_cases_requester_id_fkey ( full_name, display_name ),
          details:support_case_details ( summary, description, contact_preference )
        `,
        )
        .order("created_at", { ascending: false }),
      supabase
        .from("missions")
        .select("id, code, day_number")
        .order("day_number", { ascending: true })
        .limit(100),
    ]);

    const caseIds = (caseRows || []).map((c) => c.id);
    const [{ data: assignments }, { data: noteRows }] = caseIds.length
      ? await Promise.all([
          supabase
            .from("support_case_assignments")
            .select(
              `
              case_id,
              assignee_id,
              assigned_at,
              assignee:profiles!support_case_assignments_assignee_id_fkey ( full_name, display_name )
            `,
            )
            .in("case_id", caseIds)
            .is("ended_at", null),
          supabase
            .from("support_case_notes")
            .select(
              `
              id,
              case_id,
              author_id,
              visibility,
              body,
              created_at,
              author:profiles ( full_name, display_name )
            `,
            )
            .in("case_id", caseIds)
            .order("created_at", { ascending: true }),
        ])
      : [{ data: [] }, { data: [] }];

    const assigneeByCase = new Map<
      string,
      { assigneeId: string; assigneeName: string; assignedAt: string }
    >();
    (assignments || []).forEach((a) => {
      if (!assigneeByCase.has(a.case_id)) {
        const assignee = Array.isArray(a.assignee) ? a.assignee[0] : a.assignee;
        assigneeByCase.set(a.case_id, {
          assigneeId: a.assignee_id,
          assigneeName:
            assignee?.full_name || assignee?.display_name || "Officer",
          assignedAt: a.assigned_at,
        });
      }
    });

    const notesByCase = new Map<string, SupportCaseNoteItem[]>();
    (noteRows || []).forEach((n) => {
      const author = Array.isArray(n.author) ? n.author[0] : n.author;
      const list = notesByCase.get(n.case_id) || [];
      list.push({
        id: n.id,
        caseId: n.case_id,
        authorId: n.author_id,
        authorName: author?.full_name || author?.display_name || "Staff",
        visibility: n.visibility,
        body: n.body,
        createdAt: n.created_at,
      });
      notesByCase.set(n.case_id, list);
    });

    const cases: SupportCaseItem[] = (caseRows || []).map((c) => {
      const req = Array.isArray(c.requester) ? c.requester[0] : c.requester;
      const d = Array.isArray(c.details) ? c.details[0] : c.details;
      return {
        id: c.id,
        requesterId: c.requester_id,
        requesterName: req?.full_name || req?.display_name || "Learner",
        cohortId: c.cohort_id,
        membershipId: c.membership_id,
        kind: c.kind,
        status: c.status,
        outcome: c.outcome,
        closedAt: c.closed_at,
        createdAt: c.created_at,
        updatedAt: c.updated_at,
        details: d
          ? {
              summary: d.summary,
              description: d.description,
              contactPreference: d.contact_preference,
            }
          : null,
        activeAssignee: assigneeByCase.get(c.id) || null,
        notes: notesByCase.get(c.id) || [],
      };
    });

    return {
      userId: user.id,
      cases,
      missions: (missionRows || []).map((m) => ({
        id: m.id,
        code: m.code,
        title: `Day ${m.day_number}`,
      })),
    };
  } catch (error) {
    console.error("[getSupportDesk] Error:", error);
    return null;
  }
}
