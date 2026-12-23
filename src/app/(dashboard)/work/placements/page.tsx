import React from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity/queries/get-user-authorization";
import { canManagePlacements } from "@/features/administration/utils/admin-authorization";
import { AccessDeniedState, ErrorState } from "@/components/shared";
import {
  WorkPlacementsWorkspace,
  getWorkPlacementsDesk,
} from "@/features/mentorship";

export const metadata: Metadata = {
  title: "Track & Pod Placement Manager (W02 / F08) | Vedam Cohort Dashboard",
  description:
    "Manage single primary track placements, pod formation, and mentor assignments for enrolled cohort learners.",
};

interface PlacementsPageProps {
  searchParams: Promise<{ cohortId?: string }>;
}

/**
 * W02 Track & Pod Placement Manager.
 *
 * Strict RBAC & Invariants:
 * 1. Accessible ONLY to authorized placement staff: platform_admin, governance, curriculum_lead, or track_lead.
 * 2. Unauthorized roles (STU, APP, PUB, etc.) receive AccessDeniedState (403).
 * 3. Enforces single primary track rule and Day 49 transfer cutoff rules.
 * 4. All reads & mutations run through server Supabase client with PostgreSQL RLS & command RPCs.
 */
export default async function PlacementsManagerPage({
  searchParams,
}: PlacementsPageProps) {
  const { cohortId } = await searchParams;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    const returnTo = cohortId
      ? `/work/placements?cohortId=${encodeURIComponent(cohortId)}`
      : "/work/placements";
    redirect(`/login?returnTo=${encodeURIComponent(returnTo)}`);
  }

  const auth = await getUserAuthorization(supabase, user.id);

  if (auth.error) {
    return (
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <ErrorState
          title="Authorization Verification Failed"
          message="A temporary error occurred while checking staff authorization. Please refresh the page."
        />
      </main>
    );
  }

  if (!canManagePlacements(auth, cohortId)) {
    return (
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <AccessDeniedState
          title="Placement Manager Access Restricted"
          message="Access to the Track &amp; Pod Placement Manager (W02) is restricted to Track Leads, Curriculum Leads, Governance Officers, and Platform Administrators."
        />
      </main>
    );
  }

  const deskData = await getWorkPlacementsDesk(cohortId);

  if (!deskData) {
    return (
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <ErrorState
          title="Cohort Placement Data Unavailable"
          message="Unable to load cohort placement data or no active cohorts were found. Please check cohort status in Administration."
        />
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <WorkPlacementsWorkspace deskData={deskData} />
    </main>
  );
}
