"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  User,
  ShieldCheck,
  GraduationCap,
  Scale,
  FileSpreadsheet,
  History,
  Settings,
  ListChecks,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { AdminSubNavCapabilities } from "./AdminSubNav";

interface SettingsSidebarProps {
  capabilities?: AdminSubNavCapabilities;
}

const adminLinks = [
  {
    href: "/settings/cohorts",
    label: "Cohorts & Tracks",
    icon: GraduationCap,
    key: "canCohorts" as const,
  },
  {
    href: "/settings/onboarding",
    label: "Onboarding Steps",
    icon: ListChecks,
    key: "canCohorts" as const,
  },
  {
    href: "/settings/roles",
    label: "Roles & Grants",
    icon: ShieldCheck,
    key: "canRoles" as const,
  },
  {
    href: "/settings/policies",
    label: "Policies & Governance",
    icon: Scale,
    key: "canPolicies" as const,
  },
  {
    href: "/settings/imports",
    label: "Roster Imports",
    icon: FileSpreadsheet,
    key: "canImports" as const,
  },
  {
    href: "/settings/audit",
    label: "Audit Trail",
    icon: History,
    key: "canAudit" as const,
  },
  {
    href: "/settings/system",
    label: "System State",
    icon: Settings,
    key: "canSystem" as const,
  },
];

export function SettingsSidebar({ capabilities }: SettingsSidebarProps) {
  const pathname = usePathname();

  const visibleAdminLinks = adminLinks.filter((item) => {
    if (!capabilities) return true;
    return Boolean(capabilities[item.key]);
  });

  const isProfileActive =
    pathname === "/settings/profile" || pathname === "/settings";

  return (
    <aside
      aria-label="Settings navigation"
      className="w-full shrink-0 lg:sticky lg:top-[100px] lg:w-64"
    >
      <div className="rounded-2xl border border-border bg-card p-3 shadow-card">
        <div className="px-3 pt-1 pb-2">
          <p className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
            Account
          </p>
        </div>

        <nav className="flex gap-1 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:pb-0">
          <Link
            href="/settings/profile"
            aria-current={isProfileActive ? "page" : undefined}
            className={cn(
              "flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm whitespace-nowrap transition-colors duration-120",
              isProfileActive
                ? "bg-[#f5ebff] font-semibold text-[#530e99]"
                : "font-medium text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <User className="size-4 shrink-0" aria-hidden="true" />
            <span>Profile &amp; Identity</span>
          </Link>
        </nav>

        {visibleAdminLinks.length > 0 && (
          <>
            <div className="mt-3 border-t border-border px-3 pt-3 pb-2">
              <p className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                Administration
              </p>
            </div>
            <nav className="flex gap-1 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:pb-0">
              {visibleAdminLinks.map((item) => {
                const Icon = item.icon;
                const isActive = pathname?.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm whitespace-nowrap transition-colors duration-120",
                      isActive
                        ? "bg-[#f5ebff] font-semibold text-[#530e99]"
                        : "font-medium text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                  >
                    <Icon className="size-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </>
        )}
      </div>
    </aside>
  );
}
