import React from "react";
import { LoadingState } from "@/components/shared";

export default function StudentRoadmapLoading() {
  return (
    <main className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <LoadingState message="Loading 180-day curriculum roadmap..." />
    </main>
  );
}
