"use client";

import React from "react";
import Link from "next/link";
import { AlertCircle } from "lucide-react";

export default function CurriculumEditorError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="space-y-3 rounded-xl border border-rose-200 bg-rose-50 p-6 text-center text-rose-900">
        <AlertCircle className="mx-auto h-8 w-8 text-rose-600" />
        <h2 className="text-base font-bold">
          Failed to load Curriculum Editor
        </h2>
        <p className="mx-auto max-w-md text-sm opacity-90">
          {error.message ||
            "An unexpected error occurred while loading the curriculum data."}
        </p>
        <div className="flex justify-center gap-3 pt-2">
          <button
            onClick={() => reset()}
            className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-rose-700"
          >
            Retry
          </button>
          <Link
            href="/welcome"
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
          >
            Go to Dashboard
          </Link>
        </div>
      </div>
    </main>
  );
}
