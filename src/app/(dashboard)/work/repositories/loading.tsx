import React from "react";
import { LoadingState } from "@/components/shared";

export default function StaffRepositoryGovernanceLoading() {
  return (
    <main className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <LoadingState message="Loading repository governance and curated issues..." />
    </main>
  );
}
