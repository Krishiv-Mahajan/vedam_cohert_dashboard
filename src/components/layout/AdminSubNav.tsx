"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ShieldCheck,
  GraduationCap,
  Scale,
  FileSpreadsheet,
  History,
  Settings,
  Newspaper,
  ListChecks,
} from "lucide-react";
import { cn } from "@/lib/utils";

const adminDesks = [
  { href: "/settings/roles", label: "Roles & Access", icon: ShieldCheck },
  { href: "/settings/cohorts", label: "Cohorts & Tracks", icon: GraduationCap },
  {
    href: "/settings/onboarding",
    label: "Onboarding Steps",
    icon: ListChecks,
  },
  { href: "/settings/policies", label: "Policies & Governance", icon: Scale },
  { href: "/settings/imports", label: "Data Imports", icon: FileSpreadsheet },
  { href: "/settings/audit", label: "Audit Trail", icon: History },
  { href: "/settings/system", label: "System", icon: Settings },
  { href: "/admin/content", label: "Content", icon: Newspaper },
];

export interface AdminSubNavCapabilities {
  canRoles?: boolean;
  canCohorts?: boolean;
  canPolicies?: boolean;
  canImports?: boolean;
  canAudit?: boolean;
  canSystem?: boolean;
  canContent?: boolean;
}

interface AdminSubNavProps {
  className?: string;
  capabilities?: AdminSubNavCapabilities;
}

export function AdminSubNav({ className, capabilities }: AdminSubNavProps) {
  const pathname = usePathname();

  const visibleDesks = adminDesks.filter((desk) => {
    if (!capabilities) return true;
    if (desk.href === "/settings/roles") return Boolean(capabilities.canRoles);
    if (desk.href === "/settings/cohorts")
      return Boolean(capabilities.canCohorts);
    if (desk.href === "/settings/onboarding")
      return Boolean(capabilities.canCohorts);
    if (desk.href === "/settings/policies")
      return Boolean(capabilities.canPolicies);
    if (desk.href === "/settings/imports")
      return Boolean(capabilities.canImports);
    if (desk.href === "/settings/audit") return Boolean(capabilities.canAudit);
    if (desk.href === "/settings/system")
      return Boolean(capabilities.canSystem);
    if (desk.href === "/admin/content") return Boolean(capabilities.canContent);
    return false;
  });

  if (visibleDesks.length <= 1) {
    return null;
  }

  return (
    <nav
      aria-label="Administrative Desks"
      className={cn(
        "flex scrollbar-none items-center gap-2 overflow-x-auto border-b border-border pt-1 pb-3",
        className,
      )}
    >
      {visibleDesks.map((desk) => {
        const Icon = desk.icon;
        const isActive =
          desk.href === "/settings/profile"
            ? pathname === "/settings/profile" || pathname === "/settings"
            : pathname?.startsWith(desk.href);

        return (
          <Link
            key={desk.href}
            href={desk.href}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors duration-120",
              isActive
                ? "border-[#d9c7f0] bg-[#f5ebff] font-semibold text-[#530e99]"
                : "border-transparent text-muted-foreground hover:border-border hover:bg-muted hover:text-foreground",
            )}
            aria-current={isActive ? "page" : undefined}
          >
            <Icon className="size-3.5" aria-hidden="true" />
            <span>{desk.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
