"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  Bell,
  Menu,
  X,
  ExternalLink,
  ShieldCheck,
  User as UserIcon,
  ChevronDown,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { SignOutButton } from "@/features/identity/components/sign-out-button";
import type { ClientNavigationModel } from "./resolve-navigation";

interface DashboardHeaderProps {
  user?: {
    email?: string;
    displayName?: string;
  };
  navigationModel?: ClientNavigationModel;
  isStaff?: boolean;
  isStudent?: boolean;
  roleDescription?: string;
  unreadNotificationCount?: number;
}

export function DashboardHeader({
  user,
  navigationModel,
  isStaff = false,
  isStudent = true,
  roleDescription,
  unreadNotificationCount = 0,
}: DashboardHeaderProps) {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [adminMenuOpen, setAdminMenuOpen] = useState(false);
  const adminMenuRef = useRef<HTMLDivElement>(null);

  // Close admin dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        adminMenuRef.current &&
        !adminMenuRef.current.contains(event.target as Node)
      ) {
        setAdminMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  // Close dropdown on route change without cascading effect renders
  const [prevPathname, setPrevPathname] = useState(pathname);
  if (pathname !== prevPathname) {
    setPrevPathname(pathname);
    setAdminMenuOpen(false);
    setMobileMenuOpen(false);
  }

  // Derive active items and labels from navigation model or graceful fallback
  const primaryItems = navigationModel
    ? navigationModel.primaryItems
    : [
        { href: "/welcome", label: "Overview" },
        { href: "/onboarding", label: "Onboarding" },
        { href: "/rewards", label: "Rewards" },
        { href: "/alumni", label: "Alumni" },
        { href: "/settings/profile", label: "My Settings" },
      ];

  const adminWorkspaceItems = navigationModel?.adminWorkspaceItems ?? [];
  const effectiveRoleLabel =
    navigationModel?.roleBadge.label ??
    roleDescription ??
    (isStaff ? "Staff" : "Student");
  const effectiveIsStaff = navigationModel
    ? navigationModel.roleBadge.isStaff
    : isStaff;
  const effectiveIsStudent = navigationModel
    ? navigationModel.roleBadge.isStudent
    : isStudent;

  const isAnyAdminActive = adminWorkspaceItems.some((item) =>
    pathname?.startsWith(item.href),
  );

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border/80 bg-background/90 backdrop-blur-md supports-backdrop-filter:bg-background/80">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Left: Brand Logo & Navigation */}
        <div className="flex items-center gap-8">
          <Link
            href="/welcome"
            className="flex items-center gap-2.5 transition-opacity hover:opacity-90"
            aria-label="Vedam Cohort Dashboard - Home"
          >
            <Image
              src="/brand/vedam-logo.png"
              alt="Vedam School of Technology"
              width={140}
              height={36}
              className="h-8 w-auto object-contain sm:h-9"
              priority
            />
          </Link>

          <nav
            aria-label="Dashboard Navigation"
            className="hidden items-center gap-1 md:flex"
          >
            {primaryItems.map((item) => {
              const isActive =
                item.href === "/welcome"
                  ? pathname === "/welcome"
                  : pathname?.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "rounded-lg px-3 py-1.5 text-sm font-medium transition-all duration-150",
                    isActive
                      ? "bg-primary/10 font-bold text-primary shadow-2xs"
                      : "text-muted-foreground hover:bg-muted/80 hover:text-foreground",
                  )}
                  aria-current={isActive ? "page" : undefined}
                >
                  {item.label}
                </Link>
              );
            })}

            {/* Additive Administrative Desks Grouped Dropdown */}
            {adminWorkspaceItems.length > 0 && (
              <div className="relative ml-2" ref={adminMenuRef}>
                <button
                  type="button"
                  onClick={() => setAdminMenuOpen(!adminMenuOpen)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg border border-dashed px-2.5 py-1.5 text-xs font-semibold transition-all duration-150",
                    isAnyAdminActive
                      ? "border-primary/50 bg-primary/10 font-bold text-primary shadow-2xs"
                      : "border-border/80 text-muted-foreground hover:border-primary/40 hover:bg-muted/80 hover:text-foreground",
                  )}
                  aria-expanded={adminMenuOpen}
                  aria-haspopup="true"
                  aria-label="Administration Desks"
                >
                  <ShieldCheck
                    className="size-3.5 text-primary"
                    aria-hidden="true"
                  />
                  <span>Administration</span>
                  <ChevronDown
                    className={cn(
                      "size-3 text-muted-foreground transition-transform duration-150",
                      adminMenuOpen && "rotate-180",
                    )}
                    aria-hidden="true"
                  />
                </button>

                {adminMenuOpen && (
                  <div
                    className="absolute left-0 z-50 mt-2 w-64 animate-in rounded-xl border border-border bg-popover p-1.5 shadow-lg fade-in-0 zoom-in-95"
                    role="menu"
                  >
                    <div className="mb-1 border-b border-border/60 px-3 py-1.5">
                      <p className="text-2xs font-bold tracking-wider text-muted-foreground uppercase">
                        Administrative Desks
                      </p>
                      <p className="text-2xs text-muted-foreground">
                        Staff &amp; Governance Workspaces
                      </p>
                    </div>
                    {adminWorkspaceItems.map((item) => {
                      const isActive = pathname?.startsWith(item.href);
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          onClick={() => setAdminMenuOpen(false)}
                          className={cn(
                            "flex flex-col gap-0.5 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors",
                            isActive
                              ? "bg-primary/10 font-bold text-primary"
                              : "text-foreground hover:bg-muted/80",
                          )}
                          role="menuitem"
                        >
                          <span className="font-semibold">{item.label}</span>
                          {item.description && (
                            <span className="text-2xs text-muted-foreground">
                              {item.description}
                            </span>
                          )}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </nav>
        </div>

        {/* Right: User Information & Actions */}
        <div className="flex items-center gap-3">
          {/* Public Portal Link */}
          <Link
            href="/"
            className="hidden items-center gap-1 text-xs font-medium text-muted-foreground transition hover:text-foreground lg:inline-flex"
            title="View Public Programme Site"
          >
            <span>Public Site</span>
            <ExternalLink className="size-3" aria-hidden="true" />
          </Link>

          {/* Notification Bell */}
          <Link
            href="/notifications"
            aria-label={
              unreadNotificationCount > 0
                ? `Notifications (${unreadNotificationCount} unread)`
                : "Notifications"
            }
            title="Notifications"
            className={cn(
              "relative inline-flex size-9 items-center justify-center rounded-lg border transition",
              pathname?.startsWith("/notifications")
                ? "border-primary/40 bg-primary/10 text-primary"
                : "border-border/80 bg-background text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <Bell className="size-4" aria-hidden="true" />
            {unreadNotificationCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 flex min-w-[18px] items-center justify-center rounded-full bg-primary px-1 py-0.5 text-[10px] leading-none font-bold text-primary-foreground shadow-xs">
                {unreadNotificationCount > 99 ? "99+" : unreadNotificationCount}
              </span>
            )}
          </Link>

          {/* User & Role Badge */}
          {user && (
            <div className="hidden items-center gap-2 sm:flex">
              <div className="text-right">
                <p className="max-w-[160px] truncate text-xs font-semibold text-foreground">
                  {user.displayName || user.email}
                </p>
                <div className="flex items-center justify-end gap-1">
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold tracking-wide",
                      effectiveIsStaff && effectiveIsStudent
                        ? "border border-primary/30 bg-primary/10 text-primary"
                        : effectiveIsStaff
                          ? "border border-primary/20 bg-primary/10 text-primary"
                          : "border border-emerald-200 bg-emerald-50 text-emerald-700",
                    )}
                  >
                    {effectiveIsStaff ? (
                      <ShieldCheck className="size-2.5" aria-hidden="true" />
                    ) : (
                      <UserIcon className="size-2.5" aria-hidden="true" />
                    )}
                    {effectiveRoleLabel}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Sign Out Button */}
          <div className="hidden sm:block">
            <SignOutButton
              variant="outline"
              className="px-3 py-1.5 text-xs font-semibold"
            />
          </div>

          {/* Mobile Menu Toggle Button */}
          <button
            type="button"
            className="inline-flex size-9 items-center justify-center rounded-md border border-border p-1 text-muted-foreground transition hover:bg-muted hover:text-foreground md:hidden"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-expanded={mobileMenuOpen}
            aria-label="Toggle navigation menu"
          >
            {mobileMenuOpen ? (
              <X className="size-5" aria-hidden="true" />
            ) : (
              <Menu className="size-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile Nav Dropdown */}
      {mobileMenuOpen && (
        <div className="border-b border-border bg-background px-4 py-4 md:hidden">
          <nav
            aria-label="Mobile Dashboard Navigation"
            className="flex flex-col gap-1.5"
          >
            {user && (
              <div className="mb-2 border-b border-border/60 pb-2">
                <p className="text-sm font-bold text-foreground">
                  {user.displayName || user.email}
                </p>
                <p className="text-xs text-muted-foreground">{user.email}</p>
                <div className="mt-1">
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold",
                      effectiveIsStaff && effectiveIsStudent
                        ? "border border-primary/30 bg-primary/10 text-primary"
                        : effectiveIsStaff
                          ? "border border-primary/20 bg-primary/10 text-primary"
                          : "border border-emerald-200 bg-emerald-50 text-emerald-700",
                    )}
                  >
                    {effectiveRoleLabel}
                  </span>
                </div>
              </div>
            )}

            {primaryItems.map((item) => {
              const isActive =
                item.href === "/welcome"
                  ? pathname === "/welcome"
                  : pathname?.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={cn(
                    "rounded-md px-3 py-2 text-base font-medium transition-colors",
                    isActive
                      ? "bg-primary/10 font-semibold text-primary"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                  aria-current={isActive ? "page" : undefined}
                >
                  {item.label}
                </Link>
              );
            })}

            {/* Mobile Multi-Role Administration Section */}
            {adminWorkspaceItems.length > 0 && (
              <div className="mt-2 border-t border-border/80 pt-2">
                <div className="text-2xs flex items-center gap-1.5 px-3 py-1 font-bold tracking-wider text-primary uppercase">
                  <ShieldCheck
                    className="size-3.5 text-primary"
                    aria-hidden="true"
                  />
                  <span>Administration</span>
                </div>
                {adminWorkspaceItems.map((item) => {
                  const isActive = pathname?.startsWith(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className={cn(
                        "flex items-center justify-between rounded-md px-3 py-2 text-sm font-medium transition-colors",
                        isActive
                          ? "bg-primary/10 font-bold text-primary"
                          : "text-muted-foreground hover:bg-muted hover:text-foreground",
                      )}
                      aria-current={isActive ? "page" : undefined}
                    >
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            )}

            <div className="mt-2 flex flex-col gap-2 border-t border-border pt-2">
              <Link
                href="/"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center justify-between rounded-md px-3 py-2 text-sm text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <span>View Public Site</span>
                <ExternalLink className="size-3.5" aria-hidden="true" />
              </Link>
              <SignOutButton
                variant="outline"
                className="w-full justify-center py-2 text-sm font-semibold"
              />
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
