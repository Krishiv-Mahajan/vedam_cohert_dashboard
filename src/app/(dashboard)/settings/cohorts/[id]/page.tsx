import React from "react";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  getUserAuthorization,
  getAdmissionsApplications,
  canAccessAdmissionsReview,
  getCohortDiagnostics,
  canAccessDiagnosticsReview,
} from "@/features/identity";
import {
  getCohortDetail,
  getCohortSchedule,
  getCohortMembers,
  getTrackPlacementsDesk,
  canAccessPlacementDesk,
  CohortDetailView,
  canAccessCohortAdmin,
} from "@/features/administration";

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
    title: `${cohort.code} - ${cohort.name} (F30) | Vedam School of Technology`,
    description: `Administrative configuration and calendar schedule for ${cohort.name}.`,
  };
}

export default async function SettingsCohortDetailPage({
  params,
  searchParams,
}: CohortPageProps) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { id } = await params;
  const queryParams = searchParams ? await searchParams : {};

  // 1. Enforce server-side cohort admin role & scope boundaries
  const authResult = await getUserAuthorization(supabase, user.id);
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
    placementsDeskData,
    roleGrantsRes,
    d12Res,
  ] = await Promise.all([
    getCohortDetail(id),
    getCohortSchedule(id),
    getCohortMembers(id),
    getAdmissionsApplications({ cohortId: id }),
    getCohortDiagnostics({ cohortId: id }),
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

  const initialTab =
    queryParams.tab === "placements"
      ? "placements"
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
          placementsDeskData={placementsDeskData}
          initialTab={initialTab}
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
