"use client";

import React, { useEffect } from "react";
import { ErrorState } from "@/components/shared";

export default function SupportDeskError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[SupportDeskError]", error);
  }, [error]);

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <ErrorState
        title="Error Loading Support Desk"
        message={error.message || "Unable to load confidential support cases."}
        onRetry={reset}
      />
    </main>
  );
}
