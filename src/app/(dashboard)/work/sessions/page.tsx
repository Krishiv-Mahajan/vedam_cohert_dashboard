import React from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import { canAccessSessionsOps } from "@/features/administration/utils/admin-authorization";
import { AccessDeniedState } from "@/components/shared";
import { getSessionsOpsData } from "@/features/learning/queries/get-sessions-ops-data";
import { SessionsOpsWorkspace } from "@/features/learning/components/sessions-ops-workspace";

export const metadata: Metadata = {
  title: "Sessions & Speaker Logistics (W12) | Vedam School of Technology",
  description:
    "F22 operations desk: manage session briefs, speaker liaison, private delivery logistics, and backup practical continuity.",
};

export default async function SessionsOpsPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?returnTo=/work/sessions");
  }

  // 1. Strict Server-Side RBAC Check (IA02)
  // Accessible ONLY to OPS (event_operations), GOV (governance), SYS (platform_admin), or curriculum_lead
  const authResult = await getUserAuthorization(supabase, user.id);
  const isAuthorized =
    authResult.isAuthorized && canAccessSessionsOps(authResult);

  if (!isAuthorized) {
    return (
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <AccessDeniedState
          message="You do not hold an active Event Operations (OPS) or Governance role required to access Sessions & Speaker Logistics."
          actionHref="/welcome"
          actionLabel="Go to Dashboard"
        />
      </main>
    );
  }

  // 2. Fetch Sessions & Logistics under RLS
  const { data, error } = await getSessionsOpsData();

  if (error || !data) {
    return (
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-center text-xs text-rose-800">
          <p className="font-bold">Unable to load Session Operations data</p>
          <p className="mt-1">{error || "No active cohort found."}</p>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <SessionsOpsWorkspace initialData={data} />
    </main>
  );
}
