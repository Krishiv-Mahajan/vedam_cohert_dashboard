import React from "react";
import Link from "next/link";
import { Trophy, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ConsentedLeaderboardEntry } from "../types";

interface HallOfFameWidgetProps {
  entries: ConsentedLeaderboardEntry[];
  periodName?: string | null;
}

export function HallOfFameWidget({
  entries,
  periodName,
}: HallOfFameWidgetProps) {
  const topBuilders = entries.slice(0, 5);

  return (
    <div className="rounded-xl border border-border bg-card p-5 shadow-card transition-all duration-200 hover:border-primary/20">
      <div className="flex items-center justify-between border-b border-border/60 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="flex size-8 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
            <Trophy className="size-4" aria-hidden="true" />
          </div>
          <div>
            <h3 className="font-heading text-sm font-bold text-foreground">
              Hall of Fame
            </h3>
            {periodName && (
              <p className="text-[11px] font-medium text-muted-foreground">
                {periodName}
              </p>
            )}
          </div>
        </div>
        <span className="rounded-full bg-secondary px-2.5 py-0.5 text-[10px] font-bold text-secondary-foreground">
          Opt-In
        </span>
      </div>

      {topBuilders.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-border/80 bg-muted/40 p-5 text-center">
          <div className="mx-auto mb-2 flex size-9 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
            <Trophy className="size-4.5" aria-hidden="true" />
          </div>
          <p className="font-heading text-xs font-bold text-foreground">
            No Standouts Published Yet
          </p>
          <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
            Consented builders with verified milestone achievements will appear
            here.
          </p>
        </div>
      ) : (
        <div className="mt-3 divide-y divide-border/40">
          {topBuilders.map((builder, idx) => (
            <div
              key={idx}
              className="flex items-center justify-between py-2.5 text-xs"
            >
              <div className="flex items-center gap-2.5">
                <span
                  className={`flex size-5 items-center justify-center rounded-full text-[10px] font-bold ${
                    builder.rank === 1
                      ? "bg-amber-500/20 text-amber-700 dark:text-amber-300"
                      : builder.rank === 2
                        ? "bg-slate-300/30 text-slate-700 dark:text-slate-300"
                        : builder.rank === 3
                          ? "bg-amber-700/20 text-amber-800 dark:text-amber-200"
                          : "bg-muted text-muted-foreground"
                  }`}
                >
                  {builder.rank}
                </span>
                <span className="font-medium text-foreground">
                  {builder.displayName ?? "Anonymous Builder"}
                </span>
              </div>
              <span className="font-mono font-semibold text-[#8A18FF]">
                {builder.xp.toLocaleString()} XP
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
            <span>View Full Leaderboard</span>
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        </Button>
      </div>
    </div>
  );
}
