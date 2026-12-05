import React from "react";
import type { Metadata } from "next";
import { AdminSubNav } from "@/components/layout";
import { createClient } from "@/lib/supabase/server";
import {
  getCanonicalIdentityProfile,
  getLinkedIdentities,
  getNotificationPreferences,
  getUserSessions,
  getUserAuthorization,
  IdentitySummaryCard,
  ProfileForm,
  IdentityLinkCards,
  NotificationPreferencesForm,
  ActiveSessionsCard,
} from "@/features/identity";
import { getAdminSubNavCapabilities } from "@/features/administration";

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

  // 1. Fetch canonical identity profile & personal details
  const { data: identityProfile, error: profileError } =
    await getCanonicalIdentityProfile(user.id);
  const profile = identityProfile?.profile ?? null;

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

  // 5. Evaluate authorization for secondary navigation
  const authResult = await getUserAuthorization(supabase, user.id);
  const navCapabilities = getAdminSubNavCapabilities(authResult);

  return (
    <div className="py-6 sm:py-8">
      {/* Main Content */}
      <main className="mx-auto max-w-5xl space-y-6 px-4 sm:px-6 lg:px-8">
        <AdminSubNav className="mb-6" capabilities={navCapabilities} />

        {/* Title */}
        <div className="mb-6">
          <h1 className="font-heading text-xl font-bold tracking-tight text-foreground sm:text-2xl">
            Account &amp; System Settings
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Manage personal profile, notifications, session security, and
            technical infrastructure.
          </p>
        </div>

        {/* Global query errors if any */}
        {(profileError || identityError) && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700">
            {profileError || identityError}
          </div>
        )}

        {/* Canonical Identity & Additive Role Summary */}
        <IdentitySummaryCard identityProfile={identityProfile} />

        {/* Section 1: Profile & Identities */}
        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-2">
          {/* Left Column: Editable Profile Form */}
          <ProfileForm
            profile={profile}
            contactDetails={identityProfile?.contactDetails ?? null}
          />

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
