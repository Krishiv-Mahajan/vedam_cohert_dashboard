import React from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getProgrammeOverview } from "@/features/public-content/queries";
import {
  TrackCardGrid,
  PhaseTimeline,
} from "@/features/public-content/components";

export const metadata = {
  title: "Programme Overview | Vedam Cohort Dashboard",
  description:
    "An intensive 180-day software engineering cohort with 26 sessions, 4 dedicated tracks, open source contributions, and industry mentorship.",
};

export default async function ProgrammeOverviewPage() {
  const data = await getProgrammeOverview();

  return (
    <div className="flex flex-col">
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-border bg-gradient-to-b from-card/80 to-background py-16 sm:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col items-center text-center">
            <div className="inline-flex items-center gap-2 rounded-full border border-border bg-muted/60 px-3.5 py-1 text-xs font-medium text-foreground">
              <span className="flex size-2 rounded-full bg-emerald-500" />
              <span>Applications Open for Cohort 01</span>
            </div>

            <h1 className="mt-6 max-w-4xl font-heading text-4xl font-extrabold tracking-tight text-foreground sm:text-5xl lg:text-6xl">
              180 Days of Rigorous Software Mastery & Open Source Impact
            </h1>

            <p className="mt-5 max-w-2xl text-lg text-muted-foreground sm:text-xl">
              From foundational engineering readiness to peer-reviewed pull
              requests in global open source repositories. 26 interactive
              sessions, 4 specialized tracks, and pod-based mentorship.
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
              <Button asChild size="lg" className="gap-2 font-semibold">
                <Link href="/apply">
                  Apply for Cohort (P06)
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
              </Button>
              <Button
                asChild
                variant="outline"
                size="lg"
                className="font-medium"
              >
                <Link href="/programme">Explore Syllabus</Link>
              </Button>
            </div>

            {/* Key Metrics */}
            <div className="mt-14 grid w-full max-w-4xl grid-cols-2 gap-4 border-t border-border/60 pt-8 sm:grid-cols-4 sm:gap-8">
              <div className="flex flex-col items-center p-3">
                <span className="font-heading text-3xl font-bold tracking-tight text-foreground">
                  {data.plannedDays}
                </span>
                <span className="mt-1 text-xs font-medium tracking-wider text-muted-foreground uppercase">
                  Cohort Days
                </span>
              </div>
              <div className="flex flex-col items-center p-3">
                <span className="font-heading text-3xl font-bold tracking-tight text-foreground">
                  {data.plannedSessions}
                </span>
                <span className="mt-1 text-xs font-medium tracking-wider text-muted-foreground uppercase">
                  Curated Sessions
                </span>
              </div>
              <div className="flex flex-col items-center p-3">
                <span className="font-heading text-3xl font-bold tracking-tight text-foreground">
                  4
                </span>
                <span className="mt-1 text-xs font-medium tracking-wider text-muted-foreground uppercase">
                  Specialized Tracks
                </span>
              </div>
              <div className="flex flex-col items-center p-3">
                <span className="font-heading text-3xl font-bold tracking-tight text-foreground">
                  100%
                </span>
                <span className="mt-1 text-xs font-medium tracking-wider text-muted-foreground uppercase">
                  Peer & Mentor Reviewed
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Eligibility Section */}
      <section className="border-b border-border bg-muted/20 py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-3xl">
            <div className="text-center">
              <h2 className="font-heading text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                Intake & Eligibility Criteria
              </h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Vedam follows clear, verified admission criteria for university
                students and developers.
              </p>
            </div>

            <div className="mt-8 space-y-4 rounded-xl border border-border bg-card p-6 shadow-xs sm:p-8">
              <div className="flex items-start gap-3">
                <CheckCircle2
                  className="mt-0.5 size-5 shrink-0 text-emerald-600 dark:text-emerald-400"
                  aria-hidden="true"
                />
                <div>
                  <h4 className="text-sm font-semibold text-foreground">
                    Academic Standing
                  </h4>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                    Cohort 01 is open to students currently enrolled in Academic
                    Year 1 and Year 2. Subsequent cohort intakes admit
                    first-year applicants only.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <CheckCircle2
                  className="mt-0.5 size-5 shrink-0 text-emerald-600 dark:text-emerald-400"
                  aria-hidden="true"
                />
                <div>
                  <h4 className="text-sm font-semibold text-foreground">
                    Demonstrated Commitment
                  </h4>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                    390 planned minutes per normal week across 180 days,
                    completing diagnostic checkpoints, weekly missions, and pod
                    standups.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <CheckCircle2
                  className="mt-0.5 size-5 shrink-0 text-emerald-600 dark:text-emerald-400"
                  aria-hidden="true"
                />
                <div>
                  <h4 className="text-sm font-semibold text-foreground">
                    Verified GitHub Identity
                  </h4>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                    Every participant links an institutional email and an
                    immutable GitHub account ID to track genuine contribution
                    history.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4 Tracks Section */}
      <section className="border-b border-border py-16 sm:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto mb-12 max-w-2xl text-center">
            <span className="text-xs font-semibold tracking-wider text-primary uppercase">
              Specialized Pathways
            </span>
            <h2 className="mt-2 font-heading text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
              Choose From 4 Engineering Tracks
            </h2>
            <p className="mt-3 text-base text-muted-foreground">
              After Day 28 readiness diagnostics, each student commits to one
              primary track for focused mentorship, missions, and open source
              pull requests.
            </p>
          </div>

          <TrackCardGrid tracks={data.tracks} />
        </div>
      </section>

      {/* 180-Day Phase Structure */}
      <section className="border-b border-border bg-card/30 py-16 sm:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto mb-14 max-w-2xl text-center">
            <span className="text-xs font-semibold tracking-wider text-primary uppercase">
              180-Day Roadmap
            </span>
            <h2 className="mt-2 font-heading text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
              Structured Across 4 Key Phases
            </h2>
            <p className="mt-3 text-base text-muted-foreground">
              Progression from diagnostic readiness to autonomous contribution
              verification and technical capstone defense.
            </p>
          </div>

          <PhaseTimeline
            phases={data.phases}
            hasApprovedCalendar={data.hasApprovedCalendar}
          />
        </div>
      </section>

      {/* Call to Action Banner */}
      <section className="bg-background py-16 text-foreground sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="rounded-2xl border border-border bg-gradient-to-r from-card via-card/90 to-card p-8 text-center shadow-xs sm:p-12">
            <h2 className="font-heading text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              Ready to Build Your Engineering Track Record?
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground">
              Admission is selective based on readiness diagnostics and
              university eligibility. Take the first step and submit your
              application.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
              <Button asChild size="lg" className="gap-2 font-semibold">
                <Link href="/apply">
                  Apply Now (P06)
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
              </Button>
              <Button asChild variant="outline" size="lg">
                <Link href="/events">View Public Sessions</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
