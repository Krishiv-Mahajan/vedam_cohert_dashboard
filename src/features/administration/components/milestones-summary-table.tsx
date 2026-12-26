"use client";

import React, { useState, useMemo } from "react";
import { Search, GraduationCap, ArrowDownRight, Compass } from "lucide-react";
import type { MilestoneSummaryItem } from "../types/reporting";
import { cn } from "@/lib/utils";

interface MilestonesSummaryTableProps {
  milestones: MilestoneSummaryItem[];
  className?: string;
}

export function MilestonesSummaryTable({
  milestones,
  className,
}: MilestonesSummaryTableProps) {
  const [search, setSearch] = useState("");
  const [kindFilter, setKindFilter] = useState<"all" | "common" | "track">(
    "all",
  );

  const filteredMilestones = useMemo(() => {
    return milestones.filter((item) => {
      if (kindFilter !== "all" && item.sequenceScope !== kindFilter) {
        return false;
      }
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          item.code.toLowerCase().includes(q) ||
          item.title.toLowerCase().includes(q) ||
          (item.trackCode && item.trackCode.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [milestones, search, kindFilter]);

  return (
    <div
      className={cn(
        "rounded-2xl border border-border/80 bg-card p-5 shadow-card",
        className,
      )}
      role="region"
      aria-label="Milestone and Mission Completion Table"
    >
      {/* Table Header & Controls */}
      <div className="flex flex-col gap-3 border-b border-border/60 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <GraduationCap className="size-4 text-primary" aria-hidden="true" />
            <h4 className="text-sm font-bold text-foreground">
              Milestone & Mission Completion Breakdown
            </h4>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Per-mission completion evaluated strictly against eligible active
            learners. Drop-off tracks consecutive missions in the same journey
            sequence.
          </p>
        </div>

        {/* Search & Filter */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search
              className="absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              type="text"
              placeholder="Search missions..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-8 w-44 rounded-lg border border-input bg-background pr-3 pl-8 text-xs shadow-card focus-visible:outline-2 focus-visible:outline-primary sm:w-56"
              aria-label="Filter missions by code or title"
            />
          </div>

          <div className="flex rounded-lg border border-border/80 bg-muted/40 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setKindFilter("all")}
              className={cn(
                "rounded-md px-2.5 py-1 font-semibold transition-colors",
                kindFilter === "all"
                  ? "bg-card text-foreground shadow-card"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              All ({milestones.length})
            </button>
            <button
              type="button"
              onClick={() => setKindFilter("common")}
              className={cn(
                "rounded-md px-2.5 py-1 font-semibold transition-colors",
                kindFilter === "common"
                  ? "bg-card text-foreground shadow-card"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Common
            </button>
            <button
              type="button"
              onClick={() => setKindFilter("track")}
              className={cn(
                "rounded-md px-2.5 py-1 font-semibold transition-colors",
                kindFilter === "track"
                  ? "bg-card text-foreground shadow-card"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Track-Specific
            </button>
          </div>
        </div>
      </div>

      {/* Table Content */}
      <div className="mt-4 overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-border/80 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
              <th className="px-3 py-2.5">Mission</th>
              <th className="px-3 py-2.5">Scope / Day</th>
              <th className="px-3 py-2.5 text-right">Eligible</th>
              <th className="px-3 py-2.5 text-right">Accepted</th>
              <th className="min-w-[140px] px-3 py-2.5 text-right">
                Completion Rate
              </th>
              <th className="px-3 py-2.5 text-right">Sequence Drop-Off</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/40">
            {filteredMilestones.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  className="py-8 text-center text-muted-foreground"
                >
                  No missions match the current filters.
                </td>
              </tr>
            ) : (
              filteredMilestones.map((item) => {
                const compRate = item.completionRate ?? 0;
                const dropRate = item.dropOffRate ?? 0;
                const hasDropOff = dropRate > 0;

                return (
                  <tr
                    key={item.missionId}
                    className="transition-colors hover:bg-muted/40"
                  >
                    <td className="px-3 py-3">
                      <div className="flex flex-col">
                        <div className="flex items-center gap-1.5">
                          <strong className="font-mono font-bold text-foreground">
                            {item.code}
                          </strong>
                          <span
                            className={cn(
                              "py-0.2 rounded-md px-1.5 text-[10px] font-semibold",
                              item.kind === "required"
                                ? "bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300"
                                : item.kind === "catch_up"
                                  ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                                  : "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
                            )}
                          >
                            {item.kind.replace(/_/g, " ")}
                          </span>
                        </div>
                        <span className="mt-0.5 line-clamp-1 text-[11px] text-muted-foreground">
                          {item.title}
                        </span>
                      </div>
                    </td>

                    <td className="px-3 py-3">
                      <div className="flex flex-col">
                        <span className="inline-flex items-center gap-1 font-medium text-foreground">
                          {item.sequenceScope === "common" ? (
                            "Common Curriculum"
                          ) : (
                            <>
                              <Compass
                                className="size-3 text-primary"
                                aria-hidden="true"
                              />
                              {item.trackCode || "Track Journey"}
                            </>
                          )}
                        </span>
                        <span className="text-[10px] text-muted-foreground">
                          Day {item.dayNumber} · Due Day {item.dueDayNumber}
                        </span>
                      </div>
                    </td>

                    <td className="px-3 py-3 text-right font-medium text-foreground">
                      {item.eligibleLearnersCount}
                    </td>

                    <td className="px-3 py-3 text-right font-medium text-foreground">
                      {item.acceptedCount !== null ? item.acceptedCount : "—"}
                    </td>

                    <td className="px-3 py-3 text-right">
                      {item.completionRate !== null ? (
                        <div className="flex items-center justify-end gap-2">
                          <div className="h-1.5 w-16 overflow-hidden rounded-full bg-muted shadow-inner">
                            <div
                              style={{
                                width: `${Math.min(100, Math.max(0, compRate))}%`,
                              }}
                              className={cn(
                                "h-full rounded-full transition-all duration-300",
                                compRate >= 80
                                  ? "bg-emerald-500"
                                  : compRate >= 50
                                    ? "bg-amber-500"
                                    : "bg-rose-500",
                              )}
                            />
                          </div>
                          <span className="font-bold text-foreground">
                            {compRate.toFixed(1)}%
                          </span>
                        </div>
                      ) : (
                        <span className="text-muted-foreground">
                          Unavailable
                        </span>
                      )}
                    </td>

                    <td className="px-3 py-3 text-right">
                      {item.precedingMissionCode ? (
                        hasDropOff ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-rose-600 dark:text-rose-400">
                            <ArrowDownRight
                              className="size-3.5"
                              aria-hidden="true"
                            />
                            -{dropRate.toFixed(1)}%
                            <span className="text-[10px] font-normal text-muted-foreground">
                              (from {item.precedingMissionCode})
                            </span>
                          </span>
                        ) : (
                          <span className="font-medium text-emerald-600 dark:text-emerald-400">
                            0.0%
                          </span>
                        )
                      ) : (
                        <span className="text-[10px] text-muted-foreground/60">
                          Sequence Baseline
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
