import React from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface LoadingStateProps {
  message?: string;
  className?: string;
}

export function LoadingState({
  message = "Loading...",
  className,
}: LoadingStateProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "flex min-h-[220px] flex-col items-center justify-center gap-3 rounded-2xl border border-border bg-card p-8 text-center text-muted-foreground shadow-card",
        className,
      )}
    >
      <Loader2
        className="size-6 animate-spin text-primary"
        aria-hidden="true"
      />
      <p className="text-sm font-medium">{message}</p>
      <span className="sr-only">{message}</span>
    </div>
  );
}
