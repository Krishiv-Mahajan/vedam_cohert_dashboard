import React from "react";
import { AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

interface ErrorStateProps {
  title?: string;
  message?: string;
  onRetry?: () => void;
  className?: string;
}

export function ErrorState({
  title = "Something went wrong",
  message = "An error occurred while loading this content. Please try again.",
  onRetry,
  className,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        "flex min-h-[220px] flex-col items-center justify-center rounded-xl border border-destructive/30 bg-destructive/5 p-8 text-center shadow-xs",
        className,
      )}
    >
      <div className="mb-3.5 flex size-12 items-center justify-center rounded-xl bg-destructive/10 text-destructive">
        <AlertCircle className="size-6" aria-hidden="true" />
      </div>
      <h3 className="font-heading text-base font-bold tracking-tight text-foreground">
        {title}
      </h3>
      {message && (
        <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-muted-foreground">
          {message}
        </p>
      )}
      {onRetry && (
        <div className="mt-5">
          <Button
            variant="outline"
            size="sm"
            onClick={onRetry}
            className="font-semibold shadow-xs"
          >
            Try again
          </Button>
        </div>
      )}
    </div>
  );
}
