"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function SessionsOpsError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[SessionsOpsError]", error);
  }, [error]);

  return (
    <main className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
      <div className="space-y-4 rounded-2xl border border-rose-200 bg-rose-50/50 p-8 text-center">
        <h2 className="text-xl font-bold text-rose-900">
          Failed to load Sessions &amp; Speaker Logistics
        </h2>
        <p className="mx-auto max-w-md text-xs text-rose-700">
          An error occurred while loading session operations data. Please ensure
          you hold an active Event Operations or Governance role.
        </p>
        <div className="flex justify-center gap-3 pt-2">
          <Button
            size="sm"
            onClick={() => reset()}
            className="bg-rose-600 text-white hover:bg-rose-700"
          >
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
