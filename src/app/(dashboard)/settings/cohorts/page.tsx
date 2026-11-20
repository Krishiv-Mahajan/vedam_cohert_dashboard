import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { redirect } from "next/navigation";
import {
  ArrowLeft,
  User,
  Shield,
  Layers,
  Scale,
  GraduationCap,
  FileSpreadsheet,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import { getAdminCohorts, CohortsInbox } from "@/features/administration";

export const metadata: Metadata = {
  title: "Cohort Administration (F30 / A01) | Vedam School of Technology",
  description:
    "Configure cohort metadata, academic year intake eligibility, calendar schedules, and track capacity allocations.",
};

export default async function SettingsCohortsPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  // 1. Evaluate user authorization & staff roles
  const authResult = await getUserAuthorization(supabase, user.id);
  const isGovernance = authResult.activeRoles.some(
    (r) => r.role === "governance",
  );
  const isCurriculumLead = authResult.activeRoles.some(
    (r) => r.role === "curriculum_lead",
  );

  // 2. Fetch all cohorts
  const cohorts = await getAdminCohorts();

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
              href="/welcome"
              className="flex items-center gap-1.5 text-xs font-medium text-gray-600 hover:text-purple-900"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Dashboard</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Navigation Breadcrumb / Settings Navigation */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-gray-200 pb-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-gray-900 sm:text-2xl">
              Cohort Configuration &amp; Management (F30)
            </h1>
            <p className="mt-1 text-xs text-gray-500">
              Manage cohort settings, intake year eligibility, calendar
              schedules, and 4-track capacity allocations.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/settings/profile"
              className="flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
            >
              <User className="h-3.5 w-3.5 text-gray-500" />
              <span>Profile</span>
            </Link>
            <Link
              href="/settings/roles"
              className="flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
            >
              <Shield className="h-3.5 w-3.5 text-gray-500" />
              <span>Roles &amp; Access</span>
            </Link>
            <Link
              href="/settings/policies"
              className="flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
            >
              <Scale className="h-3.5 w-3.5 text-gray-500" />
              <span>Policies</span>
            </Link>
            <Link
              href="/approvals"
              className="flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
            >
              <Layers className="h-3.5 w-3.5 text-gray-500" />
              <span>Approvals</span>
            </Link>
            <span className="flex items-center gap-1.5 rounded-lg border border-purple-300 bg-purple-50 px-3 py-1.5 text-xs font-semibold text-purple-900 shadow-2xs">
              <GraduationCap className="h-3.5 w-3.5 text-purple-700" />
              <span>Cohorts</span>
            </span>
            <Link
              href="/settings/imports"
              className="flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-gray-500" />
              <span>Imports</span>
            </Link>
          </div>
        </div>

        {/* Read-Only Notice if not governance / curriculum_lead */}
        {!isGovernance && !isCurriculumLead && (
          <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-xs text-amber-900">
            <span className="font-semibold">Notice:</span> You are viewing the
            cohort desk in read-only mode. Creating cohorts, drafting calendar
            versions, and managing track capacities require a{" "}
            <strong>governance</strong> or <strong>curriculum_lead</strong> role
            grant.
          </div>
        )}

        {/* Cohorts Inbox Component */}
        <CohortsInbox
          cohorts={cohorts}
          isGovernance={isGovernance}
          isCurriculumLead={isCurriculumLead}
        />
      </main>
    </div>
  );
}
