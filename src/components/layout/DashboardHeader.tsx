"use client";

import React, { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { Menu, X, ExternalLink, ShieldCheck, Search, Bell } from "lucide-react";
import { cn } from "@/lib/utils";
import { resolveActiveNavHref } from "./nav-active";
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

function getInitials(name?: string, email?: string): string {
  const source = (name || email || "M").trim();
  const parts = source.split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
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
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  // Close the mobile drawer after a route change.
  const [prevPathname, setPrevPathname] = useState(pathname);
  if (pathname !== prevPathname) {
    setPrevPathname(pathname);
    setMobileMenuOpen(false);
  }

  const primaryItems = navigationModel
    ? navigationModel.primaryItems
    : [
        { href: "/welcome", label: "Overview" },
        { href: "/onboarding", label: "Onboarding & Diagnostics" },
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

  const initials = getInitials(user?.displayName, user?.email);

  function handleQuickSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const q = searchQuery.trim().toLowerCase();
    if (!q) return;
    const allItems = [...primaryItems, ...adminWorkspaceItems];
    const match = allItems.find((item) => item.label.toLowerCase().includes(q));
    if (match) {
      setSearchQuery("");
      router.push(match.href);
    }
  }

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border bg-card">
      <div className="flex min-h-[76px] w-full items-center justify-between gap-4 px-4 sm:px-6">
        {/* Left: Mobile toggle + Brand Logo */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            className="inline-flex size-10 items-center justify-center rounded-full border border-border text-muted-foreground transition-colors duration-120 hover:bg-muted hover:text-foreground md:hidden"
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

          <Link
            href="/welcome"
            className="flex items-center gap-2.5 transition-opacity hover:opacity-90"
            aria-label="Vedam Cohort Dashboard - Home"
          >
            <Image
              src="/brand/vedam-logo.png"
              alt="Vedam School of Technology"
              width={150}
              height={40}
              className="h-9 w-auto object-contain sm:h-10"
              priority
            />
          </Link>
        </div>

        {/* Right: Search, Public Site, Notifications, User Pill & Sign Out */}
        <div className="flex items-center gap-3 sm:gap-4">
          <form
            onSubmit={handleQuickSearch}
            className="relative hidden w-[250px] items-center lg:flex"
          >
            <Search
              className="pointer-events-none absolute left-3.5 size-4 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Jump to workspace..."
              aria-label="Jump to workspace"
              list="vedam-nav-jump-list"
              className="h-[40px] w-full rounded-full border border-border bg-card pr-4 pl-10 text-sm text-foreground placeholder:text-muted-foreground focus:border-[#8a18ff] focus:ring-1 focus:ring-[#8a18ff] focus:outline-none"
            />
            <datalist id="vedam-nav-jump-list">
              {[...primaryItems, ...adminWorkspaceItems].map((item) => (
                <option key={item.href} value={item.label} />
              ))}
            </datalist>
          </form>

          <Link
            href="/"
            className="hidden items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors duration-120 hover:bg-muted hover:text-foreground xl:inline-flex"
            title="View Public Programme Site"
          >
            <span>Public Site</span>
            <ExternalLink className="size-3" aria-hidden="true" />
          </Link>

          <Link
            href="/notifications"
            aria-label={
              unreadNotificationCount > 0
                ? `Notifications (${unreadNotificationCount} unread)`
                : "Notifications"
            }
            title="Notifications"
            className={cn(
              "relative inline-flex size-[40px] items-center justify-center rounded-full transition-colors duration-120",
              pathname?.startsWith("/notifications")
                ? "bg-[#f5ebff] text-[#530e99]"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <Bell className="size-5" aria-hidden="true" />
            {unreadNotificationCount > 0 && (
              <span className="absolute top-0.5 right-0.5 flex min-w-[18px] items-center justify-center rounded-full bg-primary px-1 py-0.5 text-[10px] leading-none font-bold text-primary-foreground shadow-xs">
                {unreadNotificationCount > 99 ? "99+" : unreadNotificationCount}
              </span>
            )}
          </Link>

          {user && (
            <Link
              href="/settings/profile"
              className="hidden items-center gap-2.5 rounded-full py-1 pr-2 pl-1 transition-colors hover:bg-muted sm:flex"
            >
              <div className="flex size-9 items-center justify-center rounded-full bg-[#f5ebff] text-xs font-semibold text-[#530e99]">
                {initials}
              </div>
              <div className="hidden flex-col text-left md:flex">
                <span className="max-w-[150px] truncate text-sm leading-tight font-semibold text-foreground">
                  {user.displayName || user.email}
                </span>
                <span
                  className={cn(
                    "text-xs leading-tight",
                    effectiveIsStaff && effectiveIsStudent
                      ? "font-medium text-primary"
                      : effectiveIsStaff
                        ? "font-medium text-[#530e99]"
                        : "text-muted-foreground",
                  )}
                >
                  {effectiveRoleLabel}
                </span>
              </div>
            </Link>
          )}

          <div className="hidden sm:block">
            <SignOutButton
              variant="outline"
              className="h-9 rounded-full border-border px-4 text-xs font-semibold"
            />
          </div>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="border-t border-border bg-card px-4 py-4 md:hidden">
          <nav
            aria-label="Mobile Dashboard Navigation"
            className="flex flex-col gap-1.5"
          >
            {user && (
              <div className="mb-2 flex items-center gap-3 border-b border-border pb-3">
                <div className="flex size-10 items-center justify-center rounded-full bg-[#f5ebff] text-xs font-semibold text-[#530e99]">
                  {initials}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-foreground">
                    {user.displayName || user.email}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {user.email}
                  </p>
                  <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-[#f5ebff] px-2.5 py-0.5 text-[11px] font-semibold text-[#530e99]">
                    {effectiveRoleLabel}
                  </span>
                </div>
              </div>
            )}

            {(() => {
              const activePrimaryHref = resolveActiveNavHref(
                pathname,
                primaryItems,
              );
              return primaryItems.map((item) => {
                const isActive = item.href === activePrimaryHref;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={cn(
                      "rounded-full px-4 py-2.5 text-sm font-medium transition-colors",
                      isActive
                        ? "bg-[#530e99] font-semibold text-white"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                    aria-current={isActive ? "page" : undefined}
                  >
                    {item.label}
                  </Link>
                );
              });
            })()}

            {adminWorkspaceItems.length > 0 && (
              <div className="mt-2 border-t border-border pt-3">
                <div className="flex items-center gap-1.5 px-4 py-1 text-xs font-semibold tracking-wider text-primary uppercase">
                  <ShieldCheck className="size-3.5" aria-hidden="true" />
                  <span>Administration</span>
                </div>
                {(() => {
                  const activeAdminHref = resolveActiveNavHref(
                    pathname,
                    adminWorkspaceItems,
                  );
                  return adminWorkspaceItems.map((item) => {
                    const isActive = item.href === activeAdminHref;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setMobileMenuOpen(false)}
                        className={cn(
                          "flex items-center justify-between rounded-full px-4 py-2 text-sm font-medium transition-colors",
                          isActive
                            ? "bg-[#530e99] font-semibold text-white"
                            : "text-muted-foreground hover:bg-muted hover:text-foreground",
                        )}
                        aria-current={isActive ? "page" : undefined}
                      >
                        <span>{item.label}</span>
                      </Link>
                    );
                  });
                })()}
              </div>
            )}

            <div className="mt-3 flex flex-col gap-2 border-t border-border pt-3">
              <Link
                href="/"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center justify-between rounded-xl px-4 py-2 text-sm text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <span>View Public Site</span>
                <ExternalLink className="size-3.5" aria-hidden="true" />
              </Link>
              <SignOutButton
                variant="outline"
                className="w-full justify-center rounded-full py-2 text-sm font-semibold"
              />
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
