import React from "react";
import { LoadingState } from "@/components/shared";

export default function StudentSupportLoading() {
  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <LoadingState message="Loading confidential support portal..." />
    </main>
  );
}
