"use client";

import React, { useState } from "react";
import { BookOpen, X, Search, Shield, Info, AlertTriangle } from "lucide-react";
import { F29_METRIC_CATALOG, type MetricCategory } from "../types/reporting";
import { cn } from "@/lib/utils";

interface MetricCatalogDialogProps {
  className?: string;
}

const CATEGORIES: { label: string; value: "all" | MetricCategory }[] = [
  { label: "All Metrics", value: "all" },
  { label: "Cohort Overview", value: "cohort_overview" },
  { label: "Learner Progress", value: "learner_progress" },
  { label: "Milestone Health", value: "milestone_health" },
  { label: "Review Queues", value: "review_queues" },
  { label: "Mentor Load", value: "mentor_load" },
  { label: "Blocker Health", value: "blocker_health" },
];

export function MetricCatalogDialog({ className }: MetricCatalogDialogProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<
    "all" | MetricCategory
  >("all");
  const [expandedMetricId, setExpandedMetricId] = useState<string | null>(null);

  const filteredMetrics = F29_METRIC_CATALOG.filter((metric) => {
    if (selectedCategory !== "all" && metric.category !== selectedCategory) {
      return false;
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        metric.id.toLowerCase().includes(q) ||
        metric.label.toLowerCase().includes(q) ||
        metric.definition.toLowerCase().includes(q) ||
        metric.formula.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className={cn(
          "inline-flex items-center gap-1.5 rounded-xl border border-border/80 bg-background px-3 py-1.5 text-xs font-semibold text-muted-foreground shadow-card transition-colors hover:border-border hover:bg-muted hover:text-foreground",
          className,
        )}
        aria-label="Inspect F29 Metric Catalog"
      >
        <BookOpen className="size-3.5 text-primary" aria-hidden="true" />
        <span>Metric Catalog ({F29_METRIC_CATALOG.length})</span>
      </button>

      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="metric-catalog-title"
        >
          <div className="relative flex max-h-[85vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-border bg-card shadow-2xl">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-border/80 px-6 py-4">
              <div className="flex items-center gap-2.5">
                <div className="flex size-8 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <BookOpen className="size-4" aria-hidden="true" />
                </div>
                <div>
                  <h3
                    id="metric-catalog-title"
                    className="text-base font-bold text-foreground"
                  >
                    F29 Authoritative Metric Catalog
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Canonical formulas, denominators, source tables, and privacy
                    boundaries.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="rounded-xl p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                aria-label="Close dialog"
              >
                <X className="size-5" aria-hidden="true" />
              </button>
            </div>

            {/* Filter and Search Bar */}
            <div className="flex flex-col gap-3 border-b border-border/60 bg-muted/30 px-6 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative max-w-sm flex-1">
                <Search
                  className="absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  placeholder="Search metrics by ID, label, formula..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="h-8 w-full rounded-lg border border-input bg-background pr-3 pl-8 text-xs shadow-card focus-visible:outline-2 focus-visible:outline-primary"
                  aria-label="Search metric catalog"
                />
              </div>

              <div className="flex scrollbar-none gap-1 overflow-x-auto text-xs">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat.value}
                    type="button"
                    onClick={() => setSelectedCategory(cat.value)}
                    className={cn(
                      "rounded-lg px-2.5 py-1 text-xs font-semibold whitespace-nowrap transition-colors",
                      selectedCategory === cat.value
                        ? "bg-primary text-primary-foreground shadow-card"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Metrics List */}
            <div className="flex-1 divide-y divide-border/60 overflow-y-auto px-6 py-4">
              {filteredMetrics.length === 0 ? (
                <div className="py-12 text-center text-xs text-muted-foreground">
                  No metrics found matching your search.
                </div>
              ) : (
                filteredMetrics.map((metric) => {
                  const isExpanded = expandedMetricId === metric.id;
                  const isUnavailable =
                    metric.calculationType === "unavailable";
                  const isProvisional =
                    metric.calculationType === "provisional";

                  return (
                    <div key={metric.id} className="py-4">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-bold text-primary">
                              {metric.id}
                            </span>
                            <span
                              className={cn(
                                "rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase",
                                isUnavailable
                                  ? "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
                                  : isProvisional
                                    ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                                    : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
                              )}
                            >
                              {metric.calculationType}
                            </span>
                            <span className="text-[11px] font-medium text-muted-foreground">
                              Category: {metric.category.replace(/_/g, " ")}
                            </span>
                          </div>

                          <h4 className="mt-1 text-sm font-bold text-foreground">
                            {metric.label}
                          </h4>
                          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                            {metric.definition}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            setExpandedMetricId(isExpanded ? null : metric.id)
                          }
                          className="shrink-0 rounded-lg border border-border px-2.5 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                        >
                          {isExpanded ? "Collapse" : "Formula & Details"}
                        </button>
                      </div>

                      {/* Expanded Technical Details */}
                      {isExpanded && (
                        <div className="mt-3 space-y-2.5 rounded-2xl border border-border/80 bg-muted/30 p-4 text-xs">
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            <div>
                              <span className="font-semibold text-muted-foreground">
                                Formula:
                              </span>
                              <pre className="mt-1 overflow-x-auto rounded-lg border border-border/50 bg-background p-2 font-mono text-[11px] text-foreground">
                                {metric.formula}
                              </pre>
                            </div>
                            <div>
                              <span className="font-semibold text-muted-foreground">
                                Source Tables:
                              </span>
                              <div className="mt-1 flex flex-wrap gap-1">
                                {metric.sourceTables.length > 0 ? (
                                  metric.sourceTables.map((t) => (
                                    <span
                                      key={t}
                                      className="rounded-md border border-border/40 bg-muted px-2 py-0.5 font-mono text-[10px] text-muted-foreground"
                                    >
                                      {t}
                                    </span>
                                  ))
                                ) : (
                                  <span className="text-[11px] text-muted-foreground">
                                    N/A (External/Excluded)
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          {metric.numerator && (
                            <div>
                              <span className="font-semibold text-muted-foreground">
                                Numerator:
                              </span>{" "}
                              <span className="text-foreground">
                                {metric.numerator}
                              </span>
                            </div>
                          )}

                          {metric.denominator && (
                            <div>
                              <span className="font-semibold text-muted-foreground">
                                Denominator:
                              </span>{" "}
                              <span className="text-foreground">
                                {metric.denominator}
                              </span>
                            </div>
                          )}

                          <div className="flex items-start gap-1.5 pt-1 text-muted-foreground">
                            <Shield
                              className="mt-0.5 size-3.5 shrink-0 text-primary"
                              aria-hidden="true"
                            />
                            <span>
                              <strong>Privacy & Boundaries:</strong>{" "}
                              {metric.privacyConsiderations}
                            </span>
                          </div>

                          {metric.unavailabilityReason && (
                            <div className="flex items-start gap-1.5 rounded-xl border border-rose-200 bg-rose-50/50 p-2.5 text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/20 dark:text-rose-400">
                              <AlertTriangle
                                className="mt-0.5 size-3.5 shrink-0"
                                aria-hidden="true"
                              />
                              <span>
                                <strong>Unavailability Rationale:</strong>{" "}
                                {metric.unavailabilityReason}
                              </span>
                            </div>
                          )}

                          {metric.policyAssumptions && (
                            <div className="flex items-start gap-1.5 rounded-xl border border-amber-200 bg-amber-50/50 p-2.5 text-amber-800 dark:border-amber-900/40 dark:bg-amber-950/20 dark:text-amber-300">
                              <Info
                                className="mt-0.5 size-3.5 shrink-0"
                                aria-hidden="true"
                              />
                              <span>
                                <strong>Policy Assumption:</strong>{" "}
                                {metric.policyAssumptions}
                              </span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between border-t border-border/80 bg-muted/20 px-6 py-3 text-xs text-muted-foreground">
              <span>
                Feature Book F29 Metric Definitions v2.0 (November 2026)
              </span>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="font-bold text-foreground hover:underline"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
