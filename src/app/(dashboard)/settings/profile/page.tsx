import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import {
  User,
  Shield,
  Scale,
  Layers,
  GraduationCap,
  FileSpreadsheet,
  History,
  Server,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import {
  getUserProfile,
  getLinkedIdentities,
  getNotificationPreferences,
  getUserSessions,
  ProfileForm,
  IdentityLinkCards,
  NotificationPreferencesForm,
  ActiveSessionsCard,
  SignOutButton,
} from "@/features/identity";

export const metadata: Metadata = {
  title: "Account Settings & Preferences (X02) | Vedam School of Technology",
  description:
    "Manage your member profile, notification preferences, linked identities, and active sessions.",
};

export default async function ProfileSettingsPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return null;
  }

  // 1. Fetch profile details
  const { profile, error: profileError } = await getUserProfile(user.id);

  // 2. Fetch linked institutional and GitHub identities
  const {
    institutionalIdentity,
    githubAccount,
    error: identityError,
  } = await getLinkedIdentities(user.id);

  // 3. Fetch notification preferences & Decision D09 status
  const { preferences, isD09Resolved } = await getNotificationPreferences(
    user.id,
  );

  // 4. Fetch session metadata & provider capabilities
  const { currentSession, providerNotice } = await getUserSessions();

  return (
    <div className="min-h-screen bg-[#FAF8FF]">
      {/* Top Header */}
      <header className="border-b border-purple-100 bg-white/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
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
              Account Settings (X02)
            </span>
          </div>

          <div className="flex items-center gap-4">
            <Link
              href="/welcome"
              className="text-xs font-medium text-purple-600 hover:text-purple-700"
            >
              &larr; Back to Dashboard
            </Link>
            <SignOutButton
              variant="outline"
              className="px-3.5 py-1.5 text-xs"
            />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-5xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
        {/* Navigation Bar */}
        <div className="flex flex-col gap-4 border-b border-purple-100 pb-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-gray-900 sm:text-3xl">
              Account &amp; System Settings
            </h1>
            <p className="mt-1 text-xs text-gray-600">
              Manage personal profile, notifications, session security, and
              technical infrastructure.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="flex items-center gap-1.5 rounded-lg border border-purple-300 bg-purple-50 px-3 py-1.5 text-xs font-semibold text-purple-900 shadow-2xs">
              <User className="h-3.5 w-3.5 text-purple-700" />
              <span>Personal (X02)</span>
            </span>
            <Link
              href="/settings/roles"
              className="flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
            >
              <Shield className="h-3.5 w-3.5 text-zinc-500" />
              <span>Roles</span>
            </Link>
            <Link
              href="/settings/policies"
              className="flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
            >
              <Scale className="h-3.5 w-3.5 text-zinc-500" />
              <span>Policies</span>
            </Link>
            <Link
              href="/approvals"
              className="flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
            >
              <Layers className="h-3.5 w-3.5 text-zinc-500" />
              <span>Approvals</span>
            </Link>
            <Link
              href="/settings/cohorts"
              className="flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
            >
              <GraduationCap className="h-3.5 w-3.5 text-zinc-500" />
              <span>Cohorts</span>
            </Link>
            <Link
              href="/settings/imports"
              className="flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-zinc-500" />
              <span>Imports</span>
            </Link>
            <Link
              href="/settings/audit"
              className="flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
            >
              <History className="h-3.5 w-3.5 text-zinc-500" />
              <span>Audit Trail</span>
            </Link>
            <Link
              href="/settings/system"
              className="flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
            >
              <Server className="h-3.5 w-3.5 text-zinc-500" />
              <span>System (A08)</span>
            </Link>
          </div>
        </div>

        {/* Global query errors if any */}
        {(profileError || identityError) && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700">
            {profileError || identityError}
          </div>
        )}

        {/* Section 1: Profile & Identities */}
        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-2">
          {/* Left Column: Editable Profile Form */}
          <ProfileForm profile={profile} />

          {/* Right Column: Linked Identities & D08 Status */}
          <IdentityLinkCards
            userEmail={user.email || ""}
            institutionalIdentity={institutionalIdentity}
            githubAccount={githubAccount}
          />
        </div>

        {/* Section 2: Notification Channels & Preferences */}
        <NotificationPreferencesForm
          initialPreferences={preferences}
          isD09Resolved={isD09Resolved}
        />

        {/* Section 3: Active Sessions & Device Security */}
        <ActiveSessionsCard
          currentSession={currentSession}
          providerNotice={providerNotice}
        />
      </main>
    </div>
  );
}
