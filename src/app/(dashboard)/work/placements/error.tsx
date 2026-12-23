"use client";

import React, { useEffect } from "react";
import { ErrorState } from "@/components/shared";

export default function PlacementsError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[PlacementsError]", error);
  }, [error]);

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <ErrorState
        title="Error Loading Placements Manager"
        message={
          error.message ||
          "An unexpected error occurred while loading track and pod placements."
        }
        onRetry={reset}
      />
    </main>
  );
}
