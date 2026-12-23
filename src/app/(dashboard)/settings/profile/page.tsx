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

const GITHUB_NOTICES: Record<
  string,
  { tone: "success" | "warning" | "error"; message: string }
> = {
  connected: {
    tone: "success",
    message:
      "GitHub connected. Your pull requests can now be attributed to you.",
  },
  unlinked: {
    tone: "success",
    message:
      "GitHub disconnected. Contributions already attributed to that account stay attributed.",
  },
  not_linked: {
    tone: "warning",
    message: "No GitHub account is linked to your profile.",
  },
  already_linked: {
    tone: "warning",
    message: "A GitHub account is already linked to your profile.",
  },
  pending_approval: {
    tone: "warning",
    message:
      "GitHub sign-in worked, but account linking is still waiting on governance approval (decision D08). Nothing was saved; try again once it is approved.",
  },
  duplicate: {
    tone: "error",
    message:
      "That GitHub account is already linked to another member record. Contact the programme team if that is wrong.",
  },
  denied: {
    tone: "warning",
    message: "GitHub sign-in was cancelled, so nothing was linked.",
  },
  state_mismatch: {
    tone: "error",
    message:
      "That sign-in attempt did not come from this browser session. Start again from this page.",
  },
  not_configured: {
    tone: "warning",
    message:
      "GitHub sign-in is not configured on this deployment yet. Nothing was linked.",
  },
  exchange_failed: {
    tone: "error",
    message:
      "GitHub did not accept the sign-in just now. Try again in a moment.",
  },
  identity_failed: {
    tone: "error",
    message:
      "GitHub did not tell us which account signed in. Try again in a moment.",
  },
  failed: {
    tone: "error",
    message: "Could not link your GitHub account. Try again in a moment.",
  },
};

interface ProfileSettingsPageProps {
  searchParams: Promise<{ github?: string }>;
}

export default async function ProfileSettingsPage({
  searchParams,
}: ProfileSettingsPageProps) {
  const { github } = await searchParams;
  const githubNotice = github ? GITHUB_NOTICES[github] : undefined;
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

        {githubNotice && (
          <div
            role="status"
            className={
              githubNotice.tone === "success"
                ? "mb-6 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-800"
                : githubNotice.tone === "warning"
                  ? "mb-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800"
                  : "mb-6 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800"
            }
          >
            {githubNotice.message}
          </div>
        )}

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
