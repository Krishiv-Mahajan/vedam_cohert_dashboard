import React from "react";
import { FolderOpen, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}

export function EmptyState({
  icon: Icon = FolderOpen,
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      role="region"
      aria-label={title}
      className={cn(
        "flex min-h-[220px] flex-col items-center justify-center rounded-xl border border-dashed border-border/80 bg-card/60 p-8 text-center shadow-xs backdrop-blur-xs",
        className,
      )}
    >
      <div className="mb-3.5 flex size-12 items-center justify-center rounded-xl border border-border/60 bg-muted/80 text-muted-foreground">
        <Icon className="size-6 text-primary/70" aria-hidden="true" />
      </div>
      <h3 className="font-heading text-base font-bold tracking-tight text-foreground">
        {title}
      </h3>
      {description && (
        <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-muted-foreground">
          {description}
        </p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
