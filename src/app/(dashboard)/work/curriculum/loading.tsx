import React from "react";

export default function CurriculumEditorLoading() {
  return (
    <main className="mx-auto max-w-7xl animate-pulse space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <div className="h-24 rounded-xl bg-slate-100" />
      <div className="h-16 rounded-xl bg-slate-100" />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="h-[500px] rounded-xl bg-slate-100 lg:col-span-5" />
        <div className="h-[500px] rounded-xl bg-slate-100 lg:col-span-7" />
      </div>
    </main>
  );
}
