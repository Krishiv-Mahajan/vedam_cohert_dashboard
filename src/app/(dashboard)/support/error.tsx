"use client";

import React, { useEffect } from "react";
import { ErrorState } from "@/components/shared";

export default function StudentSupportError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[StudentSupportError]", error);
  }, [error]);

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <ErrorState
        title="Error Loading Support Portal"
        message={error.message || "Unable to load your support cases."}
        onRetry={reset}
      />
    </main>
  );
}
