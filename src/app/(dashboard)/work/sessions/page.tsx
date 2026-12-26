import React from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getDashboardIdentity } from "@/features/identity/queries/get-dashboard-identity";
import { canAccessSessionsOps } from "@/features/administration/utils/admin-authorization";
import { getSessionsOpsData } from "@/features/learning/queries/get-sessions-ops-data";
import { SessionsOpsWorkspace } from "@/features/learning/components/sessions-ops-workspace";

export const metadata: Metadata = {
  title: "Sessions & Speaker Logistics | Vedam School of Technology",
  description:
    "Operations desk: manage session briefs, speaker liaison, private delivery logistics, and backup practical continuity.",
};

export default async function SessionsOpsPage() {
  const identity = await getDashboardIdentity();
  if (!identity) {
    redirect("/login?returnTo=/work/sessions");
  }
  const { authResult } = identity;
  const isAuthorized =
    authResult.isAuthorized && canAccessSessionsOps(authResult);

  if (!isAuthorized) {
    redirect("/access-denied");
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
