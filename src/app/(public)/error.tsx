"use client";

import { useEffect } from "react";
import { ErrorState } from "@/components/shared";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Log non-sensitive client error to console
    console.error("Public section error:", error.message);
  }, [error]);

  return (
    <div className="flex min-h-[50vh] items-center justify-center p-6">
      <ErrorState
        title="Unable to load programme information"
        message="An unexpected error occurred while fetching public programme data. Please try again."
        onRetry={() => reset()}
      />
    </div>
  );
}
