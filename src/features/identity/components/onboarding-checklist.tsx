"use client";

import React, { useSyncExternalStore, useMemo, useState } from "react";
import {
  ONBOARDING_SETUP_ITEMS,
  type SetupChecklistItem,
} from "../types/onboarding";

const STORAGE_KEY = "vedam_onboarding_checklist";

function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
}

function getSnapshot(): string {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? "[]";
  } catch {
    return "[]";
  }
}

function getServerSnapshot(): string {
  return "[]";
}

export function OnboardingChecklist() {
  const rawStored = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );

  const completedIds = useMemo(() => {
    try {
      const parsed = JSON.parse(rawStored);
      return Array.isArray(parsed) ? (parsed as string[]) : [];
    } catch {
      return [];
    }
  }, [rawStored]);

  const [lastSavedId, setLastSavedId] = useState<string | null>(null);

  // Save to localStorage when changed
  const toggleItem = (id: string) => {
    const next = completedIds.includes(id)
      ? completedIds.filter((item) => item !== id)
      : [...completedIds, id];
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event("storage"));
      setLastSavedId(id);
    } catch (e) {
      console.warn("Could not save checklist to localStorage", e);
    }
  };

  const totalCount = ONBOARDING_SETUP_ITEMS.length;
  const completedCount = completedIds.length;
  const percent = Math.round((completedCount / totalCount) * 100);

  return (
    <div className="space-y-6 rounded-2xl border border-border bg-card p-6 shadow-card sm:p-8">
      <div className="flex flex-col gap-2 border-b border-border pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-lg font-bold text-foreground">
            Developer Setup Checklist (Days 0–14)
          </h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Complete the core developer tooling setup required for cohort
            workshops and missions.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-purple-700">
            {completedCount} of {totalCount} completed ({percent}%)
          </span>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="h-2 w-full overflow-hidden rounded-full bg-gray-100">
        <div
          className="h-full rounded-full bg-primary transition-all duration-300"
          style={{ width: `${percent}%` }}
        />
      </div>

      {/* Checklist Items */}
      <div className="space-y-4 pt-1">
        {ONBOARDING_SETUP_ITEMS.map((item: SetupChecklistItem) => {
          const isDone = completedIds.includes(item.id);

          return (
            <div
              key={item.id}
              className={`rounded-xl border p-4 transition-all ${
                isDone
                  ? "border-emerald-200 bg-emerald-50/40"
                  : "border-border bg-card hover:border-border"
              }`}
            >
              <div className="flex items-start gap-2">
                <label
                  htmlFor={`item-${item.id}`}
                  className="-m-1.5 flex min-h-9 min-w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg p-1.5 hover:bg-muted/60"
                >
                  <input
                    id={`item-${item.id}`}
                    type="checkbox"
                    checked={isDone}
                    onChange={() => toggleItem(item.id)}
                    className="h-6 w-6 cursor-pointer rounded border-border text-purple-600 focus:ring-purple-500"
                  />
                </label>

                <div className="flex-1 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor={`item-${item.id}`}
                      className={`cursor-pointer text-sm font-semibold ${
                        isDone
                          ? "text-emerald-900 line-through opacity-80"
                          : "text-foreground"
                      }`}
                    >
                      {item.title}
                    </label>

                    <div className="flex items-center gap-2">
                      {lastSavedId === item.id && (
                        <span
                          role="status"
                          className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800"
                        >
                          Saved
                        </span>
                      )}
                      <span className="rounded-sm bg-gray-100 px-2 py-0.5 text-[10px] font-medium tracking-wider text-muted-foreground uppercase">
                        {item.category}
                      </span>
                    </div>
                  </div>

                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {item.description}
                  </p>

                  {item.commandSnippet && (
                    <div className="mt-2 overflow-x-auto rounded-lg bg-gray-900 p-2 font-mono text-[11px] text-purple-200">
                      <code>$ {item.commandSnippet}</code>
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Setup Support & Alternatives Panel (Feature Book F04 Rule) */}
      <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-100 text-blue-700">
            <svg
              className="h-4 w-4"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
          </div>
          <div className="space-y-2 text-xs">
            <h4 className="font-semibold text-blue-950">
              Setup Failure Alternative &amp; Environment Accommodations
            </h4>
            <p className="leading-relaxed text-blue-900">
              Per cohort policy, local workstation issues (unsupported hardware,
              operating system limitations, or virtualization restrictions) must
              not prevent you from participating in workshops or diagnostics.
              The following supported alternatives are available:
            </p>
            <ul className="list-disc space-y-1 pl-4 text-blue-800">
              <li>
                <strong className="text-blue-950">
                  Cloud Workstation (Codespaces):{" "}
                </strong>
                A pre-configured browser-based development container with Node,
                Git, Docker, and Supabase CLI is available on demand.
              </li>
              <li>
                <strong className="text-blue-950">
                  Lightweight Local Fallback:{" "}
                </strong>
                If Docker Desktop cannot run on your machine, you can connect
                directly to the cohort shared sandbox database without local
                virtualization.
              </li>
              <li>
                <strong className="text-blue-950">
                  Technical Accommodation:{" "}
                </strong>
                If you encounter unresolvable environment errors, submit an
                environment assistance request or contact your pod mentor for
                one-on-one debugging support.
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
