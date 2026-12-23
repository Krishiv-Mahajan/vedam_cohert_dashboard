import React from "react";
import { LoadingState } from "@/components/shared";

export default function SettingsProfileLoading() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <LoadingState message="Loading account profile and preferences..." />
    </div>
  );
}
