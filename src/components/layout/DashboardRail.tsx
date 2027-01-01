"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Home,
  Map,
  Target,
  Calendar,
  CalendarClock,
  Compass,
  Users,
  FolderKanban,
  Rocket,
  Bug,
  GitBranch,
  GitPullRequest,
  GitMerge,
  GitFork,
  Wallet,
  Gift,
  GraduationCap,
  LifeBuoy,
  Bell,
  UserCog,
  ClipboardCheck,
  ClipboardList,
  Briefcase,
  Award,
  BarChart3,
  ShieldCheck,
  Settings,
  CheckCircle2,
  BookOpen,
  MessageSquare,
  AlertTriangle,
  Headset,
  Megaphone,
  Globe,
  Building,
  KeyRound,
  Scale,
  Upload,
  History,
  ServerCog,
  Sliders,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { resolveActiveNavHref } from "./nav-active";
import type { ClientNavigationModel, NavItem } from "./resolve-navigation";

function getIconForHref(href: string): LucideIcon {
  if (href === "/welcome" || href === "/app") return Home;
  if (href.startsWith("/app/roadmap")) return Map;
  if (href.startsWith("/app/missions")) return Target;
  if (href.startsWith("/app/sessions")) return Calendar;
  if (href.startsWith("/onboarding")) return Compass;
  if (href.startsWith("/app/pod")) return Users;
  if (href.startsWith("/app/projects")) return FolderKanban;
  if (href.startsWith("/work/projects")) return Rocket;
  if (href.startsWith("/app/issues")) return Bug;
  if (href.startsWith("/app/contributions")) return GitPullRequest;
  if (href.startsWith("/work/assessments/review")) return ClipboardList;
  if (href.startsWith("/app/assessments")) return ClipboardCheck;
  if (href.startsWith("/work/assessments")) return Award;
  if (href.startsWith("/app/portfolio")) return Briefcase;
  if (href.startsWith("/app/recognition")) return Award;
  if (href.startsWith("/rewards/wallet")) return Wallet;
  if (href.startsWith("/rewards")) return Gift;
  if (href.startsWith("/alumni")) return GraduationCap;
  if (href.startsWith("/support")) return LifeBuoy;
  if (href.startsWith("/notifications")) return Bell;
  if (href.startsWith("/settings/profile")) return UserCog;
  if (href.startsWith("/reporting")) return BarChart3;
  if (href.startsWith("/approvals")) return CheckCircle2;
  if (href.startsWith("/admin/notifications")) return Megaphone;
  if (href.startsWith("/admin/content")) return Globe;
  if (href.startsWith("/settings/cohorts")) return Building;
  if (href.startsWith("/settings/onboarding")) return ClipboardList;
  if (href.startsWith("/settings/roles")) return KeyRound;
  if (href.startsWith("/settings/policies")) return Scale;
  if (href.startsWith("/settings/imports")) return Upload;
  if (href.startsWith("/settings/audit")) return History;
  if (href.startsWith("/settings/system")) return ServerCog;
  if (href.startsWith("/work/placements")) return GitBranch;
  if (href.startsWith("/work/pod-blockers")) return AlertTriangle;
  if (href.startsWith("/work/support")) return Headset;
  if (href.startsWith("/work/reviews")) return MessageSquare;
  if (href.startsWith("/work/contributions")) return GitMerge;
  if (href.startsWith("/work/appeals")) return Scale;
  if (href.startsWith("/work/repositories")) return GitFork;
  if (href.startsWith("/work/curriculum")) return BookOpen;
  if (href.startsWith("/work/sessions")) return CalendarClock;
  if (href.startsWith("/work/")) return ShieldCheck;
  if (href.startsWith("/settings")) return Settings;
  return Sliders;
}

interface DashboardRailProps {
  navigationModel?: ClientNavigationModel;
}

export function DashboardRail({ navigationModel }: DashboardRailProps) {
  const pathname = usePathname();

  const primaryItems: NavItem[] = navigationModel?.primaryItems ?? [
    { href: "/welcome", label: "Overview" },
    { href: "/onboarding", label: "Onboarding" },
    { href: "/rewards", label: "Rewards" },
    { href: "/alumni", label: "Alumni" },
    { href: "/settings/profile", label: "My Settings" },
  ];

  const approvalsItem = navigationModel?.adminWorkspaceItems.find(
    (item) => item.href === "/approvals",
  );

  const hasAdminDesks = (navigationModel?.adminWorkspaceItems.length ?? 0) > 0;
  const adminSettingsHref =
    navigationModel?.adminWorkspaceItems.find(
      (item) =>
        item.href === "/settings/roles" || item.href === "/settings/cohorts",
    )?.href ?? "/settings/profile";

  const baseRailItems = approvalsItem
    ? [
        ...primaryItems.slice(0, -1),
        approvalsItem,
        primaryItems[primaryItems.length - 1],
      ]
    : primaryItems;

  const railItems = hasAdminDesks
    ? [
        ...baseRailItems.filter((item) => item.href !== "/settings/profile"),
        { href: adminSettingsHref, label: "Settings" },
      ]
    : baseRailItems;

  const activeHref = resolveActiveNavHref(pathname, railItems);

  return (
    <aside
      aria-label="Primary navigation rail"
      className="sticky top-[76px] z-30 hidden h-[calc(100vh-76px)] w-[232px] shrink-0 flex-col justify-between border-r border-border bg-card py-4 md:flex"
    >
      <nav
        aria-label="Primary navigation"
        className="flex w-full flex-col gap-1.5 overflow-y-auto px-3"
      >
        {railItems.map((item) => {
          const Icon = getIconForHref(item.href);
          const isActive = item.href === activeHref;

          return (
            <Link
              key={item.href}
              href={item.href}
              title={item.label}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "flex h-11 w-full items-center gap-3 overflow-hidden rounded-full px-3.5 transition-colors duration-120 ease-out",
                isActive
                  ? "bg-[#530e99] text-white shadow-xs"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              <Icon className="size-5 shrink-0" aria-hidden="true" />
              <span className="truncate text-sm font-medium whitespace-nowrap">
                {item.label}
              </span>
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
