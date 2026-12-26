"use client";

import React, { useEffect } from "react";
import { AlertCircle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function SessionDetailError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[Session Detail Error Boundary]", error);
  }, [error]);

  return (
    <div className="mx-auto max-w-xl px-4 py-16 text-center">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
        <AlertCircle className="h-6 w-6" />
      </div>
      <h2 className="mt-4 text-lg font-bold text-slate-900">
        Unable to load session details
      </h2>
      <p className="mt-2 text-xs leading-relaxed text-slate-500">
        An unexpected error occurred while retrieving this session brief. Please
        try refreshing or contact your curriculum lead if this persists.
      </p>
      <div className="mt-6 flex justify-center gap-3">
        <Button
          onClick={() => reset()}
          size="sm"
          variant="outline"
          className="gap-1.5"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Retry
        </Button>
      </div>
    </div>
  );
}
