import React from "react";
import type { InstitutionalIdentity, GitHubAccount } from "../types/profile";

interface IdentityLinkCardsProps {
  userEmail: string;
  institutionalIdentity: InstitutionalIdentity | null;
  githubAccount: GitHubAccount | null;
  isD08Resolved?: boolean;
}

export function IdentityLinkCards({
  userEmail,
  institutionalIdentity,
  githubAccount,
  isD08Resolved = false,
}: IdentityLinkCardsProps) {
  const instStatus = institutionalIdentity?.status;
  const ghStatus = githubAccount?.status;

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-lg font-bold text-foreground">
          Linked Accounts &amp; Identities
        </h3>
        <p className="mt-1 text-xs text-muted-foreground">
          Manage your verified external identities to connect your institutional
          affiliation and open-source contributions to your cohort record.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5">
        {/* Card 1: Google Authentication (Primary) */}
        <div className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-card sm:p-6">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-purple-100 bg-purple-50 font-bold text-purple-600">
                G
              </div>
              <div>
                <h4 className="text-sm font-semibold text-foreground">
                  Google Account
                </h4>
                <p className="text-xs text-muted-foreground">
                  Primary Authentication Provider
                </p>
              </div>
            </div>

            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Connected
            </span>
          </div>

          <div className="rounded-lg border border-border bg-muted p-3 text-xs text-foreground">
            <span className="font-medium text-muted-foreground">
              Logged in as:{" "}
            </span>
            <strong className="text-foreground">{userEmail}</strong>
          </div>
        </div>

        {/* Card 2: Institutional Affiliation */}
        <div className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-card sm:p-6">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-blue-100 bg-blue-50 font-bold text-blue-600">
                🏛️
              </div>
              <div>
                <h4 className="text-sm font-semibold text-foreground">
                  Institutional Identity
                </h4>
                <p className="text-xs text-muted-foreground">
                  College or University Single Sign-On
                </p>
              </div>
            </div>

            {instStatus === "verified" && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Verified
              </span>
            )}
            {instStatus === "duplicate_review" && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-purple-50 px-2.5 py-1 text-xs font-semibold text-purple-700 ring-1 ring-purple-200">
                <span className="h-1.5 w-1.5 rounded-full bg-purple-500" />
                Held for Review (Duplicate Match)
              </span>
            )}
            {instStatus === "pending" && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 ring-1 ring-blue-200">
                <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
                Verification Pending
              </span>
            )}
            {instStatus === "revoked" && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 ring-1 ring-rose-200">
                <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
                Revoked
              </span>
            )}
            {!instStatus && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700 ring-1 ring-amber-200">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                Unlinked · Decision D08
              </span>
            )}
          </div>

          {instStatus === "verified" && institutionalIdentity && (
            <div className="space-y-1 rounded-lg border border-border bg-muted p-3 text-xs text-foreground">
              <div>
                <span className="font-medium text-muted-foreground">
                  Institution:{" "}
                </span>
                <strong className="text-foreground">
                  {institutionalIdentity.institution_name ||
                    "Verified University"}
                </strong>
              </div>
              <div>
                <span className="font-medium text-muted-foreground">
                  Email:{" "}
                </span>
                <span className="text-foreground">
                  {institutionalIdentity.email}
                </span>
              </div>
              {institutionalIdentity.verified_at && (
                <div className="text-[11px] text-muted-foreground">
                  Verified on{" "}
                  {new Date(
                    institutionalIdentity.verified_at,
                  ).toLocaleDateString()}
                </div>
              )}
            </div>
          )}

          {instStatus === "duplicate_review" && institutionalIdentity && (
            <div className="space-y-2 rounded-lg border border-purple-200 bg-purple-50/70 p-3.5 text-xs text-purple-900">
              <p className="font-semibold text-purple-950">
                Duplicate Identity Held for Review (SOP 06/21)
              </p>
              <p className="text-[11px] leading-relaxed text-purple-800">
                This institutional identity matches an existing record and has
                been held for administrative review per Feature Book rules.
                Learning and dashboard access remain active.
              </p>
              <div className="pt-1 text-[11px] text-purple-700">
                Subject/Email: {institutionalIdentity.email}
              </div>
            </div>
          )}

          {instStatus === "pending" && institutionalIdentity && (
            <div className="space-y-1 rounded-lg border border-blue-200 bg-blue-50/70 p-3 text-xs text-blue-800">
              <p className="font-medium">Verification in progress</p>
              <p className="text-[11px] text-blue-700">
                Awaiting institutional confirmation for{" "}
                {institutionalIdentity.email}.
              </p>
            </div>
          )}

          {instStatus === "revoked" && institutionalIdentity && (
            <div className="space-y-1 rounded-lg border border-rose-200 bg-rose-50/70 p-3 text-xs text-rose-800">
              <p className="font-semibold text-rose-900">
                Identity Link Revoked
              </p>
              <p className="text-[11px] text-rose-700">
                Reason:{" "}
                {institutionalIdentity.revoke_reason || "Administrative review"}
              </p>
            </div>
          )}

          {!instStatus && !isD08Resolved && (
            <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50/70 p-3.5">
              <p className="text-xs leading-relaxed text-amber-800">
                <strong>Pending Governance Ratification (Decision D08):</strong>{" "}
                Institutional single sign-on provider options (Google Workspace
                or SAML) and institutional email domain whitelists are awaiting
                governance ratification.
              </p>
              <p className="text-[11px] text-amber-700">
                Institutional verification is temporarily disabled to prevent
                unverified record creation. No action is required from you at
                this time.
              </p>
            </div>
          )}

          <div className="flex justify-end pt-1">
            <button
              type="button"
              disabled
              title="Verification disabled pending Decision D08 ratification."
              className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-xl border border-border bg-gray-100 px-4 py-2 text-xs font-semibold text-muted-foreground"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 20 20"
                fill="currentColor"
                className="h-3.5 w-3.5"
              >
                <path
                  fillRule="evenodd"
                  d="M10 1a4.5 4.5 0 00-4.5 4.5V9H5a2 2 0 00-2 2v6a2 2 0 002 2h10a2 2 0 002-2v-6a2 2 0 00-2-2h-.5V5.5A4.5 4.5 0 0010 1zm3 8V5.5a3 3 0 10-6 0V9h6z"
                  clipRule="evenodd"
                />
              </svg>
              Verify Institution (Gated)
            </button>
          </div>
        </div>

        {/* Card 3: GitHub Account Linking */}
        <div className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-card sm:p-6">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gray-900 font-bold text-white">
                <svg
                  className="h-5 w-5"
                  fill="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    fillRule="evenodd"
                    clipRule="evenodd"
                    d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
                  />
                </svg>
              </div>
              <div>
                <h4 className="text-sm font-semibold text-foreground">
                  GitHub Profile
                </h4>
                <p className="text-xs text-muted-foreground">
                  Open Source Contribution Identity
                </p>
              </div>
            </div>

            {ghStatus === "active" && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Active
              </span>
            )}
            {ghStatus === "duplicate_review" && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-purple-50 px-2.5 py-1 text-xs font-semibold text-purple-700 ring-1 ring-purple-200">
                <span className="h-1.5 w-1.5 rounded-full bg-purple-500" />
                Held for Review (Duplicate Match)
              </span>
            )}
            {ghStatus === "unlinked" && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-gray-100 px-2.5 py-1 text-xs font-semibold text-muted-foreground ring-1 ring-gray-200">
                <span className="h-1.5 w-1.5 rounded-full bg-gray-400" />
                Unlinked
              </span>
            )}
            {!ghStatus && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700 ring-1 ring-amber-200">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                Unlinked · Decision D08
              </span>
            )}
          </div>

          {ghStatus === "active" && githubAccount && (
            <div className="space-y-1.5 rounded-lg border border-border bg-muted p-3 text-xs text-foreground">
              <div>
                <span className="font-medium text-muted-foreground">
                  Username:{" "}
                </span>
                <strong className="text-foreground">
                  @{githubAccount.login}
                </strong>
              </div>
              <div>
                <span className="font-medium text-muted-foreground">
                  Immutable User ID:{" "}
                </span>
                <span className="font-mono text-foreground">
                  {githubAccount.github_user_id}
                </span>
              </div>
              {githubAccount.linked_at && (
                <div className="text-[11px] text-muted-foreground">
                  Linked on{" "}
                  {new Date(githubAccount.linked_at).toLocaleDateString()}
                </div>
              )}

              {/* Observed handle rename history */}
              {githubAccount.login_history &&
                githubAccount.login_history.length > 1 && (
                  <div className="mt-2 border-t border-border pt-2 text-[11px] text-muted-foreground">
                    <span className="font-medium text-muted-foreground">
                      Observed handle history:{" "}
                    </span>
                    {githubAccount.login_history
                      .map((h) => `@${h.login}`)
                      .join(" \u2192 ")}
                  </div>
                )}
            </div>
          )}

          {ghStatus === "duplicate_review" && githubAccount && (
            <div className="space-y-2 rounded-lg border border-purple-200 bg-purple-50/70 p-3.5 text-xs text-purple-900">
              <p className="font-semibold text-purple-950">
                Duplicate Account Held for Review (PR Verification R06)
              </p>
              <p className="text-[11px] leading-relaxed text-purple-800">
                This GitHub account has been associated with multiple member
                records and is held for review. Ordinary learning access remains
                available.
              </p>
              <p className="text-[11px] leading-relaxed text-purple-800">
                You cannot connect another account until this is cleared.
                Contact the programme team and they will resolve it with you.
              </p>
              <div className="pt-1 text-[11px] text-purple-700">
                GitHub User ID: {githubAccount.github_user_id}
              </div>
            </div>
          )}

          {ghStatus === "unlinked" && githubAccount && (
            <div className="space-y-1 rounded-lg border border-border bg-muted p-3 text-xs text-muted-foreground">
              <p className="font-semibold text-foreground">Account Unlinked</p>
              <p className="text-[11px] text-muted-foreground">
                Reason: {githubAccount.unlink_reason || "User requested unlink"}
              </p>
            </div>
          )}

          {!ghStatus && !isD08Resolved && (
            <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50/70 p-3.5">
              <p className="text-xs leading-relaxed text-amber-800">
                <strong>Pending Scope Approval (Decision D08):</strong> GitHub
                OAuth minimum required scopes (read-only email vs. repository
                contribution access) are awaiting governance ratification.
              </p>
              <p className="text-[11px] text-amber-700">
                Per Feature Book rules, contribution award attribution relies on
                immutable GitHub User IDs. Account linking will open once
                approved OAuth scopes are published.
              </p>
            </div>
          )}

          {!ghStatus && isD08Resolved && (
            <div className="rounded-lg border border-border bg-muted/50 p-3.5 text-xs text-muted-foreground">
              Not linked yet. Connect your GitHub account once so your immutable
              GitHub User ID can attribute pull requests and contributions.
            </div>
          )}

          <div className="flex justify-end pt-1">
            {ghStatus === "active" && (
              <form
                action="/api/integrations/github/unlink"
                method="post"
                className="mr-2"
              >
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-gray-300 bg-white px-4 py-2 text-xs font-semibold text-gray-700 transition-colors hover:bg-gray-50"
                >
                  Disconnect GitHub
                </button>
              </form>
            )}
            {(!ghStatus || ghStatus === "unlinked") && (
              // eslint-disable-next-line @next/next/no-html-link-for-pages -- API route that starts the GitHub OAuth handshake: this must be a full page navigation, not a client-side route change
              <a
                href="/api/integrations/github/connect"
                className="inline-flex items-center gap-1.5 rounded-xl bg-gray-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-gray-800"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 20 20"
                  fill="currentColor"
                  className="h-3.5 w-3.5"
                  aria-hidden="true"
                >
                  <path
                    fillRule="evenodd"
                    d="M10 1a4.5 4.5 0 00-4.5 4.5V9H5a2 2 0 00-2 2v6a2 2 0 002 2h10a2 2 0 002-2v-6a2 2 0 00-2-2h-.5V5.5A4.5 4.5 0 0010 1zm3 8V5.5a3 3 0 10-6 0V9h6z"
                    clipRule="evenodd"
                  />
                </svg>
                Connect GitHub
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
