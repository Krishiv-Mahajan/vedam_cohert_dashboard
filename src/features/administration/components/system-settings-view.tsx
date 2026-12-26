"use client";

import React, { useState } from "react";
import { Search, Download, Edit3, History, User, Clock } from "lucide-react";
import type { SystemSettingItem, SystemHealthReport } from "../types/system";
import { SystemHealthCard } from "./system-health-card";
import { SettingEditDialog } from "./setting-edit-dialog";
import { SettingRevisionsDialog } from "./setting-revisions-dialog";
import { SystemExportDialog } from "./system-export-dialog";

interface SystemSettingsViewProps {
  settings: SystemSettingItem[];
  health: SystemHealthReport;
  canManageSettings: boolean;
  canInspectSettings: boolean;
}

export function SystemSettingsView({
  settings: initialSettings,
  health,
  canManageSettings,
  canInspectSettings,
}: SystemSettingsViewProps) {
  const [settings] = useState<SystemSettingItem[]>(initialSettings);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedNamespace, setSelectedNamespace] = useState<string>("all");

  const [activeSettingToEdit, setActiveSettingToEdit] =
    useState<SystemSettingItem | null>(null);
  const [activeSettingForRevisions, setActiveSettingForRevisions] =
    useState<SystemSettingItem | null>(null);
  const [isExportOpen, setIsExportOpen] = useState(false);

  // Filter settings
  const filteredSettings = settings.filter((item) => {
    const matchesSearch =
      item.key.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (item.description &&
        item.description.toLowerCase().includes(searchQuery.toLowerCase()));

    if (!matchesSearch) return false;

    if (selectedNamespace === "all") return true;
    return item.key.startsWith(`${selectedNamespace}.`);
  });

  const namespaces = [
    "all",
    "app",
    "features",
    "integrations",
    "notifications",
  ];

  return (
    <div className="space-y-6">
      {/* Live Health Monitor */}
      <SystemHealthCard health={health} />

      {/* Action Bar & Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search setting keys..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-11 w-full rounded-full border border-border bg-card pr-4 pl-10 text-sm text-foreground placeholder:text-muted-foreground focus:border-[#8a18ff] focus:ring-1 focus:ring-[#8a18ff] focus:outline-hidden"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {namespaces.map((ns) => (
              <button
                key={ns}
                type="button"
                onClick={() => setSelectedNamespace(ns)}
                className={`h-9 cursor-pointer rounded-full px-4 text-xs font-semibold capitalize transition-colors ${
                  selectedNamespace === ns
                    ? "bg-primary text-primary-foreground"
                    : "border border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                {ns}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setIsExportOpen(true)}
            disabled={!canInspectSettings}
            className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-full border border-border bg-card px-5 text-xs font-semibold text-foreground shadow-card transition-colors hover:bg-muted disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5 text-muted-foreground" />
            <span>Export Configuration</span>
          </button>
        </div>
      </div>

      {/* Settings Grid */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        {filteredSettings.length === 0 ? (
          <div className="col-span-full rounded-2xl border border-border bg-card p-12 text-center text-xs text-muted-foreground">
            No system settings match your search filters.
          </div>
        ) : (
          filteredSettings.map((item) => {
            const namespace = item.key.split(".")[0];
            return (
              <div
                key={item.key}
                className="flex min-w-0 flex-col justify-between overflow-hidden rounded-2xl border border-border bg-card p-5 shadow-card transition-all hover:border-[#d9c7f0] sm:p-6"
              >
                <div className="min-w-0 space-y-3">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-2xs shrink-0 rounded-full bg-[#f5ebff] px-2.5 py-0.5 font-mono font-semibold text-[#530e99] uppercase">
                        {namespace}
                      </span>
                      <h4 className="min-w-0 font-mono text-xs font-bold break-all text-foreground sm:text-sm">
                        {item.key}
                      </h4>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {item.description ||
                        "No operational description provided."}
                    </p>
                  </div>

                  {/* Structured Value Preview */}
                  {item.value &&
                  typeof item.value === "object" &&
                  !Array.isArray(item.value) ? (
                    <div className="divide-y divide-border rounded-xl border border-border bg-muted/50 px-3.5">
                      {Object.entries(
                        item.value as Record<string, unknown>,
                      ).map(([k, v]) => (
                        <div
                          key={k}
                          className="flex items-start justify-between gap-4 py-2.5 text-xs"
                        >
                          <span className="shrink-0 font-mono text-[11px] font-medium text-muted-foreground">
                            {k.replace(/_/g, " ")}
                          </span>
                          {typeof v === "boolean" ? (
                            <span
                              className={
                                v
                                  ? "rounded-full bg-[#e3f6e8] px-2.5 py-0.5 text-[11px] font-semibold text-[#166534]"
                                  : "rounded-full border border-border bg-card px-2.5 py-0.5 text-[11px] font-semibold text-muted-foreground"
                              }
                            >
                              {v ? "True" : "False"}
                            </span>
                          ) : typeof v === "number" ? (
                            <span className="font-mono font-semibold text-foreground tabular-nums">
                              {v}
                            </span>
                          ) : (
                            <span className="text-right font-medium break-words text-foreground">
                              {typeof v === "string" ? v : JSON.stringify(v)}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-xl border border-border bg-muted/50 px-3.5 py-2.5 font-mono text-xs break-words text-foreground">
                      {JSON.stringify(item.value)}
                    </div>
                  )}
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-border pt-3 text-xs text-muted-foreground">
                  <div className="flex min-w-0 items-center gap-2.5 truncate">
                    <span className="inline-flex items-center gap-1 truncate">
                      <User className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                      <span className="truncate">
                        {item.updatedByName || "Platform Admin"}
                      </span>
                    </span>
                    <span className="inline-flex shrink-0 items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                      {new Date(item.updatedAt).toLocaleDateString("en-IN", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                        timeZone: "Asia/Kolkata",
                      })}
                    </span>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveSettingForRevisions(item)}
                      className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-full border border-border bg-card px-3 font-mono text-[11px] font-semibold whitespace-nowrap text-muted-foreground transition-colors hover:bg-[#f5ebff] hover:text-[#530e99]"
                    >
                      <History className="h-3 w-3 shrink-0" />
                      <span>{item.revisionCount ?? 0} revs</span>
                    </button>
                    {canManageSettings && (
                      <button
                        type="button"
                        onClick={() => setActiveSettingToEdit(item)}
                        className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-[#f5ebff] px-3.5 text-xs font-semibold text-[#530e99] transition-colors hover:bg-[#eddcff]"
                      >
                        <Edit3 className="h-3 w-3" />
                        <span>Configure</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Edit Dialog */}
      <SettingEditDialog
        setting={activeSettingToEdit}
        isOpen={activeSettingToEdit !== null}
        onClose={() => setActiveSettingToEdit(null)}
        onSuccess={() => {
          // Window refresh or revalidate
          window.location.reload();
        }}
      />

      {/* Revisions Dialog */}
      <SettingRevisionsDialog
        setting={activeSettingForRevisions}
        isOpen={activeSettingForRevisions !== null}
        onClose={() => setActiveSettingForRevisions(null)}
      />

      {/* Export Dialog */}
      <SystemExportDialog
        isOpen={isExportOpen}
        onClose={() => setIsExportOpen(false)}
      />
    </div>
  );
}
