import { createClient } from "@/lib/supabase/server";
import type {
  AlumniStatusResponse,
  GraduationRecordDetail,
  AlumniMembershipDetail,
  GraduateBalances,
  PublishedAlumniTerms,
  CohortEnrollmentSummary,
} from "../types/alumni";

export async function getAlumniStatus(
  targetUserId?: string,
): Promise<AlumniStatusResponse> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new Error("Authentication required");
  }

  const userId = targetUserId || user.id;

  // 1. Fetch user's cohort membership (prioritize graduated, then active, then latest)
  const { data: memberships, error: membershipError } = await supabase
    .from("cohort_memberships")
    .select(
      `
      id,
      cohort_id,
      academic_year,
      status,
      joined_at,
      graduated_at,
      cohorts (
        id,
        code,
        name
      )
    `,
    )
    .eq("user_id", userId)
    .order("graduated_at", { ascending: false, nullsFirst: false })
    .order("joined_at", { ascending: false });

  if (membershipError) {
    console.error(
      "Error fetching cohort memberships for alumni:",
      membershipError,
    );
  }

  const primaryMembership = memberships?.[0] ?? null;
  const isGraduated = primaryMembership?.status === "graduated";

  let cohortEnrollment: CohortEnrollmentSummary | null = null;
  if (primaryMembership) {
    const cohortData = primaryMembership.cohorts as unknown as {
      id: string;
      code: string;
      name: string;
    } | null;

    cohortEnrollment = {
      id: primaryMembership.id,
      cohortId: primaryMembership.cohort_id,
      cohortCode: cohortData?.code ?? "UNKNOWN",
      cohortName: cohortData?.name ?? "Unknown Cohort",
      academicYear: primaryMembership.academic_year,
      status: primaryMembership.status,
      joinedAt: primaryMembership.joined_at,
      graduatedAt: primaryMembership.graduated_at,
    };
  }

  // 2. Fetch graduation record if graduated
  let graduationRecord: GraduationRecordDetail | null = null;
  let alumniMembership: AlumniMembershipDetail | null = null;

  if (primaryMembership) {
    const { data: gradData } = await supabase
      .from("graduation_records")
      .select(
        `
        id,
        membership_id,
        learning_outcome,
        handover_completed_at,
        transcript_summary,
        signed_by,
        policy_version_id,
        signed_at,
        profiles:signed_by (
          full_name,
          display_name
        ),
        policy_versions:policy_version_id (
          version_number
        )
      `,
      )
      .eq("membership_id", primaryMembership.id)
      .maybeSingle();

    if (gradData) {
      const signerProfile = gradData.profiles as unknown as {
        full_name: string;
        display_name: string | null;
      } | null;

      const policyVersionData = gradData.policy_versions as unknown as {
        version_number: number;
      } | null;

      graduationRecord = {
        id: gradData.id,
        membershipId: gradData.membership_id,
        cohortId: primaryMembership.cohort_id,
        cohortCode: cohortEnrollment?.cohortCode ?? "",
        cohortName: cohortEnrollment?.cohortName ?? "",
        academicYear: primaryMembership.academic_year,
        learningOutcome: gradData.learning_outcome,
        handoverCompletedAt: gradData.handover_completed_at,
        transcriptSummary: gradData.transcript_summary,
        signedBy: gradData.signed_by,
        signedByName:
          signerProfile?.display_name ||
          signerProfile?.full_name ||
          "Programme Director",
        policyVersionId: gradData.policy_version_id,
        policyVersionNumber: policyVersionData?.version_number ?? null,
        graduatedAt: primaryMembership.graduated_at || gradData.signed_at,
        createdAt: gradData.signed_at,
      };
    }

    // 3. Fetch alumni membership
    const { data: alumniData } = await supabase
      .from("alumni_memberships")
      .select(
        `
        id,
        user_id,
        membership_id,
        terms_policy_version_id,
        status,
        directory_opt_in,
        joined_at,
        ended_at,
        policy_versions:terms_policy_version_id (
          config
        )
      `,
      )
      .eq("membership_id", primaryMembership.id)
      .maybeSingle();

    if (alumniData) {
      const versionObj = alumniData.policy_versions as unknown as {
        config: Record<string, unknown>;
      } | null;
      const config = versionObj?.config || {};

      alumniMembership = {
        id: alumniData.id,
        userId: alumniData.user_id,
        membershipId: alumniData.membership_id,
        termsPolicyVersionId: alumniData.terms_policy_version_id,
        status: alumniData.status,
        directoryOptIn: alumniData.directory_opt_in,
        joinedAt: alumniData.joined_at,
        endedAt: alumniData.ended_at,
        redemptionWindowDays:
          typeof config.redemption_window_days === "number"
            ? config.redemption_window_days
            : 90,
        benefits: Array.isArray(config.benefits)
          ? (config.benefits as string[])
          : ["community_access", "alumni_directory"],
        vcRetention:
          typeof config.vc_retention === "string"
            ? config.vc_retention
            : "Earned balances are preserved; VC remains in wallet for published redemption window.",
      };
    }
  }

  // 4. Resolve active published graduate_terms policy and D12 status
  const [policyRes, decisionRes] = await Promise.all([
    supabase
      .from("policies")
      .select(
        `
        id,
        key,
        policy_versions (
          id,
          version_number,
          status,
          config,
          public_summary,
          effective_from,
          effective_to
        )
      `,
      )
      .eq("key", "graduate_terms")
      .maybeSingle(),
    supabase
      .from("policy_decisions")
      .select("code, status")
      .eq("code", "D12")
      .maybeSingle(),
  ]);

  let publishedTerms: PublishedAlumniTerms | null = null;
  const isD12Resolved = decisionRes.data?.status === "resolved";

  if (policyRes.data) {
    const versions =
      (policyRes.data.policy_versions as unknown as Array<{
        id: string;
        version_number: number;
        status: string;
        config: Record<string, unknown>;
        public_summary: string | null;
        effective_from: string;
        effective_to: string | null;
      }>) || [];

    const nowIso = new Date().toISOString();
    const activeVersion =
      versions
        .filter((v) => v.status === "approved" && v.effective_from <= nowIso)
        .sort((a, b) => b.version_number - a.version_number)[0] ??
      versions
        .filter((v) => v.status === "superseded" && v.effective_from <= nowIso)
        .sort((a, b) => b.version_number - a.version_number)[0];

    if (activeVersion) {
      const cfg = activeVersion.config || {};
      publishedTerms = {
        policyId: policyRes.data.id,
        policyKey: policyRes.data.key,
        versionId: activeVersion.id,
        versionNumber: activeVersion.version_number,
        status: activeVersion.status,
        effectiveFrom: activeVersion.effective_from,
        redemptionWindowDays:
          typeof cfg.redemption_window_days === "number"
            ? cfg.redemption_window_days
            : 90,
        benefits: Array.isArray(cfg.benefits)
          ? (cfg.benefits as string[])
          : ["community_access", "alumni_directory"],
        vcRetention:
          typeof cfg.vc_retention === "string"
            ? cfg.vc_retention
            : "Earned balances are preserved; VC remains in wallet for published redemption window.",
        publicSummary: activeVersion.public_summary,
        isD12Resolved,
      };
    }
  }

  // 5. Fetch lifetime balances (XP & VC) from wallet
  let balances: GraduateBalances = {
    walletId: null,
    lifetimeXp: 0,
    postedVc: 0,
    activeHoldsVc: 0,
    availableVc: 0,
  };

  const { data: walletData } = await supabase
    .from("wallets")
    .select("id")
    .eq("user_id", userId)
    .maybeSingle();

  if (walletData) {
    const walletId = walletData.id;

    // Parallel fetch XP sum, VC sum, and active holds
    const [xpRes, vcRes, holdsRes] = await Promise.all([
      supabase
        .from("xp_transactions")
        .select("amount")
        .eq("wallet_id", walletId),
      supabase
        .from("vc_transactions")
        .select("amount")
        .eq("wallet_id", walletId),
      supabase
        .from("vc_holds")
        .select("amount")
        .eq("wallet_id", walletId)
        .eq("status", "active"),
    ]);

    const lifetimeXp = (xpRes.data || []).reduce(
      (acc, row) => acc + (row.amount || 0),
      0,
    );
    const postedVc = (vcRes.data || []).reduce(
      (acc, row) => acc + (row.amount || 0),
      0,
    );
    const activeHoldsVc = (holdsRes.data || []).reduce(
      (acc, row) => acc + (row.amount || 0),
      0,
    );
    const availableVc = Math.max(0, postedVc - activeHoldsVc);

    balances = {
      walletId,
      lifetimeXp,
      postedVc,
      activeHoldsVc,
      availableVc,
    };
  }

  // 6. Check if user holds a currently valid, active pod mentor role grant
  const grantNow = new Date().toISOString();
  const { data: mentorGrants } = await supabase
    .from("role_grants")
    .select("id, valid_from, valid_until")
    .eq("user_id", userId)
    .eq("role", "mentor")
    .eq("status", "active")
    .lte("valid_from", grantNow);

  const hasMentorRole = (mentorGrants || []).some(
    (grant) => !grant.valid_until || grant.valid_until > grantNow,
  );

  return {
    isGraduated,
    graduationRecord,
    alumniMembership,
    balances,
    publishedTerms,
    cohortEnrollment,
    hasMentorRole,
  };
}
