import React from "react";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getDashboardIdentity } from "@/features/identity/queries/get-dashboard-identity";
import {
  getAdmissionsApplications,
  canAccessAdmissionsReview,
} from "@/features/identity/queries/get-admissions-applications";
import {
  getCohortDiagnostics,
  canAccessDiagnosticsReview,
} from "@/features/identity/queries/get-cohort-diagnostics";
import { getCohortOnboardingSetup } from "@/features/identity/queries/get-cohort-onboarding-setup";
import { getCohortDetail } from "@/features/administration/queries/get-cohort-detail";
import { getCohortSchedule } from "@/features/administration/queries/get-cohort-schedule";
import { getCohortMembers } from "@/features/administration/queries/get-cohort-members";
import { getTrackPlacementsDesk } from "@/features/administration/queries/get-track-placements-desk";
import { canAccessPlacementDesk } from "@/features/administration/types/placements";
import { CohortDetailView } from "@/features/administration/components/cohort-detail-view";
import { canAccessCohortAdmin } from "@/features/administration/utils/admin-authorization";

interface CohortPageProps {
  params: Promise<{
    id: string;
  }>;
  searchParams?: Promise<{
    tab?: string;
  }>;
}

export async function generateMetadata({
  params,
}: CohortPageProps): Promise<Metadata> {
  const { id } = await params;
  const cohort = await getCohortDetail(id);

  if (!cohort) {
    return {
      title: "Cohort Not Found | Vedam School of Technology",
    };
  }

  return {
    title: `${cohort.code} - ${cohort.name} | Vedam School of Technology`,
    description: `Administrative configuration and calendar schedule for ${cohort.name}.`,
  };
}

export default async function SettingsCohortDetailPage({
  params,
  searchParams,
}: CohortPageProps) {
  const identity = await getDashboardIdentity();
  if (!identity) {
    redirect("/login");
  }
  const { user, authResult, supabase } = identity;

  const { id } = await params;
  const queryParams = searchParams ? await searchParams : {};

  if (!canAccessCohortAdmin(authResult, id)) {
    redirect("/access-denied");
  }

  // Fetch cohort detail, schedule, members, admissions, diagnostics, placements, roles, and D12 status in parallel
  const [
    cohort,
    schedule,
    members,
    admissionsRes,
    diagnosticsRes,
    onboardingSetup,
    placementsDeskData,
    roleGrantsRes,
    d12Res,
  ] = await Promise.all([
    getCohortDetail(id),
    getCohortSchedule(id),
    getCohortMembers(id),
    getAdmissionsApplications({ cohortId: id }),
    getCohortDiagnostics({ cohortId: id }),
    getCohortOnboardingSetup(id),
    getTrackPlacementsDesk(id),
    supabase
      .from("role_grants")
      .select("role, scope_type, scope_id")
      .eq("user_id", user.id)
      .eq("status", "active")
      .in("role", [
        "governance",
        "curriculum_lead",
        "platform_admin",
        "track_lead",
      ]),
    supabase
      .from("policy_decisions")
      .select("status")
      .eq("code", "D12")
      .maybeSingle(),
  ]);

  if (!cohort) {
    notFound();
  }

  // Determine if user can graduate members in this cohort
  const canManageGraduation = (roleGrantsRes.data || []).some(
    (g) =>
      g.role === "governance" ||
      g.role === "platform_admin" ||
      (g.role === "curriculum_lead" &&
        (g.scope_type === "global" || g.scope_id === id)),
  );

  const { permitted: canManageAdmissions } = canAccessAdmissionsReview(
    authResult.activeRoles,
    id,
  );

  const { permitted: canManageDiagnostics } = canAccessDiagnosticsReview(
    authResult.activeRoles,
    id,
  );

  const canManagePlacements = canAccessPlacementDesk(
    authResult,
    id,
    placementsDeskData?.tracks,
  );

  const isD12Resolved = d12Res.data?.status === "resolved";

  const activeTab =
    queryParams.tab === "placements"
      ? "placements"
      : queryParams.tab === "onboarding"
        ? "onboarding"
        : queryParams.tab === "diagnostics"
          ? "diagnostics"
          : queryParams.tab === "admissions"
            ? "admissions"
            : queryParams.tab === "members"
              ? "members"
              : queryParams.tab === "tracks"
                ? "tracks"
                : queryParams.tab === "calendar"
                  ? "calendar"
                  : queryParams.tab === "schedule"
                    ? "schedule"
                    : "overview";

  return (
    <div className="py-6 sm:py-8">
      {/* Main Content Area */}
      <main className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <CohortDetailView
          cohort={cohort}
          schedule={schedule}
          members={members}
          applications={admissionsRes.applications}
          diagnostics={diagnosticsRes.diagnostics}
          diagnosticsSummary={diagnosticsRes.summary}
          onboardingSetup={onboardingSetup}
          placementsDeskData={placementsDeskData}
          activeTab={activeTab}
          currentUserId={user.id}
          canManageGraduation={canManageGraduation}
          canManageAdmissions={canManageAdmissions}
          canManageDiagnostics={canManageDiagnostics}
          canManagePlacements={canManagePlacements}
          isD12Resolved={isD12Resolved}
        />
      </main>
    </div>
  );
}
