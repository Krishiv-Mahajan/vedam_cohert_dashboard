"use client";

import React, { useMemo, useState } from "react";
import {
  GitCompare,
  Plus,
  Minus,
  Edit3,
  Check,
  AlertTriangle,
  CheckCircle2,
  Filter,
} from "lucide-react";
import type { PolicyVersionDetail, PolicyVersionItem } from "../types/policies";
import { computePolicyDiff, type ConfigDiffEntry } from "../utils/policy-diff";

interface PolicyVersionDiffProps {
  targetVersion: PolicyVersionDetail;
  allVersions: PolicyVersionItem[];
}

function formatValue(val: unknown): string {
  if (val === undefined) return "undefined";
  if (val === null) return "null";
  if (typeof val === "object") {
    return JSON.stringify(val);
  }
  return String(val);
}

export function PolicyVersionDiff({
  targetVersion,
  allVersions,
}: PolicyVersionDiffProps) {
  // Available baselines: any version other than the target version
  const candidateBaselines = useMemo(() => {
    return allVersions.filter((v) => v.id !== targetVersion.id);
  }, [allVersions, targetVersion.id]);

  // Determine initial baseline:
  // 1. First choice: currently active approved version
  // 2. Second choice: preceding version number (v - 1)
  // 3. Fallback: first available candidate
  const initialBaseId = useMemo(() => {
    const active = candidateBaselines.find(
      (v) => v.status === "approved" && v.effective_to === null,
    );
    if (active) return active.id;

    const previous = candidateBaselines.find(
      (v) => v.version_number === targetVersion.version_number - 1,
    );
    if (previous) return previous.id;

    return candidateBaselines[0]?.id ?? "";
  }, [candidateBaselines, targetVersion.version_number]);

  const [selectedBaseId, setSelectedBaseId] = useState<string>(initialBaseId);
  const [showOnlyChanges, setShowOnlyChanges] = useState<boolean>(true);

  const baseVersion = useMemo(() => {
    return candidateBaselines.find((v) => v.id === selectedBaseId) ?? null;
  }, [candidateBaselines, selectedBaseId]);

  const diffResult = useMemo(() => {
    if (!baseVersion) {
      return computePolicyDiff(
        {},
        targetVersion.config,
        [],
        targetVersion.unresolved_keys ?? [],
      );
    }
    return computePolicyDiff(
      baseVersion.config,
      targetVersion.config,
      baseVersion.unresolved_keys ?? [],
      targetVersion.unresolved_keys ?? [],
    );
  }, [baseVersion, targetVersion.config, targetVersion.unresolved_keys]);

  const filteredEntries = useMemo(() => {
    if (!showOnlyChanges) return diffResult.entries;
    return diffResult.entries.filter((entry) => entry.type !== "unchanged");
  }, [diffResult.entries, showOnlyChanges]);

  if (candidateBaselines.length === 0) {
    return (
      <div className="rounded-xl border border-border/80 bg-muted/50 p-6 text-center text-xs text-muted-foreground">
        <GitCompare className="mx-auto mb-2 h-6 w-6 text-muted-foreground" />
        <p className="font-semibold text-foreground">
          No baseline version to compare
        </p>
        <p className="mt-1">
          This is the only drafted version for this policy. Once additional
          versions exist, you can compare configuration parameters and disputed
          decisions side-by-side.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4 rounded-xl border border-border/80 bg-card p-5 shadow-xs">
      {/* Header & Baseline Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-purple-50 text-purple-700">
            <GitCompare className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-foreground">
              Policy Version Comparison
            </h3>
            <p className="text-xs text-muted-foreground">
              Compare{" "}
              <span className="font-mono font-semibold">
                v{targetVersion.version_number}
              </span>{" "}
              against active or previous policy baselines
            </p>
          </div>
        </div>

        {/* Baseline Selector */}
        <div className="flex items-center gap-2">
          <label
            htmlFor="diff-baseline-select"
            className="text-xs font-medium text-muted-foreground"
          >
            Baseline:
          </label>
          <select
            id="diff-baseline-select"
            value={selectedBaseId}
            onChange={(e) => setSelectedBaseId(e.target.value)}
            className="rounded-lg border border-border bg-card px-3 py-1.5 font-mono text-xs text-foreground shadow-card focus:border-purple-600 focus:outline-hidden"
          >
            {candidateBaselines.map((v) => (
              <option key={v.id} value={v.id}>
                v{v.version_number} ({v.status}
                {v.status === "approved" && v.effective_to === null
                  ? " - Active"
                  : ""}
                )
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Summary Metrics & Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-muted/80 p-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium text-foreground">Changes:</span>
          {diffResult.summary.addedCount > 0 && (
            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-800">
              <Plus className="h-3 w-3" />
              {diffResult.summary.addedCount} added
            </span>
          )}
          {diffResult.summary.modifiedCount > 0 && (
            <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-amber-800">
              <Edit3 className="h-3 w-3" />
              {diffResult.summary.modifiedCount} modified
            </span>
          )}
          {diffResult.summary.removedCount > 0 && (
            <span className="inline-flex items-center gap-1 rounded-md bg-rose-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-rose-800">
              <Minus className="h-3 w-3" />
              {diffResult.summary.removedCount} removed
            </span>
          )}
          <span className="inline-flex items-center gap-1 rounded-md bg-gray-200/80 px-2 py-0.5 font-mono text-[11px] text-foreground">
            {diffResult.summary.unchangedCount} unchanged
          </span>
        </div>

        <button
          type="button"
          onClick={() => setShowOnlyChanges(!showOnlyChanges)}
          className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-2.5 py-1 text-[11px] font-medium text-foreground hover:bg-gray-100"
        >
          <Filter className="h-3 w-3 text-muted-foreground" />
          <span>
            {showOnlyChanges ? "Show All Fields" : "Show Changes Only"}
          </span>
        </button>
      </div>

      {/* Disputed / Unresolved Decision Diff Callouts */}
      {diffResult.unresolvedKeysDiff.newlyDisputed.length > 0 && (
        <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-900">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div>
              <p className="font-semibold">
                Newly Disputed Decision Paths (+
                {diffResult.unresolvedKeysDiff.newlyDisputed.length})
              </p>
              <p className="mt-0.5 text-amber-800">
                These config paths are unresolved in this version. Operations
                reading them will fail closed:
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {diffResult.unresolvedKeysDiff.newlyDisputed.map((key) => (
                  <span
                    key={key}
                    className="rounded bg-amber-200/80 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-amber-950"
                  >
                    {key}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {diffResult.unresolvedKeysDiff.resolved.length > 0 && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs text-emerald-900">
          <div className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <div>
              <p className="font-semibold">
                Reconciled Decision Paths (-
                {diffResult.unresolvedKeysDiff.resolved.length})
              </p>
              <p className="mt-0.5 text-emerald-800">
                These paths were disputed in the baseline and are now
                ratified/resolved in this version:
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {diffResult.unresolvedKeysDiff.resolved.map((key) => (
                  <span
                    key={key}
                    className="rounded bg-emerald-200/80 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-950"
                  >
                    {key}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Diff Table / List */}
      {!diffResult.hasChanges && filteredEntries.length === 0 ? (
        <div className="rounded-lg border border-border bg-muted/40 p-6 text-center text-xs text-muted-foreground">
          <Check className="mx-auto mb-1.5 h-5 w-5 text-emerald-600" />
          <p className="font-semibold text-foreground">
            Configurations are identical
          </p>
          <p className="mt-0.5">
            Version {targetVersion.version_number} has the exact same
            machine-readable values and decision keys as the selected baseline.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-muted/90 text-[11px] font-semibold text-muted-foreground uppercase">
              <tr>
                <th className="px-3.5 py-2.5">Config Path</th>
                <th className="px-3.5 py-2.5">Status</th>
                <th className="px-3.5 py-2.5">
                  Baseline (v{baseVersion?.version_number ?? "?"})
                </th>
                <th className="px-3.5 py-2.5">
                  Target (v{targetVersion.version_number})
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 bg-card font-mono">
              {filteredEntries.map((entry: ConfigDiffEntry) => {
                let badgeClass = "bg-gray-100 text-foreground";
                let rowBg = "hover:bg-muted/50";

                if (entry.type === "added") {
                  badgeClass = "bg-emerald-100 text-emerald-800";
                  rowBg = "bg-emerald-50/30 hover:bg-emerald-50/50";
                } else if (entry.type === "modified") {
                  badgeClass = "bg-amber-100 text-amber-800";
                  rowBg = "bg-amber-50/30 hover:bg-amber-50/50";
                } else if (entry.type === "removed") {
                  badgeClass = "bg-rose-100 text-rose-800";
                  rowBg = "bg-rose-50/30 hover:bg-rose-50/50";
                }

                return (
                  <tr key={entry.path} className={rowBg}>
                    <td className="px-3.5 py-2 font-semibold break-all text-foreground">
                      {entry.path}
                    </td>
                    <td className="px-3.5 py-2 font-sans">
                      <span
                        className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${badgeClass}`}
                      >
                        {entry.type}
                      </span>
                    </td>
                    <td className="px-3.5 py-2 break-all text-muted-foreground">
                      {entry.type === "added" ? (
                        <span className="font-sans text-muted-foreground italic">
                          —
                        </span>
                      ) : (
                        <span
                          className={
                            entry.type === "modified" ||
                            entry.type === "removed"
                              ? "text-rose-700 line-through"
                              : ""
                          }
                        >
                          {formatValue(entry.oldValue)}
                        </span>
                      )}
                    </td>
                    <td className="px-3.5 py-2 break-all text-foreground">
                      {entry.type === "removed" ? (
                        <span className="font-sans text-muted-foreground italic">
                          —
                        </span>
                      ) : (
                        <span
                          className={
                            entry.type === "added" || entry.type === "modified"
                              ? "font-bold text-emerald-700"
                              : ""
                          }
                        >
                          {formatValue(entry.newValue)}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
