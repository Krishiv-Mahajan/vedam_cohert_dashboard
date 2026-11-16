import React from "react";
import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

interface AccessDeniedStateProps {
  title?: string;
  message?: string;
  actionHref?: string;
  actionLabel?: string;
  className?: string;
}

export function AccessDeniedState({
  title = "Access restricted",
  message = "You do not have permission to view this resource. An active, approved role grant is required.",
  actionHref = "/apply",
  actionLabel = "Apply to Cohort",
  className,
}: AccessDeniedStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        "flex min-h-[260px] flex-col items-center justify-center rounded-xl border border-border bg-card p-8 text-center shadow-card",
        className,
      )}
    >
      <div className="mb-3.5 flex size-12 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
        <ShieldAlert className="size-6" aria-hidden="true" />
      </div>
      <h3 className="font-heading text-base font-bold tracking-tight text-foreground">
        {title}
      </h3>
      <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-muted-foreground">
        {message}
      </p>
      {actionHref && (
        <div className="mt-5">
          <Button asChild size="sm" className="font-bold shadow-xs">
            <Link href={actionHref}>{actionLabel}</Link>
          </Button>
        </div>
      )}
    </div>
  );
}
