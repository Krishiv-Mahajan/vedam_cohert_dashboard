import React from "react";
import type { PublicPhaseSummary } from "../types";

interface PhaseTimelineProps {
  phases: PublicPhaseSummary[];
  hasApprovedCalendar?: boolean;
}

export function PhaseTimeline({
  phases,
  hasApprovedCalendar = false,
}: PhaseTimelineProps) {
  return (
    <div className="relative space-y-6 before:absolute before:inset-0 before:left-4 before:h-full before:w-0.5 before:bg-border/60 md:before:left-1/2 md:before:-translate-x-1/2">
      {phases.map((phase, idx) => {
        const isEven = idx % 2 === 0;
        return (
          <div
            key={phase.id}
            className={`relative flex flex-col items-start md:flex-row ${
              isEven ? "md:flex-row-reverse" : ""
            } gap-6 md:gap-12`}
          >
            {/* Timeline node */}
            <div className="absolute top-2 left-4 flex size-8 -translate-x-1/2 items-center justify-center rounded-full border-4 border-background bg-gradient-to-br from-[#8A18FF] to-[#2B135C] text-xs font-black text-white shadow-xs md:left-1/2">
              {phase.sequence}
            </div>

            {/* Content card */}
            <div
              className={`ml-10 w-[calc(100%-2.5rem)] md:ml-0 md:w-1/2 ${isEven ? "md:text-right" : "md:text-left"}`}
            >
              <div className="rounded-xl border border-border/80 bg-card p-6 shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-card-hover">
                <div
                  className={`mb-3 flex flex-wrap items-center gap-2 ${isEven ? "md:justify-end" : "md:justify-start"}`}
                >
                  <span className="inline-flex items-center rounded-full border border-primary/20 bg-primary/10 px-3 py-0.5 text-xs font-bold text-primary tabular-nums">
                    {hasApprovedCalendar
                      ? `Phase ${phase.sequence}: Days ${phase.startDay}–${phase.endDay}`
                      : `Phase ${phase.sequence}: Relative Day ${phase.startDay} – Day ${phase.endDay}`}
                  </span>
                </div>
                <h4 className="font-heading text-lg font-bold tracking-tight text-foreground">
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
