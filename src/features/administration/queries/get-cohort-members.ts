import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import { canAccessCohortAdmin } from "../utils/admin-authorization";

export interface CohortMemberItem {
  id: string;
  userId: string;
  fullName: string;
  displayName: string | null;
  academicYear: number;
  status: "active" | "paused" | "withdrawn" | "graduated" | "exited";
  joinedAt: string;
  graduatedAt: string | null;
  graduationRecord?: {
    id: string;
    learningOutcome: string;
    handoverCompletedAt: string;
    transcriptSummary: string | null;
    signedByName: string | null;
    signedAt: string;
  } | null;
  alumniMembership?: {
    id: string;
    status: "active" | "inactive";
    directoryOptIn: boolean;
  } | null;
}

export async function getCohortMembers(
  cohortId: string,
): Promise<CohortMemberItem[]> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return [];
  }

  const authResult = await getUserAuthorization(supabase, user.id);
  if (!canAccessCohortAdmin(authResult, cohortId)) {
    return [];
  }

  const { data, error } = await supabase
    .from("cohort_memberships")
    .select(
      `
      id,
      user_id,
      academic_year,
      status,
      joined_at,
      graduated_at,
      profiles:user_id (
        full_name,
        display_name
      ),
      graduation_records (
        id,
        learning_outcome,
        handover_completed_at,
        transcript_summary,
        signed_at,
        signer:signed_by (
          full_name,
          display_name
        )
      ),
      alumni_memberships (
        id,
        status,
        directory_opt_in
      )
    `,
    )
    .eq("cohort_id", cohortId)
    .order("status", { ascending: true }) // active first
    .order("joined_at", { ascending: true });

  if (error) {
    console.error(
      `Error fetching cohort members for cohort ${cohortId}:`,
      error,
    );
    return [];
  }

  return (data || []).map((row) => {
    const profile = row.profiles as unknown as {
      full_name: string;
      display_name: string | null;
    } | null;

    const gradRecord = Array.isArray(row.graduation_records)
      ? row.graduation_records[0]
      : row.graduation_records;

    let graduationRecord: CohortMemberItem["graduationRecord"] = null;
    if (gradRecord) {
      const gradObj = gradRecord as unknown as {
        id: string;
        learning_outcome: string;
        handover_completed_at: string;
        transcript_summary: string | null;
        signed_at: string;
        signer: { full_name: string; display_name: string | null } | null;
      };

      graduationRecord = {
        id: gradObj.id,
        learningOutcome: gradObj.learning_outcome,
        handoverCompletedAt: gradObj.handover_completed_at,
        transcriptSummary: gradObj.transcript_summary,
        signedByName:
          gradObj.signer?.display_name || gradObj.signer?.full_name || "Staff",
        signedAt: gradObj.signed_at,
      };
    }

    const alumniRec = Array.isArray(row.alumni_memberships)
      ? row.alumni_memberships[0]
      : row.alumni_memberships;

    let alumniMembership: CohortMemberItem["alumniMembership"] = null;
    if (alumniRec) {
      const alumniObj = alumniRec as unknown as {
        id: string;
        status: "active" | "inactive";
        directory_opt_in: boolean;
      };
      alumniMembership = {
        id: alumniObj.id,
        status: alumniObj.status,
        directoryOptIn: alumniObj.directory_opt_in,
      };
    }

    return {
      id: row.id,
      userId: row.user_id,
      fullName: profile?.full_name || "Unknown Member",
      displayName: profile?.display_name || null,
      academicYear: row.academic_year,
      status: row.status,
      joinedAt: row.joined_at,
      graduatedAt: row.graduated_at,
      graduationRecord,
      alumniMembership,
    };
  });
}
