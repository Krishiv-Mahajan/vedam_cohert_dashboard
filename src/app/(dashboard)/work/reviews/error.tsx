"use client";

import { ErrorState } from "@/components/shared";

export default function ReviewsError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <ErrorState
        title="Failed to Load Mentor Reviews"
        message={
          error.message ||
          "An unexpected error occurred while loading your review queue."
        }
        onRetry={reset}
      />
    </main>
  );
}
