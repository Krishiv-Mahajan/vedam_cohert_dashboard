import React from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  getProgrammeOverview,
  isPublicApplicationSubmissionOpen,
  isPublicSessionSignedIn,
} from "@/features/public-content/queries";
import {
  TrackCardGrid,
  PhaseTimeline,
} from "@/features/public-content/components";

export const metadata = {
  title: "Public Syllabus & Tracks | Vedam School of Technology",
  description:
    "Explore the 4 specialized engineering tracks, phase progression, and curriculum roadmap for the 180-day Vedam Cohort.",
};

export default async function ProgrammeSyllabusPage() {
  const [overview, applicationsOpen, isSignedIn] = await Promise.all([
    getProgrammeOverview(),
    isPublicApplicationSubmissionOpen(),
    isPublicSessionSignedIn(),
  ]);
  const primaryHref = isSignedIn
    ? "/welcome"
    : applicationsOpen
      ? "/apply"
      : "/login";
  const { tracks } = overview;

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
              Programme Syllabus
            </span>
            <h1 className="mt-2 font-heading text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">
              180-Day Curriculum & Track Breakdown
            </h1>
            <p className="mt-3 text-base leading-relaxed text-muted-foreground">
              Vedam Cohort combines 28 days of core readiness fundamentals with
              152 days of deep track specialization, pod mentorship, and
              real-world open source contribution claims.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button asChild size="sm">
                <Link href={primaryHref}>
                  {isSignedIn
                    ? "Dashboard"
                    : applicationsOpen
                      ? "Apply to Cohort"
                      : "Login"}
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link href="/events">View Public Sessions</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Track Details Section */}
      <section className="border-b border-border py-14 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-10 max-w-2xl">
            <h2 className="font-heading text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              The 4 Core Engineering Tracks
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Every learner participates in track exploratory sessions in Days
              1–28, submits track preferences on Day 28, and is placed into one
              primary track for the remainder of the cohort.
            </p>
          </div>

          <TrackCardGrid tracks={tracks} columns={4} showDetailsLink={false} />
        </div>
      </section>

      {/* Track Placement Rules Section */}
      <section className="border-b border-border bg-muted/20 py-14 sm:py-18">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-3xl rounded-xl border border-border bg-card p-6 sm:p-8">
            <h3 className="font-heading text-xl font-bold tracking-tight text-foreground">
              Track Placement & Pod Formation (Days 1–28)
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              To ensure every member succeeds and receives hands-on mentorship,
              tracks operate with explicit capacity and pod allocations:
            </p>

            <ul className="mt-5 space-y-3 text-xs text-muted-foreground sm:text-sm">
              <li className="flex items-start gap-2.5">
                <CheckCircle
                  className="mt-0.5 size-4 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <span>
                  <strong>One Primary Track:</strong> Following Day 28 readiness
                  diagnostics, members commit to one primary track for focused
                  depth.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle
                  className="mt-0.5 size-4 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <span>
                  <strong>Pod Mentorship:</strong> Learners are grouped into
                  dedicated pods (3–6 members) led by an assigned pod mentor.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle
                  className="mt-0.5 size-4 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <span>
                  <strong>Weekly Guided Missions:</strong> Each workshop session
                  connects to a mission, a small build, and a deliberate failure
                  case.
                </span>
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* Complete Phase Structure */}
      <section className="py-14 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto mb-12 max-w-2xl text-center">
            <h2 className="font-heading text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              180-Day Phase Structure
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {overview.hasApprovedCalendar
                ? "Calendar schedule confirmed by curriculum leadership."
                : "Relative cohort day sequence (D03 Launch Date Gate: dates confirmed upon approved launch calendar)."}
            </p>
          </div>

          <PhaseTimeline
            phases={overview.phases}
            hasApprovedCalendar={overview.hasApprovedCalendar}
          />

          <div className="mt-14 text-center">
            <Button asChild size="lg" className="gap-2 font-semibold">
              <Link href={primaryHref}>
                {isSignedIn
                  ? "Dashboard"
                  : applicationsOpen
                    ? "Start Your Application"
                    : "Login"}
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
