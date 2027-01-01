"use client";

import React, { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { Menu, X, ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

const navItems = [
  { href: "/", label: "Overview" },
  { href: "/programme", label: "Programme & Tracks" },
  { href: "/events", label: "Events & Sessions" },
  { href: "/showcase", label: "Hall of Fame & Showcase" },
  { href: "/policies", label: "Policies" },
];

interface PublicHeaderProps {
  applicationsOpen?: boolean;
  isSignedIn?: boolean;
}

export function PublicHeader({
  applicationsOpen = false,
  isSignedIn = false,
}: PublicHeaderProps) {
  const pathname = usePathname();
  const actionHref = isSignedIn
    ? "/welcome"
    : applicationsOpen
      ? "/apply"
      : "/login";
  const actionLabel = isSignedIn
    ? "Dashboard"
    : applicationsOpen
      ? "Apply"
      : "Login";
  const mobileActionLabel = isSignedIn
    ? "Dashboard"
    : applicationsOpen
      ? "Apply to Cohort"
      : "Login";
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border bg-card">
      <div className="mx-auto flex min-h-[76px] max-w-7xl items-center justify-between gap-4 px-6 lg:px-8">
        <div className="flex items-center gap-8">
          <Link
            href="/"
            className="flex items-center gap-2.5 transition-opacity hover:opacity-90"
            aria-label="Vedam School of Technology - Home"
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

          <nav
            aria-label="Main Navigation"
            className="hidden items-center gap-1 md:flex"
          >
            {navItems.map((item) => {
              const isActive =
                item.href === "/"
                  ? pathname === "/"
                  : pathname?.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "rounded-full px-3.5 py-2 text-sm font-medium transition-colors duration-120",
                    isActive
                      ? "bg-[#f5ebff] font-semibold text-[#530e99]"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                  aria-current={isActive ? "page" : undefined}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-3">
          <Button asChild size="sm" className="hidden sm:inline-flex">
            <Link href={actionHref}>
              {actionLabel}
              <ArrowRight
                className="size-3.5 transition group-hover/button:translate-x-0.5"
                aria-hidden="true"
              />
            </Link>
          </Button>

          {/* Mobile menu toggle */}
          <button
            type="button"
            className="inline-flex size-10 items-center justify-center rounded-full border border-border p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground md:hidden"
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

      {/* Mobile nav dropdown */}
      {mobileMenuOpen && (
        <div className="border-b border-border bg-background px-4 py-4 md:hidden">
          <nav aria-label="Mobile Navigation" className="flex flex-col gap-1.5">
            {navItems.map((item) => {
              const isActive =
                item.href === "/"
                  ? pathname === "/"
                  : pathname?.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={cn(
                    "rounded-md px-3 py-2 text-base font-medium transition-colors",
                    isActive
                      ? "bg-secondary font-semibold text-foreground"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                  aria-current={isActive ? "page" : undefined}
                >
                  {item.label}
                </Link>
              );
            })}
            <div className="mt-2 border-t border-border pt-2">
              <Button asChild className="w-full justify-center gap-2">
                <Link
                  href={actionHref}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  {mobileActionLabel}
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
              </Button>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
