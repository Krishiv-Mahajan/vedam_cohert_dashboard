import React from "react";
import { LoadingState } from "@/components/shared";

export default function AdminNotificationsLoading() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <LoadingState message="Loading announcement dispatch desk..." />
    </div>
  );
}
