import React from "react";

export default function SessionsOpsLoading() {
  return (
    <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <div className="space-y-2">
        <div className="h-6 w-48 animate-pulse rounded-md bg-slate-200" />
        <div className="h-8 w-80 animate-pulse rounded-md bg-slate-200" />
        <div className="h-4 w-96 animate-pulse rounded-md bg-slate-100" />
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="h-20 animate-pulse rounded-xl bg-slate-100" />
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-5">
          <div className="h-24 animate-pulse rounded-xl bg-slate-100" />
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-24 animate-pulse rounded-xl bg-slate-100"
            />
          ))}
        </div>
        <div className="lg:col-span-7">
          <div className="h-96 animate-pulse rounded-2xl bg-slate-100" />
        </div>
      </div>
    </main>
  );
}
