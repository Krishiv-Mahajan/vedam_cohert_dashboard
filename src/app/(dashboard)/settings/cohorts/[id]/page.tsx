import React from "react";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import {
  getCohortDetail,
  getCohortSchedule,
  getCohortMembers,
  CohortDetailView,
  canAccessCohortAdmin,
} from "@/features/administration";

interface CohortPageProps {
  params: Promise<{
    id: string;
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
}: CohortPageProps) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { id } = await params;

  // 1. Enforce server-side cohort admin role & scope boundaries
  const authResult = await getUserAuthorization(supabase, user.id);
  if (!canAccessCohortAdmin(authResult, id)) {
    redirect("/access-denied");
  }

  // Fetch cohort detail, schedule, members, roles, and D12 status in parallel
  const [cohort, schedule, members, roleGrantsRes, d12Res] = await Promise.all([
    getCohortDetail(id),
    getCohortSchedule(id),
    getCohortMembers(id),
    supabase
      .from("role_grants")
      .select("role, scope_type, scope_id")
      .eq("user_id", user.id)
      .eq("status", "active")
      .in("role", ["governance", "curriculum_lead", "platform_admin"]),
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

  const isD12Resolved = d12Res.data?.status === "resolved";

  return (
    <div className="py-6 sm:py-8">
      {/* Main Content Area */}
      <main className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <CohortDetailView
          cohort={cohort}
          schedule={schedule}
          members={members}
          currentUserId={user.id}
          canManageGraduation={canManageGraduation}
          isD12Resolved={isD12Resolved}
        />
      </main>
    </div>
  );
}
