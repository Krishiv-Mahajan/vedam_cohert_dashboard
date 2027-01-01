import React from "react";
import Link from "next/link";
import { Award, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ConsentedLeaderboardEntry } from "../types";

interface RecognitionBoardWidgetProps {
  entries: ConsentedLeaderboardEntry[];
}

export function RecognitionBoardWidget({
  entries,
}: RecognitionBoardWidgetProps) {
  const recognitionList = entries.slice(0, 6);

  return (
    <div className="rounded-xl border border-border bg-card p-5 shadow-card transition-all duration-200 hover:border-primary/20">
      <div className="flex items-center justify-between border-b border-border/60 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Award className="size-4" aria-hidden="true" />
          </div>
          <h3 className="font-heading text-sm font-bold text-foreground">
            Top Builders
          </h3>
        </div>
        <span className="text-[11px] font-medium text-muted-foreground">
          Verified XP
        </span>
      </div>

      {recognitionList.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-border/80 bg-muted/40 p-5 text-center">
          <div className="mx-auto mb-2 flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Award className="size-4.5" aria-hidden="true" />
          </div>
          <p className="font-heading text-xs font-bold text-foreground">
            Verified Contribution Recognition
          </p>
          <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
            Rankings reflect verified contribution XP with explicit public
            consent.
          </p>
        </div>
      ) : (
        <div className="mt-3 space-y-2">
          {recognitionList.map((entry, idx) => (
            <div
              key={idx}
              className="flex items-center justify-between rounded-lg bg-muted/40 px-3 py-2 text-xs"
            >
              <div className="flex items-center gap-2">
                <span className="font-mono text-[11px] font-semibold text-muted-foreground">
                  #{entry.rank}
                </span>
                <span className="font-medium text-foreground">
                  {entry.displayName ?? "Anonymous Builder"}
                </span>
              </div>
              <span className="font-mono font-semibold text-primary">
                {entry.xp.toLocaleString()} XP
              </span>
            </div>
          ))}
        </div>
      )}

      <div className="mt-4 border-t border-border/40 pt-3">
        <Button
          asChild
          variant="ghost"
          size="sm"
          className="h-8 w-full justify-between text-xs font-semibold text-primary hover:bg-muted/50"
        >
          <Link href="/showcase">
            <span>Explore Consented Showcase</span>
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        </Button>
      </div>
    </div>
  );
}
