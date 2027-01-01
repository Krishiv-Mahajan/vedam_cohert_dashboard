import React from "react";
import Link from "next/link";
import { Calendar, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  getPublicSessions,
  getProgrammeOverview,
  isPublicApplicationSubmissionOpen,
  isPublicSessionSignedIn,
} from "@/features/public-content/queries";
import { SessionCard } from "@/features/public-content/components";
import { EmptyState } from "@/components/shared";

export const metadata = {
  title: "Public Events & Sessions | Vedam School of Technology",
  description:
    "Published interactive workshops, technical deep dives, and guest speaker sessions open to the public and cohort candidates.",
};

export default async function PublicEventsPage() {
  const [sessions, overview, applicationsOpen, isSignedIn] = await Promise.all([
    getPublicSessions(),
    getProgrammeOverview(),
    isPublicApplicationSubmissionOpen(),
    isPublicSessionSignedIn(),
  ]);
  const primaryHref = isSignedIn
    ? "/welcome"
    : applicationsOpen
      ? "/apply"
      : "/login";

  return (
    <div className="flex flex-col">
      {/* Header Banner */}
      <section className="relative overflow-hidden border-b border-border bg-gradient-to-b from-[#8A18FF]/[0.08] via-card to-background py-12 sm:py-16">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 bg-grid-pattern [mask-image:linear-gradient(to_bottom,white_40%,transparent)] opacity-40"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 left-1/2 -z-10 h-64 w-[600px] -translate-x-1/2 opacity-70 blur-3xl hero-glow"
        />
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <span className="text-xs font-semibold tracking-wider text-primary uppercase">
              Public Events & Sessions
            </span>
            <h1 className="mt-2 font-heading text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">
              Published Technical Sessions & Workshops
            </h1>
            <p className="mt-3 text-base leading-relaxed text-muted-foreground">
              Explore scheduled public workshops, live demonstrations, and
              engineering talks. All sessions strictly respect published
              audience scoping and confirmed speaker credentials.
            </p>
          </div>
        </div>
      </section>

      {/* Events List */}
      <section className="py-12 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          {sessions.length === 0 ? (
            <div className="mx-auto max-w-lg py-10">
              <EmptyState
                icon={Calendar}
                title="No Public Sessions Published Yet"
                description="Public workshops and technical talks will appear here once officially reviewed and published by curriculum leadership."
                action={
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    <Button asChild size="sm">
                      <Link href="/programme">Explore Programme Syllabus</Link>
                    </Button>
                    <Button asChild variant="outline" size="sm">
                      <Link href={primaryHref}>
                        {isSignedIn
                          ? "Dashboard"
                          : applicationsOpen
                            ? "Apply to Cohort"
                            : "Login"}
                      </Link>
                    </Button>
                  </div>
                }
              />
            </div>
          ) : (
            <div className="space-y-6">
              <div className="flex items-center justify-between border-b border-border/60 pb-4">
                <span className="text-sm font-semibold text-foreground">
                  Showing {sessions.length} Published{" "}
                  {sessions.length === 1 ? "Session" : "Sessions"}
                </span>
                <span className="text-xs text-muted-foreground">
                  {overview.hasApprovedCalendar
                    ? "Confirmed Schedule"
                    : "Relative Day Scheduling"}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                {sessions.map((session) => (
                  <SessionCard
                    key={session.id}
                    session={session}
                    hasApprovedCalendar={overview.hasApprovedCalendar}
                  />
                ))}
              </div>
            </div>
          )}

          <div className="mx-auto mt-16 max-w-2xl rounded-xl border border-border bg-muted/30 p-6 text-center sm:p-8">
            <h3 className="font-heading text-base font-semibold text-foreground">
              Interested in Attending All 26 Sessions?
            </h3>
            <p className="mt-1.5 text-xs text-muted-foreground sm:text-sm">
              Admitted cohort members receive access to the full cohort roadmap,
              weekly mission reviews, and 1-on-1 mentor office hours.
            </p>
            <div className="mt-5">
              <Button asChild size="sm" className="gap-1.5 font-medium">
                <Link href={primaryHref}>
                  {isSignedIn
                    ? "Dashboard"
                    : applicationsOpen
                      ? "Apply for Admission"
                      : "Login"}
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
