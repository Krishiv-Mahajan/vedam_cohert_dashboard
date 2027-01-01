import React from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BlurText, CountUp, FadeContent } from "@/components/shared";
import {
  getProgrammeOverview,
  getPublicSessions,
  getConsentedRecognition,
  isPublicApplicationSubmissionOpen,
  isPublicSessionSignedIn,
} from "@/features/public-content/queries";
import {
  TrackCardGrid,
  PhaseTimeline,
  SessionCard,
  ShowcaseGrid,
  HallOfFameWidget,
  RecognitionBoardWidget,
  CohortSnapshotWidget,
} from "@/features/public-content/components";

export const metadata = {
  title: "Vedam Cohort | 180-Day Software Engineering Cohort",
  description:
    "An intensive 180-day software engineering cohort with 26 sessions, 4 dedicated tracks, open source contributions, and industry mentorship.",
};

export default async function ProgrammeOverviewPage() {
  const [data, sessions, recognition, applicationsOpen, isSignedIn] =
    await Promise.all([
      getProgrammeOverview(),
      getPublicSessions(2),
      getConsentedRecognition(),
      isPublicApplicationSubmissionOpen(),
      isPublicSessionSignedIn(),
    ]);
  const primaryHref = isSignedIn
    ? "/welcome"
    : applicationsOpen
      ? "/apply"
      : "/login";
  const primaryLabel = isSignedIn
    ? "Dashboard"
    : applicationsOpen
      ? "Apply"
      : "Login";

  const { showcaseItems } = recognition;

  return (
    <div className="flex flex-col">
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-border bg-gradient-to-b from-[#8A18FF]/[0.06] via-card to-background py-16 sm:py-24">
        {/* Subtle grid pattern with bottom gradient mask */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 bg-grid-pattern [mask-image:linear-gradient(to_bottom,white_40%,transparent)] opacity-40"
        />

        {/* Soft radial purple brand light accent */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 left-1/2 -z-10 h-[520px] w-[800px] -translate-x-1/2 opacity-60 blur-3xl hero-glow"
        />

        <div className="mx-auto max-w-7xl px-6 lg:px-8">
          <div className="flex flex-col items-center text-center">
            {applicationsOpen ? (
              <div className="inline-flex items-center gap-2 rounded-full bg-[#e3f6e8] px-4 py-1.5 text-xs font-semibold text-[#166534]">
                <span className="relative flex size-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#166534] opacity-75" />
                  <span className="relative inline-flex size-2 rounded-full bg-[#166534]" />
                </span>
                <span>Applications Open for Cohort 01</span>
              </div>
            ) : (
              <div className="inline-flex items-center gap-2 rounded-full bg-[#f5ebff] px-4 py-1.5 text-xs font-semibold text-[#530e99]">
                <span>Vedam Student Pilot · Cohort 01</span>
              </div>
            )}

            <h1 className="mt-6 max-w-4xl font-heading text-4xl font-bold tracking-[-0.02em] text-foreground sm:text-5xl lg:text-6xl">
              <BlurText
                text="180 Days of Rigorous Software Mastery & Open Source Impact"
                highlightWords={["Software", "Mastery"]}
              />
            </h1>

            <p className="mt-5 max-w-2xl text-lg text-muted-foreground sm:text-xl">
              From foundational engineering readiness to peer-reviewed pull
              requests in global open source repositories. 26 interactive
              sessions, 4 specialized tracks, and pod-based mentorship.
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
              <Button asChild size="lg">
                <Link href={primaryHref}>
                  {primaryLabel}
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
              </Button>
              <Button
                asChild
                variant="outline"
                size="lg"
                className="rounded-full"
              >
                <Link href="/programme">Explore Syllabus</Link>
              </Button>
            </div>

            {/* Key Metrics */}
            <div className="mt-14 grid w-full max-w-4xl grid-cols-2 gap-4 border-t border-border pt-8 sm:grid-cols-4 sm:gap-6">
              <div className="flex flex-col items-center rounded-2xl border border-border bg-card p-5 shadow-card transition-all duration-120 hover:border-[#d9c7f0]">
                <span className="font-heading text-3xl font-bold tracking-tight text-foreground tabular-nums sm:text-4xl">
                  <CountUp to={data.plannedDays} />
                </span>
                <span className="mt-1.5 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                  Cohort Days
                </span>
              </div>
              <div className="flex flex-col items-center rounded-2xl border border-border bg-card p-5 shadow-card transition-all duration-120 hover:border-[#d9c7f0]">
                <span className="font-heading text-3xl font-bold tracking-tight text-foreground tabular-nums sm:text-4xl">
                  <CountUp to={data.plannedSessions} />
                </span>
                <span className="mt-1.5 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                  Curated Sessions
                </span>
              </div>
              <div className="flex flex-col items-center rounded-2xl border border-border bg-card p-5 shadow-card transition-all duration-120 hover:border-[#d9c7f0]">
                <span className="font-heading text-3xl font-bold tracking-tight text-foreground tabular-nums sm:text-4xl">
                  <CountUp to={4} durationMs={500} />
                </span>
                <span className="mt-1.5 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                  Specialized Tracks
                </span>
              </div>
              <div className="flex flex-col items-center rounded-2xl border border-border bg-card p-5 shadow-card transition-all duration-120 hover:border-[#d9c7f0]">
                <span className="font-heading text-3xl font-bold tracking-tight text-foreground tabular-nums sm:text-4xl">
                  <CountUp to={100} suffix="%" />
                </span>
                <span className="mt-1.5 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                  Peer &amp; Mentor Reviewed
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Main Builders-Style Public Grid (No Social Feed) */}
      <section className="py-12 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            {/* Main Content Column (8 cols) */}
            <div className="space-y-12 lg:col-span-8">
              {/* 4 Tracks Summary */}
              <div>
                <div className="mb-6 flex flex-col gap-3 border-b border-border/80 pb-5 sm:flex-row sm:items-end sm:justify-between">
                  <div>
                    <span className="text-xs font-bold tracking-wider text-primary uppercase">
                      Curriculum Specializations
                    </span>
                    <h2 className="mt-1 font-heading text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                      Engineering Tracks
                    </h2>
                    <p className="mt-1 text-sm text-muted-foreground sm:text-base">
                      4 dedicated pathways: common readiness in Days 1–28,
                      followed by primary track depth.
                    </p>
                  </div>
                  <Button
                    asChild
                    variant="outline"
                    size="sm"
                    className="self-start text-xs font-semibold text-primary hover:text-primary sm:self-auto"
                  >
                    <Link href="/programme">Full Syllabus &rarr;</Link>
                  </Button>
                </div>
                <TrackCardGrid tracks={data.tracks} />
              </div>

              {/* 180-Day Roadmap */}
              <div>
                <div className="mb-6 flex flex-col gap-3 border-b border-border/80 pb-5 sm:flex-row sm:items-end sm:justify-between">
                  <div>
                    <span className="text-xs font-bold tracking-wider text-primary uppercase">
                      Cohort Progression
                    </span>
                    <h2 className="mt-1 font-heading text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                      The 180-Day Journey
                    </h2>
                    <p className="mt-1 text-sm text-muted-foreground sm:text-base">
                      Progression from diagnostic onboarding to open source pull
                      request verification.
                    </p>
                  </div>
                  <span className="inline-flex self-start rounded-full bg-muted px-3 py-1 font-mono text-xs font-medium text-muted-foreground sm:self-auto">
                    {data.hasApprovedCalendar
                      ? "Confirmed Schedule"
                      : "Relative Cohort Days"}
                  </span>
                </div>
                <FadeContent>
                  <PhaseTimeline
                    phases={data.phases}
                    hasApprovedCalendar={data.hasApprovedCalendar}
                  />
                </FadeContent>
              </div>

              {/* Consented Project & Artifact Showcase Preview */}
              <div>
                <div className="mb-6 flex flex-col gap-3 border-b border-border/80 pb-5 sm:flex-row sm:items-end sm:justify-between">
                  <div>
                    <span className="text-xs font-bold tracking-wider text-primary uppercase">
                      Hall of Fame & Work
                    </span>
                    <h2 className="mt-1 font-heading text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                      Consented Showcase Artifacts
                    </h2>
                    <p className="mt-1 text-sm text-muted-foreground sm:text-base">
                      Standout projects and pull requests published with
                      item-level builder consent.
                    </p>
                  </div>
                  <Button
                    asChild
                    variant="outline"
                    size="sm"
                    className="self-start text-xs font-semibold text-primary hover:text-primary sm:self-auto"
                  >
                    <Link href="/showcase">View All Showcase &rarr;</Link>
                  </Button>
                </div>
                <FadeContent delayMs={80}>
                  <ShowcaseGrid items={showcaseItems} limit={4} />
                </FadeContent>
              </div>

              {/* Upcoming & Published Sessions Preview */}
              {sessions.length > 0 && (
                <div>
                  <div className="mb-6 flex flex-col gap-3 border-b border-border/80 pb-5 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                      <span className="text-xs font-bold tracking-wider text-primary uppercase">
                        Workshops & Masterclasses
                      </span>
                      <h2 className="mt-1 font-heading text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                        Published Technical Sessions
                      </h2>
                      <p className="mt-1 text-sm text-muted-foreground sm:text-base">
                        Public workshops, speaker sessions, and live engineering
                        walkthroughs.
                      </p>
                    </div>
                    <Button
                      asChild
                      variant="outline"
                      size="sm"
                      className="self-start text-xs font-semibold text-primary hover:text-primary sm:self-auto"
                    >
                      <Link href="/events">All Sessions &rarr;</Link>
                    </Button>
                  </div>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    {sessions.map((s) => (
                      <SessionCard
                        key={s.id}
                        session={s}
                        hasApprovedCalendar={data.hasApprovedCalendar}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Right Side Rail Widgets (4 cols) */}
            <aside className="space-y-6 lg:col-span-4">
              <HallOfFameWidget
                entries={recognition.entries}
                periodName={recognition.periodName}
              />
              <RecognitionBoardWidget entries={recognition.entries} />
              <CohortSnapshotWidget
                plannedDays={data.plannedDays}
                plannedSessions={data.plannedSessions}
                intakeNumber={data.intakeNumber}
              />
            </aside>
          </div>
        </div>
      </section>

      {/* Eligibility Section */}
      <section className="border-t border-border bg-card/40 py-16 sm:py-20">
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
                  className="mt-0.5 size-5 shrink-0 text-[#1F7A44]"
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
                  className="mt-0.5 size-5 shrink-0 text-[#1F7A44]"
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
                  className="mt-0.5 size-5 shrink-0 text-[#1F7A44]"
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

      {/* Call to Action Banner */}
      <section className="border-t border-border bg-background py-16 text-foreground sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="rounded-2xl border border-border bg-gradient-to-r from-card via-card/90 to-card p-8 text-center shadow-xs sm:p-12">
            <h2 className="font-heading text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              Ready to Build Your Engineering Track Record?
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground">
              Sign in with your registered Google account to access your cohort
              dashboard.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
              <Button asChild size="lg" className="gap-2 font-semibold">
                <Link href={primaryHref}>
                  {primaryLabel}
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
