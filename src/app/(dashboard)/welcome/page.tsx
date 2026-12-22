import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  ChevronRight,
  Compass,
  FolderKanban,
  GitBranch,
  GitPullRequest,
  Gift,
  GraduationCap,
  ShieldCheck,
  User,
  Wallet,
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  Briefcase,
  Award,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import {
  getUserAuthorization,
  getStudentOnboarding,
} from "@/features/identity";
import { resolveNavigation } from "@/components/layout";
import { loadOwnWallet } from "@/features/rewards/queries/load-own-wallet";
import { getMyClaims } from "@/features/contributions/queries/get-my-claims";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Home | Vedam School of Technology",
  description: "Vedam Cohort Dashboard Home",
};

function getWorkspaceIcon(href: string) {
  if (href.startsWith("/onboarding")) return Compass;
  if (href.startsWith("/app/issues")) return GitPullRequest;
  if (href.startsWith("/app/contributions")) return GitBranch;
  if (href.startsWith("/app/projects") || href.startsWith("/work/projects"))
    return FolderKanban;
  if (
    href.startsWith("/app/assessments") ||
    href.startsWith("/work/assessments")
  )
    return ClipboardCheck;
  if (href.startsWith("/app/portfolio")) return Briefcase;
  if (href.startsWith("/app/recognition")) return Award;
  if (href.startsWith("/rewards/wallet")) return Wallet;
  if (href.startsWith("/rewards")) return Gift;
  if (href.startsWith("/alumni")) return GraduationCap;
  if (href.startsWith("/reporting")) return BarChart3;
  if (href.startsWith("/approvals")) return CheckCircle2;
  if (href.startsWith("/work/")) return ShieldCheck;
  if (href.startsWith("/settings/profile")) return User;
  return ShieldCheck;
}

export default async function HomePage() {
  const supabase = await createClient();

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    redirect("/login");
  }

  const authResult = await getUserAuthorization(supabase, user.id);

  if (authResult.error) {
    redirect("/login?error=not_registered");
  }

  if (!authResult.isAuthorized) {
    redirect("/access-denied");
  }

  const displayName =
    (user.user_metadata?.full_name as string | undefined) ||
    (user.user_metadata?.name as string | undefined) ||
    user.email?.split("@")[0] ||
    "Member";

  const navigationModel = resolveNavigation(authResult);

  // Fetch real student metrics when the user has a student membership
  const [onboardingData, walletResult, claimsResult] = authResult.isStudent
    ? await Promise.all([
        getStudentOnboarding(user.id),
        loadOwnWallet(supabase, {}),
        getMyClaims(user.id),
      ])
    : [null, null, null];

  const walletBalance =
    walletResult && walletResult.ok ? walletResult.data.balance : null;
  const claims = claimsResult ? claimsResult.claims : [];
  const approvedClaims = claims.filter((c) => c.status === "approved").length;
  const activeClaims = claims.filter(
    (c) =>
      c.status !== "approved" &&
      c.status !== "declined" &&
      c.status !== "withdrawn",
  ).length;

  const workspaceItems = navigationModel.primaryItems.filter(
    (item) => item.href !== "/welcome",
  );
  const adminItems = navigationModel.adminWorkspaceItems;

  const primaryAction = authResult.isStudent
    ? onboardingData?.activePathway
      ? { href: "/app/issues", label: "Explore Issue Bank" }
      : { href: "/onboarding", label: "Continue Onboarding" }
    : adminItems[0]
      ? { href: adminItems[0].href, label: `Open ${adminItems[0].label}` }
      : { href: "/settings/profile", label: "Profile & Identity" };

  const eyebrowLabel = authResult.isStudent
    ? onboardingData?.membership?.cohort_code || "Vedam Cohort"
    : `Staff · ${navigationModel.roleBadge.label}`;

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      {/* Page Header */}
      <section className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div className="flex flex-col gap-1">
          <span className="text-xs font-semibold tracking-wider text-primary uppercase">
            {eyebrowLabel}
          </span>
          <h1 className="font-heading text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
            Home
          </h1>
          <p className="text-sm text-muted-foreground sm:text-base">
            Good to see you,{" "}
            <strong className="font-semibold text-foreground">
              {displayName}
            </strong>
            . Your workspaces, status, and recent activity in one place.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button asChild>
            <Link href={primaryAction.href}>
              {primaryAction.label}
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </Button>
          <Button asChild variant="outline" className="rounded-full">
            <Link href="/settings/profile">Profile &amp; Settings</Link>
          </Button>
        </div>
      </section>

      {/* 4-Card KPI Row */}
      {authResult.isStudent ? (
        <section
          aria-label="Cohort summary metrics"
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
        >
          <div className="flex flex-col gap-1 rounded-2xl border border-border bg-card p-6 shadow-card">
            <span className="text-xs font-medium text-muted-foreground">
              XP earned
            </span>
            <span className="font-heading text-3xl font-bold text-foreground tabular-nums sm:text-4xl">
              {(walletBalance?.xp ?? 0).toLocaleString()}
            </span>
            <span className="text-xs text-muted-foreground">
              Persistent contribution XP
            </span>
          </div>

          <div className="flex flex-col gap-1 rounded-2xl border border-border bg-card p-6 shadow-card">
            <span className="text-xs font-medium text-muted-foreground">
              VC available
            </span>
            <span className="font-heading text-3xl font-bold text-foreground tabular-nums sm:text-4xl">
              {(walletBalance?.available ?? 0).toLocaleString()}
            </span>
            <span className="text-xs text-muted-foreground tabular-nums">
              {(walletBalance?.held ?? 0).toLocaleString()} on hold
            </span>
          </div>

          <div className="flex flex-col gap-1 rounded-2xl border border-border bg-card p-6 shadow-card">
            <span className="text-xs font-medium text-muted-foreground">
              Contributions
            </span>
            <span className="font-heading text-3xl font-bold text-foreground tabular-nums sm:text-4xl">
              {claims.length}
            </span>
            <span className="text-xs text-muted-foreground tabular-nums">
              {approvedClaims} approved · {activeClaims} active
            </span>
          </div>

          <div className="flex flex-col gap-1 rounded-2xl border border-border bg-card p-6 shadow-card">
            <span className="text-xs font-medium text-muted-foreground">
              Track &amp; status
            </span>
            <span className="truncate font-heading text-2xl font-bold text-foreground capitalize sm:text-3xl">
              {onboardingData?.activePathway?.pathway.replace(/_/g, " ") ??
                "Readiness"}
            </span>
            <span className="text-xs text-muted-foreground capitalize">
              Membership: {onboardingData?.membership?.status ?? "Active"}
            </span>
          </div>
        </section>
      ) : (
        <section
          aria-label="Staff summary metrics"
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
        >
          <div className="flex flex-col gap-1 rounded-2xl border border-border bg-card p-6 shadow-card">
            <span className="text-xs font-medium text-muted-foreground">
              Primary role
            </span>
            <span className="truncate font-heading text-2xl font-bold text-foreground sm:text-3xl">
              {navigationModel.roleBadge.label}
            </span>
            <span className="text-xs text-muted-foreground">
              {authResult.activeRoles.length} active role grant(s)
            </span>
          </div>

          <div className="flex flex-col gap-1 rounded-2xl border border-border bg-card p-6 shadow-card">
            <span className="text-xs font-medium text-muted-foreground">
              Workspaces
            </span>
            <span className="font-heading text-3xl font-bold text-foreground tabular-nums sm:text-4xl">
              {workspaceItems.length}
            </span>
            <span className="text-xs text-muted-foreground">
              Assigned operational views
            </span>
          </div>

          <div className="flex flex-col gap-1 rounded-2xl border border-border bg-card p-6 shadow-card">
            <span className="text-xs font-medium text-muted-foreground">
              Admin desks
            </span>
            <span className="font-heading text-3xl font-bold text-foreground tabular-nums sm:text-4xl">
              {adminItems.length}
            </span>
            <span className="text-xs text-muted-foreground">
              Governance &amp; configuration
            </span>
          </div>

          <div className="flex flex-col gap-1 rounded-2xl border border-border bg-card p-6 shadow-card">
            <span className="text-xs font-medium text-muted-foreground">
              Session status
            </span>
            <span className="font-heading text-2xl font-bold text-[#166534] sm:text-3xl">
              Verified
            </span>
            <span className="truncate text-xs text-muted-foreground">
              {user.email}
            </span>
          </div>
        </section>
      )}

      {/* Primary 2-Column Content Area */}
      <section className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* Left Column (8 cols): Workspaces & Admin Desks */}
        <div className="flex flex-col gap-6 lg:col-span-8">
          <div className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-6 shadow-card">
            <div className="flex items-center justify-between gap-4 border-b border-border pb-4">
              <div>
                <h2 className="font-heading text-lg font-semibold text-foreground">
                  Your workspaces
                </h2>
                <p className="text-xs text-muted-foreground">
                  Direct access to the modules enabled for your role.
                </p>
              </div>
              <span className="rounded-full bg-[#f5ebff] px-3 py-1 text-xs font-semibold text-[#530e99]">
                {workspaceItems.length} available
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {workspaceItems.map((item) => {
                const Icon = getWorkspaceIcon(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="group flex items-center justify-between gap-3 rounded-xl border border-border bg-card p-4 transition-colors duration-120 hover:border-[#d9c7f0] hover:bg-muted"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#f5ebff] text-[#530e99]">
                        <Icon className="size-5" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-foreground group-hover:text-primary">
                          {item.label}
                        </p>
                        {item.description && (
                          <p className="truncate text-xs text-muted-foreground">
                            {item.description}
                          </p>
                        )}
                      </div>
                    </div>
                    <ChevronRight
                      className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary"
                      aria-hidden="true"
                    />
                  </Link>
                );
              })}
            </div>
          </div>

          {adminItems.length > 0 && (
            <div className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-6 shadow-card">
              <div className="flex items-center justify-between gap-4 border-b border-border pb-4">
                <div>
                  <h2 className="font-heading text-lg font-semibold text-foreground">
                    Administration &amp; governance
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Scoped staff desks for cohorts, approvals, policies, and
                    audit.
                  </p>
                </div>
                <span className="rounded-full bg-[#e3f6e8] px-3 py-1 text-xs font-semibold text-[#166534]">
                  Staff access
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {adminItems.map((item) => {
                  const Icon = getWorkspaceIcon(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className="group flex items-center justify-between gap-3 rounded-xl border border-border bg-card p-4 transition-colors duration-120 hover:border-[#d9c7f0] hover:bg-muted"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted text-foreground group-hover:bg-[#f5ebff] group-hover:text-[#530e99]">
                          <Icon className="size-5" aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-foreground group-hover:text-primary">
                            {item.label}
                          </p>
                          {item.description && (
                            <p className="truncate text-xs text-muted-foreground">
                              {item.description}
                            </p>
                          )}
                        </div>
                      </div>
                      <ChevronRight
                        className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary"
                        aria-hidden="true"
                      />
                    </Link>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Right Column (4 cols): Next Up & Account Summary */}
        <div className="flex flex-col gap-6 lg:col-span-4">
          {authResult.isStudent ? (
            <div className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-6 shadow-card">
              <div className="flex items-start justify-between gap-3 border-b border-border pb-4">
                <div>
                  <h2 className="font-heading text-lg font-semibold text-foreground">
                    Next up
                  </h2>
                  <p className="text-xs text-muted-foreground capitalize">
                    {onboardingData?.activePathway
                      ? `Pathway: ${onboardingData.activePathway.pathway.replace(/_/g, " ")}`
                      : "Onboarding & diagnostic readiness"}
                  </p>
                </div>
                <span className="rounded-full bg-[#fef3c7] px-2.5 py-1 text-xs font-semibold text-[#92400e]">
                  {onboardingData?.activePathway ? "Active" : "In progress"}
                </span>
              </div>

              <div className="flex flex-col gap-3 text-sm">
                <div className="flex items-center justify-between rounded-xl bg-muted px-4 py-3">
                  <span className="text-muted-foreground">Diagnostic</span>
                  <span className="font-semibold text-foreground capitalize">
                    {onboardingData?.currentAttempt?.status ?? "Not started"}
                  </span>
                </div>
                <div className="flex items-center justify-between rounded-xl bg-muted px-4 py-3">
                  <span className="text-muted-foreground">Open claims</span>
                  <span className="font-semibold text-foreground tabular-nums">
                    {activeClaims}
                  </span>
                </div>
              </div>

              <Button asChild variant="secondary" className="w-full">
                <Link href="/onboarding">Open onboarding &amp; track</Link>
              </Button>
            </div>
          ) : (
            <div className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-6 shadow-card">
              <div className="flex items-start justify-between gap-3 border-b border-border pb-4">
                <div>
                  <h2 className="font-heading text-lg font-semibold text-foreground">
                    Active role grants
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Database-enforced scope permissions
                  </p>
                </div>
                <span className="rounded-full bg-[#e3f6e8] px-2.5 py-1 text-xs font-semibold text-[#166534]">
                  Active
                </span>
              </div>

              <div className="flex flex-col gap-2">
                {authResult.activeRoles.map((grant) => (
                  <div
                    key={grant.id}
                    className="flex items-center justify-between rounded-xl bg-muted px-3.5 py-2.5 text-xs"
                  >
                    <span className="font-semibold text-foreground capitalize">
                      {grant.role.replace(/_/g, " ")}
                    </span>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {grant.scope_type}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-6 shadow-card">
            <h2 className="font-heading text-base font-semibold text-foreground">
              Account &amp; identity
            </h2>
            <div className="flex flex-col gap-2 text-xs">
              <div className="rounded-xl bg-muted px-3.5 py-2.5">
                <span className="text-muted-foreground">Signed in as</span>
                <p className="mt-0.5 truncate font-semibold text-foreground">
                  {user.email}
                </p>
              </div>
              <div className="rounded-xl bg-muted px-3.5 py-2.5">
                <span className="text-muted-foreground">Role badge</span>
                <p className="mt-0.5 font-semibold text-foreground">
                  {navigationModel.roleBadge.label}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
