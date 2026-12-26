import React from "react";

export default function SessionDetailLoading() {
  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      <div className="h-4 w-40 animate-pulse rounded bg-slate-200" />
      <div className="h-48 animate-pulse rounded-2xl bg-slate-100" />
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
        <div className="h-80 animate-pulse rounded-2xl bg-slate-100 lg:col-span-2" />
        <div className="h-80 animate-pulse rounded-2xl bg-slate-100" />
      </div>
    </div>
  );
}
