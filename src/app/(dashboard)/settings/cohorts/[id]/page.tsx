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

  // Fetch cohort detail and schedule in parallel
  const [cohort, schedule] = await Promise.all([
    getCohortDetail(id),
    getCohortSchedule(id),
  ]);

  if (!cohort) {
    notFound();
  }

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
          currentUserId={user.id}
        />
      </main>
    </div>
  );
}
