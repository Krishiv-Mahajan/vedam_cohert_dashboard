"use client";

import React, { useEffect, useRef, useState } from "react";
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
  const [searchOpen, setSearchOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const searchContainerRef = useRef<HTMLFormElement>(null);

  // Close the mobile drawer after a route change.
  const [prevPathname, setPrevPathname] = useState(pathname);
  if (pathname !== prevPathname) {
    setPrevPathname(pathname);
    setMobileMenuOpen(false);
    setSearchOpen(false);
  }

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(event.target as Node)
      ) {
        setSearchOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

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

  const searchableItems = [
    ...primaryItems,
    ...adminWorkspaceItems,
    ...(adminWorkspaceItems.length > 0
      ? [
          { href: "/settings/imports", label: "Roster & Programme Imports" },
          { href: "/settings/policies", label: "Policies & Governance" },
          { href: "/settings/audit", label: "Audit Trail" },
          { href: "/settings/system", label: "System State" },
        ]
      : []),
  ].filter(
    (item, idx, arr) => arr.findIndex((i) => i.href === item.href) === idx,
  );

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredSearchItems = normalizedQuery
    ? searchableItems.filter(
        (item) =>
          item.label.toLowerCase().includes(normalizedQuery) ||
          item.href.toLowerCase().includes(normalizedQuery),
      )
    : searchableItems.slice(0, 8);

  function navigateToItem(href: string) {
    setSearchQuery("");
    setSearchOpen(false);
    router.push(href);
  }

  function handleQuickSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const target =
      filteredSearchItems[highlightedIndex] ?? filteredSearchItems[0];
    if (target) {
      navigateToItem(target.href);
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
            ref={searchContainerRef}
            onSubmit={handleQuickSearch}
            className="relative hidden w-[260px] items-center lg:flex"
          >
            <Search
              className="pointer-events-none absolute left-3.5 size-4 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              type="search"
              role="combobox"
              aria-expanded={searchOpen}
              aria-controls="vedam-nav-jump-listbox"
              aria-autocomplete="list"
              value={searchQuery}
              onFocus={() => {
                setSearchOpen(true);
                setHighlightedIndex(0);
              }}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchOpen(true);
                setHighlightedIndex(0);
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setSearchOpen(true);
                  setHighlightedIndex((prev) =>
                    filteredSearchItems.length === 0
                      ? 0
                      : (prev + 1) % filteredSearchItems.length,
                  );
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setSearchOpen(true);
                  setHighlightedIndex((prev) =>
                    filteredSearchItems.length === 0
                      ? 0
                      : (prev - 1 + filteredSearchItems.length) %
                        filteredSearchItems.length,
                  );
                } else if (e.key === "Escape") {
                  setSearchOpen(false);
                }
              }}
              placeholder="Jump to page..."
              aria-label="Jump to page"
              className="h-[40px] w-full rounded-full border border-border bg-card pr-4 pl-10 text-sm text-foreground placeholder:text-muted-foreground focus:border-[#8a18ff] focus:ring-1 focus:ring-[#8a18ff] focus:outline-none"
            />
            {searchOpen && (
              <ul
                id="vedam-nav-jump-listbox"
                role="listbox"
                className="absolute top-[46px] left-0 z-50 max-h-72 w-full overflow-y-auto rounded-xl border border-border bg-card p-1.5 shadow-lg"
              >
                {filteredSearchItems.length === 0 ? (
                  <li className="px-3 py-2 text-xs text-muted-foreground">
                    No matching pages
                  </li>
                ) : (
                  filteredSearchItems.map((item, idx) => (
                    <li
                      key={item.href}
                      role="option"
                      aria-selected={idx === highlightedIndex}
                    >
                      <button
                        type="button"
                        onMouseEnter={() => setHighlightedIndex(idx)}
                        onClick={() => navigateToItem(item.href)}
                        className={cn(
                          "flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs transition-colors",
                          idx === highlightedIndex
                            ? "bg-[#f5ebff] font-semibold text-[#530e99]"
                            : "text-foreground hover:bg-muted",
                        )}
                      >
                        <span className="truncate">{item.label}</span>
                        <span className="ml-2 shrink-0 text-[10px] text-muted-foreground">
                          {item.href}
                        </span>
                      </button>
                    </li>
                  ))
                )}
              </ul>
            )}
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
