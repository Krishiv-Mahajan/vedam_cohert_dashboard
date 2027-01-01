"use client";

import React, { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  Menu,
  X,
  ExternalLink,
  ShieldCheck,
  ChevronDown,
  LayoutDashboard,
  Target,
  Calendar,
  CalendarClock,
  Compass,
  Gift,
  GraduationCap,
  UserCog,
  BookOpen,
  ClipboardCheck,
  ClipboardList,
  Users,
  Sliders,
  Building,
  Map,
  FolderGit2,
  Rocket,
  Bug,
  GitPullRequest,
  GitMerge,
  GitFork,
  GitBranch,
  LifeBuoy,
  Bell,
  Megaphone,
  AlertTriangle,
  Headset,
  BarChart3,
  KeyRound,
  MessageSquare,
  Globe,
  Scale,
  Upload,
  History,
  ServerCog,
  Award,
  CheckCircle2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { SignOutButton } from "@/features/identity/components/sign-out-button";
import type { NavigationModel, NavItem } from "./resolve-navigation";

interface DashboardSidebarProps {
  user?: {
    email?: string;
    displayName?: string;
  };
  navigationModel?: NavigationModel;
  isStaff?: boolean;
  isStudent?: boolean;
  roleDescription?: string;
  children: React.ReactNode;
}

// Icon mapper matching each sidebar heading
function getNavIcon(href: string) {
  if (href === "/welcome" || href === "/app")
    return <LayoutDashboard className="size-5 shrink-0" />;
  if (href.startsWith("/app/roadmap"))
    return <Map className="size-5 shrink-0" />;
  if (href.startsWith("/app/missions"))
    return <Target className="size-5 shrink-0" />;
  if (href.startsWith("/app/sessions"))
    return <Calendar className="size-5 shrink-0" />;
  if (href.startsWith("/onboarding"))
    return <Compass className="size-5 shrink-0" />;
  if (href.startsWith("/app/pod")) return <Users className="size-5 shrink-0" />;
  if (href.startsWith("/app/projects"))
    return <FolderGit2 className="size-5 shrink-0" />;
  if (href.startsWith("/app/assessments"))
    return <ClipboardCheck className="size-5 shrink-0" />;
  if (href.startsWith("/app/recognition"))
    return <Award className="size-5 shrink-0" />;
  if (href.startsWith("/app/issues"))
    return <Bug className="size-5 shrink-0" />;
  if (href.startsWith("/app/contributions"))
    return <GitPullRequest className="size-5 shrink-0" />;
  if (href.startsWith("/rewards")) return <Gift className="size-5 shrink-0" />;
  if (href.startsWith("/alumni"))
    return <GraduationCap className="size-5 shrink-0" />;
  if (href.startsWith("/support"))
    return <LifeBuoy className="size-5 shrink-0" />;
  if (href.startsWith("/notifications"))
    return <Bell className="size-5 shrink-0" />;
  if (href.startsWith("/settings/profile"))
    return <UserCog className="size-5 shrink-0" />;
  if (href.startsWith("/work/projects"))
    return <Rocket className="size-5 shrink-0" />;
  if (href.startsWith("/work/assessments/review"))
    return <ClipboardList className="size-5 shrink-0" />;
  if (href.startsWith("/work/assessments"))
    return <Award className="size-5 shrink-0" />;
  if (href.startsWith("/admin/notifications"))
    return <Megaphone className="size-5 shrink-0" />;
  if (href.startsWith("/approvals"))
    return <CheckCircle2 className="size-5 shrink-0" />;
  if (href.startsWith("/settings/cohorts"))
    return <Building className="size-5 shrink-0" />;
  if (href.startsWith("/settings/onboarding"))
    return <ClipboardList className="size-5 shrink-0" />;
  if (href.startsWith("/work/placements"))
    return <GitBranch className="size-5 shrink-0" />;
  if (href.startsWith("/work/pod-blockers"))
    return <AlertTriangle className="size-5 shrink-0" />;
  if (href.startsWith("/work/support"))
    return <Headset className="size-5 shrink-0" />;
  if (href.startsWith("/reporting"))
    return <BarChart3 className="size-5 shrink-0" />;
  if (href.startsWith("/settings/roles"))
    return <KeyRound className="size-5 shrink-0" />;
  if (href.startsWith("/work/reviews"))
    return <MessageSquare className="size-5 shrink-0" />;
  if (href.startsWith("/work/contributions"))
    return <GitMerge className="size-5 shrink-0" />;
  if (href.startsWith("/work/appeals"))
    return <Scale className="size-5 shrink-0" />;
  if (href.startsWith("/work/repositories"))
    return <GitFork className="size-5 shrink-0" />;
  if (href.startsWith("/work/curriculum"))
    return <BookOpen className="size-5 shrink-0" />;
  if (href.startsWith("/work/sessions"))
    return <CalendarClock className="size-5 shrink-0" />;
  if (href.startsWith("/admin/content"))
    return <Globe className="size-5 shrink-0" />;
  if (href.startsWith("/settings/policies"))
    return <Scale className="size-5 shrink-0" />;
  if (href.startsWith("/settings/imports"))
    return <Upload className="size-5 shrink-0" />;
  if (href.startsWith("/settings/audit"))
    return <History className="size-5 shrink-0" />;
  if (href.startsWith("/settings/system"))
    return <ServerCog className="size-5 shrink-0" />;
  return <Sliders className="size-5 shrink-0" />;
}

export function DashboardSidebarLayout({
  user,
  navigationModel,
  isStaff = false,
  roleDescription,
  children,
}: DashboardSidebarProps) {
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(true); // Toggleable on desktop, defaults open
  const [adminExpanded, setAdminExpanded] = useState(true);

  // Derive active items and labels from navigation model
  const primaryItems: NavItem[] = navigationModel
    ? navigationModel.primaryItems
    : [
        { href: "/welcome", label: "Dashboard" },
        { href: "/app/missions", label: "Missions" },
        { href: "/app/sessions", label: "Sessions" },
        { href: "/onboarding", label: "Onboarding" },
        { href: "/rewards", label: "Rewards" },
        { href: "/settings/profile", label: "Profile" },
      ];

  const adminWorkspaceItems: NavItem[] =
    navigationModel?.adminWorkspaceItems ?? [];
  const effectiveRoleLabel =
    navigationModel?.roleBadge.label ??
    roleDescription ??
    (isStaff ? "Staff" : "Student");

  return (
    <div className="flex min-h-screen flex-col bg-[#f8f9fc] text-slate-800 antialiased">
      {/* 1. TOP HEADER BAR: Full-width top navigation bar containing ONLY logo, menu toggle, and user profile badge on the right */}
      <header className="sticky top-0 z-40 flex h-16 w-full items-center justify-between border-b border-slate-200/80 bg-white px-4 shadow-2xs sm:px-6">
        {/* Left: Hamburger / Toggle button + Vedam Logo */}
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="rounded-xl p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
            aria-label="Toggle navigation rail"
          >
            {sidebarOpen ? (
              <X className="size-5" />
            ) : (
              <Menu className="size-5" />
            )}
          </button>

          <Link
            href="/welcome"
            className="flex items-center gap-2.5 transition-opacity hover:opacity-90"
            aria-label="Vedam Cohort - Home"
          >
            <Image
              src="/brand/vedam-logo.png"
              alt="Vedam School of Technology"
              width={140}
              height={36}
              className="h-8 w-auto object-contain"
              priority
            />
          </Link>
        </div>

        {/* Right: User Avatar + Name + Student ID Badge (matching reference screenshot) */}
        {user && (
          <div className="flex items-center gap-3">
            <Link
              href="/"
              target="_blank"
              rel="noopener noreferrer"
              className="mr-2 hidden items-center gap-1.5 text-xs font-semibold text-slate-500 transition-colors hover:text-indigo-600 md:inline-flex"
            >
              <span>Public Portal</span>
              <ExternalLink className="size-3" />
            </Link>

            <div className="flex items-center gap-3">
              {/* User Avatar Circle */}
              <div className="flex size-9 items-center justify-center rounded-full bg-gradient-to-tr from-amber-400 to-orange-500 text-xs font-bold text-white uppercase shadow-xs">
                {(user.displayName || user.email || "U")[0]}
              </div>

              {/* Name & Role Details */}
              <div className="hidden text-left leading-tight sm:block">
                <div className="text-xs font-bold text-slate-900">
                  {user.displayName || user.email}
                </div>
                <div className="text-[11px] font-medium text-slate-400">
                  {effectiveRoleLabel}
                </div>
              </div>
            </div>
          </div>
        )}
      </header>

      {/* 2. BODY: Floating Left Sidebar Navigation + Main Content Area */}
      <div className="relative flex flex-1">
        {/* Floating Rounded Left Sidebar Rail */}
        <aside
          className={cn(
            "fixed top-16 z-30 flex h-[calc(100vh-4rem)] flex-col justify-between overflow-y-auto border-r border-slate-200/80 bg-white transition-all duration-200 ease-in-out lg:sticky",
            sidebarOpen
              ? "w-60 translate-x-0 shadow-lg lg:shadow-none"
              : "-translate-x-full lg:w-0 lg:translate-x-0 lg:overflow-hidden lg:border-r-0",
          )}
        >
          {/* Top: Feature Options Navigation */}
          <div className="space-y-4 p-3.5">
            <nav className="space-y-1.5" aria-label="Feature Options">
              {primaryItems.map((item) => {
                const isActive =
                  item.href === "/welcome"
                    ? pathname === "/welcome"
                    : item.href === "/app"
                      ? pathname === "/app"
                      : pathname?.startsWith(item.href);

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "flex items-center gap-3.5 rounded-xl px-3.5 py-2.5 text-xs font-semibold transition-all duration-150",
                      isActive
                        ? "bg-[#5b13b9] font-bold text-white shadow-xs"
                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
                    )}
                  >
                    <span>{getNavIcon(item.href)}</span>
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
            </nav>

            {/* Administration / Desk Options */}
            {adminWorkspaceItems.length > 0 && (
              <div className="border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setAdminExpanded(!adminExpanded)}
                  className="flex w-full items-center justify-between px-3 py-1.5 text-[11px] font-bold tracking-wider text-slate-400 uppercase transition-colors hover:text-slate-600"
                >
                  <span className="flex items-center gap-1.5">
                    <ShieldCheck className="size-3.5 text-indigo-600" />
                    <span>Management</span>
                  </span>
                  <ChevronDown
                    className={cn(
                      "size-3.5 transition-transform duration-150",
                      !adminExpanded && "-rotate-90",
                    )}
                  />
                </button>

                {adminExpanded && (
                  <div className="mt-1 space-y-1">
                    {adminWorkspaceItems.map((item) => {
                      const isActive = pathname?.startsWith(item.href);
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          className={cn(
                            "flex items-center gap-3 rounded-xl px-3 py-2 text-xs font-semibold transition-colors",
                            isActive
                              ? "bg-[#5b13b9] font-bold text-white shadow-xs"
                              : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
                          )}
                        >
                          <span>{getNavIcon(item.href)}</span>
                          <span className="truncate">{item.label}</span>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Bottom: Logout CTA */}
          <div className="border-t border-slate-100 p-3">
            <div className="flex items-center gap-2">
              <SignOutButton
                variant="ghost"
                className="flex w-full items-center justify-start gap-3 rounded-xl px-3 py-2 text-xs font-semibold text-slate-600 transition-colors hover:bg-rose-50 hover:text-rose-600"
              />
            </div>
          </div>
        </aside>

        {/* Backdrop for mobile drawer */}
        {sidebarOpen && (
          <div
            className="backdrop-blur-2xs fixed inset-0 top-16 z-20 bg-slate-900/30 lg:hidden"
            onClick={() => setSidebarOpen(false)}
            aria-hidden="true"
          />
        )}

        {/* Main Content Area */}
        <main className="min-w-0 flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
