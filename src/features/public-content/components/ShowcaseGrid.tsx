import React from "react";
import { FolderGit2, User } from "lucide-react";
import { SpotlightCard } from "@/components/shared";
import type { ConsentedPortfolioItem } from "../types";

interface ShowcaseGridProps {
  items: ConsentedPortfolioItem[];
  limit?: number;
}

const sourceLabelMap: Record<string, string> = {
  learning_submission: "Mission Artifact",
  contribution_award: "Verified PR",
  project: "Cohort Project",
  assessment: "Capstone Defense",
};

export function ShowcaseGrid({ items, limit }: ShowcaseGridProps) {
  const displayItems = limit ? items.slice(0, limit) : items;

  if (displayItems.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-card/60 p-8 text-center">
        <div className="mx-auto mb-3 flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <FolderGit2 className="size-5" aria-hidden="true" />
        </div>
        <h4 className="font-heading text-sm font-semibold text-foreground">
          No Showcase Artifacts Consented Yet
        </h4>
        <p className="mx-auto mt-1 max-w-sm text-xs text-muted-foreground">
          Student projects, capstone deliverables, and merged open source
          artifacts appear here once granted item-level public consent.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {displayItems.map((item) => (
        <SpotlightCard
          key={item.id}
          className="group flex flex-col justify-between rounded-xl border border-border bg-card p-5 shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-card-hover"
        >
          <article className="relative z-10 flex h-full flex-col justify-between">
            <div>
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="rounded bg-secondary px-2 py-0.5 text-[11px] font-semibold text-secondary-foreground">
                  {sourceLabelMap[item.sourceType] ?? "Artifact"}
                </span>
                <span className="font-mono text-[11px] text-muted-foreground">
                  Consented
                </span>
              </div>
              <h4 className="font-heading text-base font-semibold text-foreground">
                {item.publicTitle}
              </h4>
              {item.publicSummary && (
                <p className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-muted-foreground">
                  {item.publicSummary}
                </p>
              )}
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-border/40 pt-3 text-xs">
              <div className="flex items-center gap-1.5 text-muted-foreground">
                <User className="size-3.5" aria-hidden="true" />
                <span className="font-medium text-foreground">
                  {item.authorDisplayName ?? "Anonymous Builder"}
                </span>
              </div>
              {item.authorHeadline && (
                <span className="max-w-[140px] truncate text-[11px] text-muted-foreground">
                  {item.authorHeadline}
                </span>
              )}
            </div>
          </article>
        </SpotlightCard>
      ))}
    </div>
  );
}
