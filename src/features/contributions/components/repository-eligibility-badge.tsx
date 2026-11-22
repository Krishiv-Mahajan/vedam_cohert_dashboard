import React from "react";
import {
  Archive,
  BookOpen,
  CheckCircle2,
  CircleDashed,
  Eye,
  Trash2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  formatEligibilityDate,
  getRepositoryEligibilityMeta,
  type RepositoryCategory,
} from "../types/issues";

export { formatEligibilityDate };

interface RepositoryEligibilityBadgeProps {
  category: RepositoryCategory | null;
  effectiveFrom?: string | null;
  isArchived?: boolean;
  isDeleted?: boolean;
  showDate?: boolean;
  className?: string;
}

export function RepositoryEligibilityBadge({
  category,
  effectiveFrom,
  isArchived = false,
  isDeleted = false,
  showDate = true,
  className,
}: RepositoryEligibilityBadgeProps) {
  const meta = getRepositoryEligibilityMeta(category);

  const styleMap: Record<string, string> = {
    practice:
      "border-sky-200 bg-sky-50 text-sky-900 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-200",
    listed:
      "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200",
    verified:
      "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200",
    unclassified: "border-border bg-muted text-muted-foreground",
  };

  const badgeTone = styleMap[category ?? "unclassified"];

  const Icon =
    category === "verified"
      ? CheckCircle2
      : category === "listed"
        ? Eye
        : category === "practice"
          ? BookOpen
          : CircleDashed;

  return (
    <div
      className={cn("inline-flex flex-wrap items-center gap-1.5", className)}
    >
      <span
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold",
          badgeTone,
        )}
      >
        <Icon className="size-3.5 shrink-0" aria-hidden="true" />
        <span>{meta.shortBadge}</span>
        {showDate && category && (
          <span className="font-normal opacity-80">
            · {formatEligibilityDate(effectiveFrom)}
          </span>
        )}
      </span>

      {isArchived && (
        <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-100/80 px-2 py-0.5 text-xs font-medium text-amber-950">
          <Archive className="size-3" aria-hidden="true" />
          Archived
        </span>
      )}

      {isDeleted && (
        <span className="inline-flex items-center gap-1 rounded-full border border-destructive/30 bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive">
          <Trash2 className="size-3" aria-hidden="true" />
          Unavailable
        </span>
      )}
    </div>
  );
}
