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
import { getDashboardIdentity } from "@/features/identity/queries/get-dashboard-identity";
import { getStudentOnboarding } from "@/features/identity/queries/get-student-onboarding";
import { canAccessImportsAdmin } from "@/features/administration/utils/admin-authorization";
import { resolveNavigation } from "@/components/layout";
import { loadOwnWallet } from "@/features/rewards/queries/load-own-wallet";
import { getMyClaims } from "@/features/contributions/queries/get-my-claims";
import { summarizeClaimCounts } from "@/features/contributions/types/claims";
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
  const identity = await getDashboardIdentity();
  if (!identity) redirect("/login");
  const { user, authResult, supabase } = identity;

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
  const {
    total: totalClaims,
    approved: approvedClaims,
    active: activeClaims,
  } = summarizeClaimCounts(claims);

  const workspaceItems = navigationModel.primaryItems.filter(
    (item) => item.href !== "/welcome",
  );
  const adminItems = navigationModel.adminWorkspaceItems;

  // Destinations shown in the primary rail so Home does not repeat them
  const railHrefs = new Set(navigationModel.primaryItems.map((i) => i.href));
  const nonRailStudentItems = workspaceItems.filter(
    (item) => !railHrefs.has(item.href),
  );

  // Plain-language titles and descriptions for staff destinations (Finding 10)
  const STAFF_PLAIN_COPY: Record<
    string,
    { group: "run" | "review" | "settings"; label: string; description: string }
  > = {
    "/work/sessions": {
      group: "run",
      label: "Manage workshops & speakers",
      description: "Schedule live sessions, speakers, and backup practicals",
    },
    "/work/curriculum": {
      group: "run",
      label: "Edit 180-day curriculum",
      description: "Update daily missions, track syllabus, and study workload",
    },
    "/work/placements": {
      group: "run",
      label: "Assign tracks & pods",
      description: "Place students into tracks, form pods, and assign mentors",
    },
    "/work/pod-blockers": {
      group: "run",
      label: "Resolve student blockers",
      description: "Triage, unblock, and escalate issues raised in pods",
    },
    "/work/support": {
      group: "run",
      label: "Handle support & extensions",
      description: "Review private support cases and grant deadline extensions",
    },
    "/admin/notifications": {
      group: "run",
      label: "Send announcements",
      description: "Post in-app updates to a cohort, track, pod, or staff team",
    },
    "/admin/content": {
      group: "run",
      label: "Publish public pages & news",
      description:
        "Draft, preview, and publish public announcements and guides",
    },
    "/reporting": {
      group: "run",
      label: "Check cohort progress",
      description: "Track mission completion, review queues, and mentor load",
    },
    "/work/contributions": {
      group: "review",
      label: "Approve XP for merged PRs",
      description: "Verify student PR claims, assign scorers, and issue awards",
    },
    "/work/reviews": {
      group: "review",
      label: "Review mission submissions",
      description:
        "Check and accept daily mission work from your assigned pods",
    },
    "/work/projects": {
      group: "review",
      label: "Verify student projects",
      description:
        "Review and sign off on submitted capstone and track projects",
    },
    "/work/assessments/review": {
      group: "review",
      label: "Score assigned assessments",
      description: "Grade practical and milestone assessments assigned to you",
    },
    "/work/assessments": {
      group: "review",
      label: "Manage assessment rubrics",
      description: "Set scoring criteria and rubrics for cohort assessments",
    },
    "/work/repositories": {
      group: "review",
      label: "Approve open-source repos",
      description:
        "Mark repositories as eligible for XP and curate the Issue Bank",
    },
    "/approvals": {
      group: "settings",
      label: "Approve budgets & exceptions",
      description: "Sign off on pending budgets, purchases, and policy changes",
    },
    "/settings/cohorts": {
      group: "settings",
      label: "Set up cohorts & calendars",
      description: "Configure cohort dates, calendar pauses, and track limits",
    },
    "/settings/roles": {
      group: "settings",
      label: "Manage staff access & desks",
      description:
        "Assign staff roles, policies, data imports, and view audit logs",
    },
  };

  const staffAllItems = [
    ...workspaceItems.filter((i) => i.href.startsWith("/work/")),
    ...adminItems,
  ].filter(
    (item, idx, arr) => arr.findIndex((x) => x.href === item.href) === idx,
  );

  const staffGroups = [
    {
      key: "run" as const,
      title: "Run the cohort",
      subtitle: "Day-to-day teaching, pods, announcements, and cohort health.",
      items: staffAllItems
        .map((item) => ({
          ...item,
          meta: STAFF_PLAIN_COPY[item.href],
        }))
        .filter((item) => item.meta?.group === "run"),
    },
    {
      key: "review" as const,
      title: "Review student work",
      subtitle: "Verify pull requests, missions, projects, and assessments.",
      items: staffAllItems
        .map((item) => ({
          ...item,
          meta: STAFF_PLAIN_COPY[item.href],
        }))
        .filter((item) => item.meta?.group === "review"),
    },
    {
      key: "settings" as const,
      title: "Settings",
      subtitle: "Approvals, cohort setup, roles, policies, and imports.",
      items: [
        ...staffAllItems
          .map((item) => ({
            ...item,
            meta: STAFF_PLAIN_COPY[item.href],
          }))
          .filter((item) => item.meta?.group === "settings"),
        ...(canAccessImportsAdmin(authResult)
          ? [
              {
                href: "/settings/imports",
                label: "Import rosters & curriculum",
                meta: {
                  group: "settings" as const,
                  label: "Import rosters & curriculum",
                  description:
                    "Upload CSV or JSON files for student rosters, days, and missions",
                },
              },
            ]
          : []),
      ].filter(
        (item, idx, arr) => arr.findIndex((x) => x.href === item.href) === idx,
      ),
    },
  ].filter((g) => g.items.length > 0);

  const eyebrowLabel = authResult.isStudent
    ? onboardingData?.membership?.cohort_code || "Vedam Cohort"
    : `Staff · ${navigationModel.roleBadge.label}`;

  const hasPathway = Boolean(onboardingData?.activePathway);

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
            .{" "}
            {authResult.isStudent
              ? "Your next step and cohort progress at a glance."
              : "Everything you need to run the cohort and review student work."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button asChild variant="outline" className="rounded-full">
            <Link href="/settings/profile">Profile &amp; Settings</Link>
          </Button>
        </div>
      </section>

      {/* Primary Next-Step Card for Students (Finding 3) */}
      {authResult.isStudent && (
        <section
          aria-label="Recommended next step"
          className="flex flex-col justify-between gap-4 rounded-2xl border border-[#d9c7f0] bg-[#f5ebff]/60 p-6 shadow-card sm:flex-row sm:items-center"
        >
          <div className="space-y-1">
            <span className="inline-flex items-center rounded-full bg-[#530e99] px-2.5 py-0.5 text-[11px] font-semibold text-white">
              Next
            </span>
            <h2 className="font-heading text-xl font-bold text-foreground">
              {hasPathway
                ? "Pick an open-source issue or continue today's mission"
                : "Finish your setup checklist and diagnostic"}
            </h2>
            <p className="text-sm text-muted-foreground">
              {hasPathway
                ? `Active pathway: ${onboardingData?.activePathway?.pathway.replace(/_/g, " ")}. Use the navigation rail on the left to jump to any workspace.`
                : "Complete your 8-step developer setup checklist (about 40 minutes) and submit your baseline diagnostic."}
            </p>
          </div>
          <Button asChild className="shrink-0">
            <Link href={hasPathway ? "/app/issues" : "/onboarding"}>
              {hasPathway ? "Browse Issue Bank" : "Open setup checklist"}
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </Button>
        </section>
      )}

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
              Eligible PR claims
            </span>
            <span className="font-heading text-3xl font-bold text-foreground tabular-nums sm:text-4xl">
              {totalClaims}
            </span>
            <span className="text-xs text-muted-foreground tabular-nums">
              {approvedClaims} approved · {activeClaims} open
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
        {/* Left Column (8 cols) */}
        <div className="flex flex-col gap-6 lg:col-span-8">
          {authResult.isStudent ? (
            <>
              {nonRailStudentItems.length > 0 && (
                <div className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-6 shadow-card">
                  <div className="flex items-center justify-between gap-4 border-b border-border pb-4">
                    <div>
                      <h2 className="font-heading text-lg font-semibold text-foreground">
                        More tools
                      </h2>
                      <p className="text-xs text-muted-foreground">
                        Destinations not listed in the main navigation rail.
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {nonRailStudentItems.map((item) => {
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
              )}

              {staffGroups.map((group) => (
                <div
                  key={group.key}
                  className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-6 shadow-card"
                >
                  <div className="flex items-center justify-between gap-4 border-b border-border pb-4">
                    <div>
                      <h2 className="font-heading text-lg font-semibold text-foreground">
                        {group.title}
                      </h2>
                      <p className="text-xs text-muted-foreground">
                        {group.subtitle}
                      </p>
                    </div>
                    <span className="rounded-full bg-[#e3f6e8] px-3 py-1 text-xs font-semibold text-[#166534]">
                      Staff
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {group.items.map((item) => {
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
                                {item.meta?.label ?? item.label}
                              </p>
                              <p className="line-clamp-2 text-xs text-muted-foreground">
                                {item.meta?.description ?? item.description}
                              </p>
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
              ))}
            </>
          ) : (
            staffGroups.map((group) => (
              <div
                key={group.key}
                className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-6 shadow-card"
              >
                <div className="flex items-center justify-between gap-4 border-b border-border pb-4">
                  <div>
                    <h2 className="font-heading text-lg font-semibold text-foreground">
                      {group.title}
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      {group.subtitle}
                    </p>
                  </div>
                  <span className="rounded-full bg-[#e3f6e8] px-3 py-1 text-xs font-semibold text-[#166534]">
                    {group.items.length}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {group.items.map((item) => {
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
                              {item.meta?.label ?? item.label}
                            </p>
                            <p className="line-clamp-2 text-xs text-muted-foreground">
                              {item.meta?.description ?? item.description}
                            </p>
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
            ))
          )}
        </div>

        {/* Right Column (4 cols): Status & Account Summary */}
        <div className="flex flex-col gap-6 lg:sticky lg:top-[100px] lg:col-span-4">
          {authResult.isStudent ? (
            <div className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-6 shadow-card">
              <div className="flex items-start justify-between gap-3 border-b border-border pb-4">
                <div>
                  <h2 className="font-heading text-lg font-semibold text-foreground">
                    Status summary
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
                  <span className="text-muted-foreground">
                    Open eligible PR claims
                  </span>
                  <span className="font-semibold text-foreground tabular-nums">
                    {activeClaims}
                  </span>
                </div>
                <Link
                  href="/app/issues?status=my_claims"
                  className="flex items-center justify-between rounded-xl bg-muted px-4 py-3 transition-colors hover:bg-muted/80"
                >
                  <span className="text-muted-foreground">
                    Issue Bank claims
                  </span>
                  <span className="inline-flex items-center gap-1 font-semibold text-primary">
                    View my claims
                    <ChevronRight className="size-3.5" aria-hidden="true" />
                  </span>
                </Link>
              </div>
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
