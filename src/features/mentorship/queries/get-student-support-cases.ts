import { createClient } from "@/lib/supabase/server";
import type {
  StudentSupportPortalData,
  SupportCaseItem,
  SupportCaseNoteItem,
} from "../types/support";

/**
 * Fetches the authenticated student's own confidential support cases and safe requester-visible updates (X03).
 * Strictly executes via caller's session client (`@/lib/supabase/server`) under PostgreSQL RLS.
 */
export async function getStudentSupportCases(): Promise<StudentSupportPortalData | null> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) return null;

    const [{ data: membership }, { data: caseRows }, { data: missionRows }] =
      await Promise.all([
        supabase
          .from("cohort_memberships")
          .select("id, cohort_id, cohort:cohorts ( name )")
          .eq("user_id", user.id)
          .in("status", ["active", "paused"])
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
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
            details:support_case_details ( summary, description, contact_preference )
          `,
          )
          .eq("requester_id", user.id)
          .order("created_at", { ascending: false }),
        supabase
          .from("missions")
          .select("id, code, day_number")
          .order("day_number", { ascending: true })
          .limit(50),
      ]);

    const caseIds = (caseRows || []).map((c) => c.id);
    const { data: noteRows } = caseIds.length
      ? await supabase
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
          .eq("visibility", "requester_visible")
          .order("created_at", { ascending: true })
      : { data: [] };

    const notesByCase = new Map<string, SupportCaseNoteItem[]>();
    (noteRows || []).forEach((n) => {
      const author = Array.isArray(n.author) ? n.author[0] : n.author;
      const list = notesByCase.get(n.case_id) || [];
      list.push({
        id: n.id,
        caseId: n.case_id,
        authorId: n.author_id,
        authorName: author?.full_name || author?.display_name || "Support Team",
        visibility: n.visibility,
        body: n.body,
        createdAt: n.created_at,
      });
      notesByCase.set(n.case_id, list);
    });

    const cases: SupportCaseItem[] = (caseRows || []).map((c) => {
      const d = Array.isArray(c.details) ? c.details[0] : c.details;
      return {
        id: c.id,
        requesterId: c.requester_id,
        requesterName: "You",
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
        activeAssignee: null,
        notes: notesByCase.get(c.id) || [],
      };
    });

    const cohortObj = membership?.cohort
      ? Array.isArray(membership.cohort)
        ? membership.cohort[0]
        : membership.cohort
      : null;

    return {
      userId: user.id,
      membershipId: membership?.id || null,
      cohortId: membership?.cohort_id || null,
      cohortName: cohortObj?.name || null,
      cases,
      missions: (missionRows || []).map((m) => ({
        id: m.id,
        code: m.code,
        title: `Day ${m.day_number}`,
      })),
    };
  } catch (error) {
    console.error("[getStudentSupportCases] Error:", error);
    return null;
  }
}
