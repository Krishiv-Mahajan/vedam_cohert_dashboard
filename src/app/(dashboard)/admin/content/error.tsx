"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function ContentPublishingError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[ContentPublishingError]", error);
  }, [error]);

  return (
    <main className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
      <div className="space-y-4 rounded-2xl border border-destructive/30 bg-destructive/5 p-8 text-center">
        <h2 className="text-xl font-bold text-destructive">
          Failed to load Content Publishing Desk
        </h2>
        <p className="mx-auto max-w-md text-xs text-muted-foreground">
          An error occurred while loading content items. Please ensure you hold
          an active Community Publisher, Content Owner, or Governance role.
        </p>
        <div className="flex justify-center gap-3 pt-2">
          <Button size="sm" onClick={() => reset()}>
            Try Again
          </Button>
          <Button size="sm" variant="outline" asChild>
            <Link href="/welcome">Return to Dashboard</Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
