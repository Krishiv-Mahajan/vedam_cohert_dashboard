"use client";

import React, { useSyncExternalStore, useMemo } from "react";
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

  // Save to localStorage when changed
  const toggleItem = (id: string) => {
    const next = completedIds.includes(id)
      ? completedIds.filter((item) => item !== id)
      : [...completedIds, id];
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event("storage"));
    } catch (e) {
      console.warn("Could not save checklist to localStorage", e);
    }
  };

  const totalCount = ONBOARDING_SETUP_ITEMS.length;
  const completedCount = completedIds.length;
  const percent = Math.round((completedCount / totalCount) * 100);

  return (
    <div className="space-y-6 rounded-2xl border border-gray-200 bg-white p-6 shadow-2xs sm:p-8">
      <div className="flex flex-col gap-2 border-b border-gray-100 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-lg font-bold text-gray-900">
            Developer Setup Checklist (Days 0–14)
          </h3>
          <p className="mt-1 text-xs text-gray-500">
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
          className="h-full rounded-full bg-[#7C3AED] transition-all duration-300"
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
                  : "border-gray-200 bg-white hover:border-gray-300"
              }`}
            >
              <div className="flex items-start gap-3">
                <input
                  id={`item-${item.id}`}
                  type="checkbox"
                  checked={isDone}
                  onChange={() => toggleItem(item.id)}
                  className="mt-1 h-4 w-4 cursor-pointer rounded-sm border-gray-300 text-purple-600 focus:ring-purple-500"
                />

                <div className="flex-1 space-y-1">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor={`item-${item.id}`}
                      className={`cursor-pointer text-sm font-semibold ${
                        isDone
                          ? "text-emerald-900 line-through opacity-80"
                          : "text-gray-900"
                      }`}
                    >
                      {item.title}
                    </label>

                    <span className="rounded-sm bg-gray-100 px-2 py-0.5 text-[10px] font-medium tracking-wider text-gray-400 uppercase">
                      {item.category}
                    </span>
                  </div>

                  <p className="text-xs leading-relaxed text-gray-600">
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
    </div>
  );
}
