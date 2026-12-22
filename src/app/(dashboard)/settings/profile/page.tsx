import React from "react";
import type { Metadata } from "next";
import { getDashboardIdentity } from "@/features/identity/queries/get-dashboard-identity";
import {
  getCanonicalIdentityProfile,
  getLinkedIdentities,
  getNotificationPreferences,
  getUserSessions,
  IdentitySummaryCard,
  ProfileForm,
  IdentityLinkCards,
  NotificationPreferencesForm,
  ActiveSessionsCard,
} from "@/features/identity";

export const metadata: Metadata = {
  title: "Account Settings & Preferences (X02) | Vedam School of Technology",
  description:
    "Manage your member profile, notification preferences, linked identities, and active sessions.",
};

export default async function ProfileSettingsPage() {
  const identity = await getDashboardIdentity();
  if (!identity || !identity.authResult.isAuthorized) return null;
  const { user } = identity;
  const [
    { data: identityProfile, error: profileError },
    { institutionalIdentity, githubAccount, error: identityError },
    { preferences, isD09Resolved },
    { currentSession, providerNotice },
  ] = await Promise.all([
    getCanonicalIdentityProfile(user.id),
    getLinkedIdentities(user.id),
    getNotificationPreferences(user.id),
    getUserSessions(),
  ]);
  const profile = identityProfile?.profile ?? null;

  return (
    <div className="flex flex-col gap-6">
      {/* Page Header */}
      <section className="flex flex-col gap-1">
        <span className="text-xs font-semibold tracking-wider text-primary uppercase">
          Settings · Profile
        </span>
        <h1 className="font-heading text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
          Your profile &amp; settings
        </h1>
        <p className="text-sm text-muted-foreground sm:text-base">
          Manage your personal details, linked identities, notifications, and
          active sessions.
        </p>
      </section>

      {/* Global query errors if any */}
      {(profileError || identityError) && (
        <div className="rounded-2xl border border-[#fdece8] bg-[#fdece8] p-4 text-xs font-medium text-[#991b1b]">
          {profileError || identityError}
        </div>
      )}

      {/* Canonical Identity & Additive Role Summary */}
      <IdentitySummaryCard identityProfile={identityProfile} />

      {/* Section 1: Profile & Identities */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <div className="lg:col-span-6">
          <ProfileForm
            profile={profile}
            contactDetails={identityProfile?.contactDetails ?? null}
          />
        </div>

        <div className="lg:col-span-6">
          <IdentityLinkCards
            userEmail={user.email || ""}
            institutionalIdentity={institutionalIdentity}
            githubAccount={githubAccount}
          />
        </div>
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
    </div>
  );
}
