import React from "react";
import type { Metadata } from "next";
import Image from "next/image";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { SignOutButton } from "@/features/identity/components/sign-out-button";

export const metadata: Metadata = {
  title: "Welcome | Vedam School of Technology",
  description: "Welcome to Vedam Cohort Dashboard",
};

export default async function WelcomePage() {
  const supabase = await createClient();

  // 1. Server-Side Authentication Verification
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  // 2. User Display Name from Authenticated Identity
  const displayName =
    (user.user_metadata?.full_name as string | undefined) ||
    (user.user_metadata?.name as string | undefined) ||
    user.email?.split("@")[0] ||
    "Member";

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF8FF]">
      {/* Top Navigation Bar */}
      <header className="border-b border-purple-100 bg-white/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <Image
              src="/brand/vedam-logo.png"
              alt="Vedam School of Technology"
              width={140}
              height={40}
              className="h-8 w-auto object-contain sm:h-9"
              priority
            />
          </div>

          <div className="flex items-center gap-4">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-semibold text-gray-900">
                {displayName}
              </p>
              <p className="text-xs text-gray-500">{user.email}</p>
            </div>
            <SignOutButton
              variant="outline"
              className="px-3.5 py-1.5 text-xs sm:px-4 sm:py-2 sm:text-sm"
            />
          </div>
        </div>
      </header>

      {/* Main Welcome Container */}
      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col items-center justify-center px-4 py-12 sm:px-6">
        <div className="w-full rounded-3xl border border-purple-100 bg-white p-8 shadow-sm sm:p-12">
          {/* Status Chip */}
          <div className="mb-6 flex">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Authenticated · Vedam Cohort
            </span>
          </div>

          {/* Heading */}
          <h1 className="text-3xl font-extrabold tracking-tight text-gray-900 sm:text-4xl">
            Welcome to Vedam, {displayName}!
          </h1>

          <p className="mt-4 text-base leading-relaxed text-gray-600 sm:text-lg">
            You are successfully authenticated. Your cohort environment is
            ready.
          </p>

          {/* Summary Details */}
          <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-gray-100 bg-gray-50/50 p-5">
              <span className="text-xs font-medium text-gray-500">
                Account Email
              </span>
              <p className="mt-1 text-sm font-semibold text-gray-900">
                {user.email}
              </p>
            </div>

            <div className="rounded-2xl border border-gray-100 bg-gray-50/50 p-5">
              <span className="text-xs font-medium text-gray-500">
                Enrolled Program
              </span>
              <p className="mt-1 text-sm font-semibold text-gray-900">
                Vedam Software Cohort
              </p>
            </div>
          </div>

          {/* Notification Note */}
          <div className="mt-8 rounded-2xl border border-purple-100 bg-purple-50/40 p-4">
            <p className="text-xs leading-relaxed text-purple-900">
              <strong>Notice:</strong> This is the onboarding landing surface
              for authenticated sessions. Full student learning tracks,
              missions, and pod spaces will connect directly to this
              authenticated session as those feature modules are brought online.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
