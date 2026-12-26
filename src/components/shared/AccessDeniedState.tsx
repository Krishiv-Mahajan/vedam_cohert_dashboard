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
        "flex min-h-[260px] flex-col items-center justify-center rounded-2xl border border-border bg-card p-8 text-center shadow-card",
        className,
      )}
    >
      <div className="mb-4 flex size-12 items-center justify-center rounded-full bg-[#fef3c7] text-[#92400e]">
        <ShieldAlert className="size-6" aria-hidden="true" />
      </div>
      <h3 className="font-heading text-lg font-semibold tracking-tight text-foreground">
        {title}
      </h3>
      <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-muted-foreground">
        {message}
      </p>
      {actionHref && (
        <div className="mt-5">
          <Button asChild size="sm">
            <Link href={actionHref}>{actionLabel}</Link>
          </Button>
        </div>
      )}
    </div>
  );
}
