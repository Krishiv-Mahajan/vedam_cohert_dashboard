import React from "react";
import type { PublicPhaseSummary } from "../types";

interface PhaseTimelineProps {
  phases: PublicPhaseSummary[];
  hasApprovedCalendar?: boolean;
}

interface PhaseVisualTheme {
  nodeGradient: string;
  badgeBorder: string;
  badgeBg: string;
  badgeText: string;
  cardGradient: string;
  borderHover: string;
  glowColor: string;
  milestoneTag: string;
}

const phaseThemeMap: Record<number, PhaseVisualTheme> = {
  1: {
    nodeGradient: "from-[#8A18FF] to-[#2B135C]",
    badgeBorder: "border-[#8A18FF]/30",
    badgeBg: "bg-[#8A18FF]/10",
    badgeText: "text-[#8A18FF]",
    cardGradient:
      "bg-gradient-to-br from-[#8A18FF]/[0.05] via-card to-[#8A18FF]/[0.08]",
    borderHover: "hover:border-[#8A18FF]/60",
    glowColor: "from-[#8A18FF]/20",
    milestoneTag: "Readiness Diagnostics & Baseline",
  },
  2: {
    nodeGradient: "from-[#F97D03] to-[#8A18FF]",
    badgeBorder: "border-[#F97D03]/30",
    badgeBg: "bg-[#F97D03]/10",
    badgeText: "text-[#C96400]",
    cardGradient:
      "bg-gradient-to-br from-[#F97D03]/[0.05] via-card to-[#F97D03]/[0.08]",
    borderHover: "hover:border-[#F97D03]/60",
    glowColor: "from-[#F97D03]/20",
    milestoneTag: "Track Placement & Pod Formation",
  },
  3: {
    nodeGradient: "from-[#0B6B7E] to-[#1F7A44]",
    badgeBorder: "border-[#0B6B7E]/30",
    badgeBg: "bg-[#0B6B7E]/10",
    badgeText: "text-[#0B6B7E]",
    cardGradient:
      "bg-gradient-to-br from-[#0B6B7E]/[0.05] via-card to-[#0B6B7E]/[0.08]",
    borderHover: "hover:border-[#0B6B7E]/60",
    glowColor: "from-[#0B6B7E]/20",
    milestoneTag: "Open Source PRs & Independent Scoring",
  },
  4: {
    nodeGradient: "from-[#8A18FF] via-[#F97D03] to-[#2B135C]",
    badgeBorder: "border-primary/40",
    badgeBg: "bg-primary/10",
    badgeText: "text-primary",
    cardGradient:
      "bg-gradient-to-br from-primary/[0.05] via-card to-[#F97D03]/[0.08]",
    borderHover: "hover:border-primary/60",
    glowColor: "from-primary/20",
    milestoneTag: "Technical Defense & Graduation",
  },
};

const defaultPhaseTheme: PhaseVisualTheme = {
  nodeGradient: "from-[#8A18FF] to-[#2B135C]",
  badgeBorder: "border-primary/30",
  badgeBg: "bg-primary/10",
  badgeText: "text-primary",
  cardGradient:
    "bg-gradient-to-br from-primary/[0.03] via-card to-primary/[0.06]",
  borderHover: "hover:border-primary/40",
  glowColor: "from-primary/10",
  milestoneTag: "Core Cohort Milestone",
};

export function PhaseTimeline({
  phases,
  hasApprovedCalendar = false,
}: PhaseTimelineProps) {
  // Always ensure all 4 phases are presented if DB only seeded 3
  const fullPhases: PublicPhaseSummary[] =
    phases.length >= 4
      ? phases
      : [
          ...phases,
          {
            id: "phase_4",
            sequence: 4,
            name: "Capstones & Graduation",
            summary:
              "Days 151–180: Production milestone delivery, technical defense, portfolio showcases, project handovers, and cohort graduation.",
            startDay: 151,
            endDay: 180,
          },
        ];

  return (
    <div className="relative space-y-6 before:absolute before:inset-0 before:left-5 before:h-full before:w-0.5 before:bg-gradient-to-b before:from-[#8A18FF]/40 before:via-[#F97D03]/40 before:to-[#0B6B7E]/40 md:before:left-1/2 md:before:-translate-x-1/2">
      {fullPhases.map((phase, idx) => {
        const isEven = idx % 2 === 0;
        const theme = phaseThemeMap[phase.sequence] || defaultPhaseTheme;

        return (
          <div
            key={phase.id}
            className={`relative flex flex-col items-start md:flex-row ${
              isEven ? "md:flex-row-reverse" : ""
            } gap-6 md:gap-12`}
          >
            {/* Center connector dot */}
            <div
              className="absolute top-6 left-5 z-10 flex size-3.5 -translate-x-1/2 items-center justify-center rounded-full border-2 border-background bg-primary shadow-xs md:left-1/2"
              aria-hidden="true"
            />

            {/* Content card */}
            <div
              className={`ml-10 w-[calc(100%-2.5rem)] md:ml-0 md:w-1/2 ${isEven ? "md:text-right" : "md:text-left"}`}
            >
              <div
                className={`group relative overflow-hidden rounded-xl border border-border ${theme.cardGradient} p-6 shadow-card transition-all duration-200 hover:-translate-y-0.5 ${theme.borderHover} hover:shadow-card-hover`}
              >
                {/* Corner glow */}
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute -top-10 -right-10 size-32 rounded-full bg-gradient-to-br ${theme.glowColor} to-transparent opacity-0 blur-xl transition-opacity duration-300 group-hover:opacity-100`}
                />

                <div
                  className={`mb-3.5 flex flex-wrap items-center gap-2.5 ${isEven ? "md:justify-end" : "md:justify-start"}`}
                >
                  {/* Prominent Number Badge directly with the card */}
                  <span
                    className={`inline-flex size-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br ${theme.nodeGradient} text-xs font-black text-white shadow-xs`}
                  >
                    {phase.sequence}
                  </span>

                  <span
                    className={`inline-flex items-center rounded-full border ${theme.badgeBorder} ${theme.badgeBg} ${theme.badgeText} px-3 py-1 text-xs font-bold tabular-nums`}
                  >
                    {hasApprovedCalendar
                      ? `Days ${phase.startDay}–${phase.endDay}`
                      : `Relative Day ${phase.startDay} – Day ${phase.endDay}`}
                  </span>
                  <span className="rounded-full bg-muted/80 px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
                    {theme.milestoneTag}
                  </span>
                </div>

                <h4 className="font-heading text-lg font-bold tracking-tight text-foreground transition-colors group-hover:text-primary">
                  {phase.name}
                </h4>
                {phase.summary && (
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    {phase.summary}
                  </p>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
