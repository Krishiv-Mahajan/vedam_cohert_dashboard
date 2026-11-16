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
            <div className="absolute top-1 left-4 flex size-7 -translate-x-1/2 items-center justify-center rounded-full border-4 border-background bg-primary text-[10px] font-bold text-primary-foreground md:left-1/2">
              {phase.sequence}
            </div>

            {/* Content card */}
            <div
              className={`ml-10 w-[calc(100%-2.5rem)] md:ml-0 md:w-1/2 ${isEven ? "md:text-right" : "md:text-left"}`}
            >
              <div className="rounded-xl border border-border bg-card p-5 shadow-xs">
                <div
                  className={`mb-2 flex flex-wrap items-center gap-2 ${isEven ? "md:justify-end" : "md:justify-start"}`}
                >
                  <span className="inline-flex items-center rounded-full bg-secondary px-2.5 py-0.5 text-xs font-semibold text-secondary-foreground">
                    {hasApprovedCalendar
                      ? `Days ${phase.startDay}–${phase.endDay}`
                      : `Relative Day ${phase.startDay} – Day ${phase.endDay}`}
                  </span>
                  <span className="font-mono text-xs text-muted-foreground">
                    Phase 0{phase.sequence}
                  </span>
                </div>
                <h4 className="font-heading text-base font-semibold tracking-tight text-foreground">
                  {phase.name}
                </h4>
                {phase.summary && (
                  <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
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
