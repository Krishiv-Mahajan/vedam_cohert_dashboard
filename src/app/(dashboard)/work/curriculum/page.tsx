import React from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import { AccessDeniedState } from "@/components/shared";
import { getCurriculumEditorData } from "@/features/learning/queries/get-curriculum-editor-data";
import { CurriculumEditorWorkspace } from "@/features/learning/components/curriculum-editor-workspace";

export const metadata: Metadata = {
  title: "Curriculum & Workload Editor (W04) | Vedam School of Technology",
  description:
    "180-day curriculum management, weekly workload calibration, and non-destructive mission version publishing.",
};

export default async function CurriculumEditorPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?returnTo=/work/curriculum");
  }

  // 1. RBAC authorization check (CUR, TRL, GOV, SYS)
  const authResult = await getUserAuthorization(supabase, user.id);
  const activeRoles = authResult.activeRoles || [];
  const isGlobalAdmin = activeRoles.some(
    (r) =>
      (r.role === "platform_admin" || r.role === "governance") &&
      r.scope_type === "global",
  );
  const isCurriculumLead = activeRoles.some(
    (r) =>
      r.role === "curriculum_lead" ||
      (r.role === "governance" && r.scope_type === "cohort"),
  );
  const isTrackLead = activeRoles.some((r) => r.role === "track_lead");

  const isAuthorized =
    authResult.isAuthorized &&
    authResult.isStaff &&
    (isGlobalAdmin || isCurriculumLead || isTrackLead);

  if (!isAuthorized) {
    return (
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <AccessDeniedState
          message="You do not hold an active Curriculum Lead, Track Lead, or Governance role required to access the Curriculum & Workload Editor."
          actionHref="/welcome"
          actionLabel="Go to Dashboard"
        />
      </main>
    );
  }

  // 2. Fetch editor data under session client RLS
  const { data, error } = await getCurriculumEditorData();

  if (error || !data) {
    return (
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-amber-900">
          <h2 className="mb-1 text-base font-bold">
            Curriculum Workspace Unavailable
          </h2>
          <p className="text-sm opacity-90">
            {error || "No curriculum data found for active cohorts."}
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <CurriculumEditorWorkspace initialData={data} />
    </main>
  );
}
