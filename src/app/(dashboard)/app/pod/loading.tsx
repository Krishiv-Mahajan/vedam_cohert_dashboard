import React from "react";
import { LoadingState } from "@/components/shared";

export default function StudentPodLoading() {
  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <LoadingState message="Loading your pod workspace..." />
    </main>
  );
}
