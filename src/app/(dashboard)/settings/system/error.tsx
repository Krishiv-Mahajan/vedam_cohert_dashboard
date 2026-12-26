"use client";

import React from "react";
import { ErrorState } from "@/components/shared";

export default function SettingsSystemError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <ErrorState
        title="System Settings Error"
        message={error.message || "Failed to load system settings and health."}
        onRetry={reset}
      />
    </div>
  );
}
