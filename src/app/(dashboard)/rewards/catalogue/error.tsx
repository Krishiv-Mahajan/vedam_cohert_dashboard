"use client";
import { ErrorState } from "@/components/shared/ErrorState";
export default function CatalogueError({ reset }: { reset: () => void }) {
  return (
    <div className="mx-auto max-w-7xl p-6">
      <ErrorState
        title="Catalogue unavailable"
        message="Rewards could not be loaded. Please try again."
        onRetry={reset}
      />
    </div>
  );
}
