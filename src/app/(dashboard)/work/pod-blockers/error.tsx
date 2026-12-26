"use client";

import React, { useEffect } from "react";
import { ErrorState } from "@/components/shared";

export default function MentorPodBlockersError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[MentorPodBlockersError]", error);
  }, [error]);

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <ErrorState
        title="Error Loading Pod Blockers"
        message={error.message || "Unable to load pod blockers."}
        onRetry={reset}
      />
    </main>
  );
}
