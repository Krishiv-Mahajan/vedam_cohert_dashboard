import React from "react";
import Link from "next/link";
import { ArrowRight, Sparkles, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";

interface CohortSnapshotWidgetProps {
  plannedDays?: number;
  plannedSessions?: number;
  intakeNumber?: number;
}

export function CohortSnapshotWidget({
  plannedDays = 180,
  plannedSessions = 26,
  intakeNumber = 1,
}: CohortSnapshotWidgetProps) {
  return (
    <div className="overflow-hidden rounded-xl border border-border/80 bg-card shadow-card transition-all duration-200 hover:shadow-card-hover">
      {/* Deep brand gradient anchor header */}
      <div className="bg-gradient-to-r from-[#2B135C] via-[#1D1856] to-[#0C0931] p-5 text-white">
        <div className="flex items-center gap-2.5">
          <div className="flex size-8 items-center justify-center rounded-lg bg-[#F97D03]/20 text-[#F97D03]">
            <Sparkles className="size-4" aria-hidden="true" />
          </div>
          <div>
            <span className="text-[10px] font-bold tracking-wider text-purple-300 uppercase">
              Live Intake Overview
            </span>
            <h3 className="font-heading text-sm font-bold text-white">
              Cohort 0{intakeNumber} Snapshot
            </h3>
          </div>
        </div>
      </div>

      <div className="p-5">
        <div className="grid grid-cols-3 gap-2.5 text-center">
          <div className="rounded-lg bg-muted/60 p-2.5">
            <span className="block font-heading text-lg font-bold text-foreground">
              {plannedDays}
            </span>
            <span className="text-[10px] font-medium text-muted-foreground uppercase">
              Days
            </span>
          </div>
          <div className="rounded-lg bg-muted/60 p-2.5">
            <span className="block font-heading text-lg font-bold text-foreground">
              {plannedSessions}
            </span>
            <span className="text-[10px] font-medium text-muted-foreground uppercase">
              Sessions
            </span>
          </div>
          <div className="rounded-lg bg-muted/60 p-2.5">
            <span className="block font-heading text-lg font-bold text-foreground">
              4
            </span>
            <span className="text-[10px] font-medium text-muted-foreground uppercase">
              Tracks
            </span>
          </div>
        </div>

        <ul className="mt-4 space-y-2 text-xs text-muted-foreground">
          <li className="flex items-center gap-2">
            <CheckCircle2
              className="size-3.5 shrink-0 text-[#1F7A44]"
              aria-hidden="true"
            />
            <span>Years 1 & 2 Eligible</span>
          </li>
          <li className="flex items-center gap-2">
            <CheckCircle2
              className="size-3.5 shrink-0 text-[#1F7A44]"
              aria-hidden="true"
            />
            <span>Pod-based Mentorship</span>
          </li>
          <li className="flex items-center gap-2">
            <CheckCircle2
              className="size-3.5 shrink-0 text-[#1F7A44]"
              aria-hidden="true"
            />
            <span>Peer-Reviewed Pull Requests</span>
          </li>
        </ul>

        <div className="mt-5 border-t border-border/40 pt-3">
          <Button asChild size="sm" className="w-full gap-1.5 font-semibold">
            <Link href="/apply">
              Apply to Cohort
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
