"use client";

import React from "react";
import { ErrorState } from "@/components/shared";

export default function SettingsProfileError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <ErrorState
        title="Profile & Settings Error"
        message={
          error.message || "Failed to load your profile and preferences."
        }
        onRetry={reset}
      />
    </div>
  );
}
