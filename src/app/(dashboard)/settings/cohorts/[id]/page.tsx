import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import {
  getCohortDetail,
  getCohortSchedule,
  getCohortMembers,
  CohortDetailView,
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
      .in("role", ["governance", "curriculum_lead"]),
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
      (g.role === "curriculum_lead" &&
        (g.scope_type === "global" || g.scope_id === id)),
  );

  const isD12Resolved = d12Res.data?.status === "resolved";

  return (
    <div className="min-h-screen bg-[#FAF8FF]">
      {/* Top Header */}
      <header className="border-b border-purple-100 bg-white/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <Link href="/welcome">
              <Image
                src="/brand/vedam-logo.png"
                alt="Vedam School of Technology"
                width={140}
                height={40}
                className="h-8 w-auto object-contain"
                priority
              />
            </Link>
            <span className="text-gray-300">|</span>
            <span className="text-xs font-semibold tracking-wide text-purple-900 uppercase">
              Cohort Configuration Desk (A01)
            </span>
          </div>

          <div className="flex items-center gap-4">
            <Link
              href="/settings/cohorts"
              className="flex items-center gap-1.5 text-xs font-medium text-gray-600 hover:text-purple-900"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Cohorts</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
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
