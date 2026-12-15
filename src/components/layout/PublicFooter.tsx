import React from "react";
import Link from "next/link";
import Image from "next/image";

export function PublicFooter() {
  return (
    <footer className="border-t border-border bg-card/40 text-muted-foreground">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 py-8 sm:flex-row sm:px-6 lg:px-8">
        <div className="flex flex-col items-center gap-2 sm:items-start">
          <Image
            src="/brand/vedam-logo.png"
            alt="Vedam School of Technology"
            width={130}
            height={34}
            className="h-7 w-auto object-contain"
          />
          <p className="text-xs text-muted-foreground">
            180-Day Software Engineering Cohort & Open Source Contribution
            Programme.
          </p>
        </div>

        <nav
          aria-label="Footer Navigation"
          className="flex flex-wrap items-center justify-center gap-6 text-xs font-medium"
        >
          <Link href="/" className="transition-colors hover:text-foreground">
            Overview
          </Link>
          <Link
            href="/programme"
            className="transition-colors hover:text-foreground"
          >
            Programme & Tracks
          </Link>
          <Link
            href="/events"
            className="transition-colors hover:text-foreground"
          >
            Events & Sessions
          </Link>
          <Link
            href="/showcase"
            className="transition-colors hover:text-foreground"
          >
            Hall of Fame
          </Link>
          <Link
            href="/policies"
            className="transition-colors hover:text-foreground"
          >
            Policies
          </Link>
          <Link
            href="/login"
            className="font-semibold text-primary transition-colors hover:text-foreground"
          >
            Login
          </Link>
        </nav>
      </div>
      <div className="border-t border-border/40 py-4 text-center text-xs text-muted-foreground">
        <p>
          &copy; {new Date().getFullYear()} Vedam Cohort. All rights reserved.
        </p>
      </div>
    </footer>
  );
}
