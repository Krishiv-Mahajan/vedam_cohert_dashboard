"use client";

import { ErrorState } from "@/components/shared";

export default function MissionError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <ErrorState
        title="Failed to Load Mission Brief"
        message={
          error.message ||
          "An error occurred while loading this curriculum mission."
        }
        onRetry={reset}
      />
    </main>
  );
}
