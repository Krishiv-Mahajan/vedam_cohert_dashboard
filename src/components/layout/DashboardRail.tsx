"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Home,
  Compass,
  FolderKanban,
  GitBranch,
  GitPullRequest,
  Wallet,
  Gift,
  GraduationCap,
  ClipboardCheck,
  Briefcase,
  Award,
  BarChart3,
  ShieldCheck,
  Settings,
  CheckCircle2,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { ClientNavigationModel, NavItem } from "./resolve-navigation";

function getIconForHref(href: string): LucideIcon {
  if (href === "/welcome" || href === "/app") return Home;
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
  if (href.startsWith("/settings")) return Settings;
  return Home;
}

function isNavItemActive(pathname: string | null, href: string): boolean {
  if (!pathname) return false;
  if (href === "/welcome") return pathname === "/welcome";
  if (href === "/app") return pathname === "/app";
  if (href === "/settings/profile") return pathname.startsWith("/settings");
  return pathname.startsWith(href);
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

  const railItems = approvalsItem
    ? [
        ...primaryItems.slice(0, -1),
        approvalsItem,
        primaryItems[primaryItems.length - 1],
      ]
    : primaryItems;

  return (
    <aside
      aria-label="Primary navigation rail"
      className="group/rail sticky top-[76px] z-30 hidden h-[calc(100vh-76px)] w-[80px] shrink-0 flex-col justify-between border-r border-border bg-card py-4 transition-[width] duration-150 ease-out focus-within:w-[232px] hover:w-[232px] md:flex"
    >
      <nav
        aria-label="Primary navigation"
        className="flex w-full flex-col gap-2 overflow-y-auto px-4"
      >
        {railItems.map((item) => {
          const Icon = getIconForHref(item.href);
          const isActive = isNavItemActive(pathname, item.href);

          return (
            <Link
              key={item.href}
              href={item.href}
              title={item.label}
              aria-label={item.label}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "flex h-12 w-full items-center gap-3 overflow-hidden rounded-full px-[13px] transition-colors duration-120 ease-out",
                isActive
                  ? "bg-[#530e99] text-white shadow-xs"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              <Icon className="size-[22px] shrink-0" aria-hidden="true" />
              <span className="truncate text-sm font-medium whitespace-nowrap opacity-0 transition-opacity duration-150 group-focus-within/rail:opacity-100 group-hover/rail:opacity-100">
                {item.label}
              </span>
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
