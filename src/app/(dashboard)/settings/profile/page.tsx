import React from "react";
import type { Metadata } from "next";
import { getDashboardIdentity } from "@/features/identity/queries/get-dashboard-identity";
import { getCanonicalIdentityProfile } from "@/features/identity/queries/get-user-profile";
import { getLinkedIdentities } from "@/features/identity/queries/get-linked-identities";
import { getNotificationPreferences } from "@/features/identity/queries/get-notification-preferences";
import { getUserSessions } from "@/features/identity/queries/get-user-sessions";
import { IdentitySummaryCard } from "@/features/identity/components/identity-summary-card";
import { ProfileForm } from "@/features/identity/components/profile-form";
import { IdentityLinkCards } from "@/features/identity/components/identity-link-cards";
import { NotificationPreferencesForm } from "@/features/identity/components/notification-preferences-form";
import { ActiveSessionsCard } from "@/features/identity/components/active-sessions-card";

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
  const identity = await getDashboardIdentity();
  if (!identity || !identity.authResult.isAuthorized) return null;
  const { user } = identity;
  const [
    { data: identityProfile, error: profileError },
    {
      institutionalIdentity,
      githubAccount,
      isD08Resolved,
      error: identityError,
    },
    { preferences, isD09Resolved },
    { currentSession, providerNotice },
  ] = await Promise.all([
    getCanonicalIdentityProfile(user.id),
    getLinkedIdentities(user.id),
    getNotificationPreferences(user.id),
    getUserSessions(),
  ]);
  const isGitHubActive = githubAccount?.status === "active";
  const rawNotice = github ? GITHUB_NOTICES[github] : undefined;
  const githubNotice =
    rawNotice &&
    !(
      (github === "connected" || github === "already_linked") &&
      !isGitHubActive
    ) &&
    !((github === "unlinked" || github === "not_linked") && isGitHubActive)
      ? rawNotice
      : undefined;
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

      {githubNotice && (
        <div
          role="status"
          className={
            githubNotice.tone === "success"
              ? "rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-800"
              : githubNotice.tone === "warning"
                ? "rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800"
                : "rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800"
          }
        >
          {githubNotice.message}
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
            isD08Resolved={isD08Resolved}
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
