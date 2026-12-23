import React from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import { canAccessContentPublishing } from "@/features/administration/utils/admin-authorization";
import { AccessDeniedState } from "@/components/shared";
import { getContentPublishingData } from "@/features/public-content/content-publishing-queries";
import { ContentPublishingWorkspace } from "@/features/public-content/components/content-publishing-workspace";

export const metadata: Metadata = {
  title: "Content Publishing Desk (A05) | Vedam School of Technology",
  description:
    "Manage public, cohort, and internal content publishing, traceable versioning, and audience separation (F28).",
};

export default async function ContentPublishingPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?returnTo=/admin/content");
  }

  // 1. Strict Server-Side Authorization Check (IA02 / F28)
  // Accessible to Community Publisher (community_publisher), Governance, or Platform Admin
  const authResult = await getUserAuthorization(supabase, user.id);
  const isAuthorized =
    authResult.isAuthorized && canAccessContentPublishing(authResult);

  if (!isAuthorized) {
    return (
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <AccessDeniedState
          message="You do not hold an active Community Publisher, Content Owner, or Governance role required to access the Content Publishing Desk."
          actionHref="/welcome"
          actionLabel="Go to Dashboard"
        />
      </main>
    );
  }

  // 2. Fetch content items under session client RLS
  const { data, error } = await getContentPublishingData();

  if (error || !data) {
    return (
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-6 text-center text-xs text-destructive">
          <p className="font-bold">Unable to load Content Publishing data</p>
          <p className="mt-1">
            {error || "Failed to initialize publishing desk."}
          </p>
        </div>
      </main>
    );
  }

  const userRoles = (authResult.activeRoles || []).map((r) => r.role);

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <ContentPublishingWorkspace initialData={data} userRoles={userRoles} />
    </main>
  );
}
