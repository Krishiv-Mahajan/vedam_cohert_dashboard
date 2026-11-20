"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Server,
  Search,
  Download,
  Edit3,
  History,
  Shield,
  Clock,
  User,
  Scale,
  Layers,
  GraduationCap,
  FileSpreadsheet,
} from "lucide-react";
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
    <div className="space-y-8">
      {/* Sub-navigation bar */}
      <div className="flex flex-col gap-4 border-b border-purple-100 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-gray-900 sm:text-3xl">
            System Settings &amp; Technical Configuration (A08)
          </h1>
          <p className="mt-1 text-xs text-gray-600">
            Platform infrastructure controls, integration parameters, and live
            system health.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/settings/profile"
            className="flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
          >
            <User className="h-3.5 w-3.5 text-zinc-500" />
            <span>Profile (X02)</span>
          </Link>
          <Link
            href="/settings/roles"
            className="flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
          >
            <Shield className="h-3.5 w-3.5 text-zinc-500" />
            <span>Roles</span>
          </Link>
          <Link
            href="/settings/policies"
            className="flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
          >
            <Scale className="h-3.5 w-3.5 text-zinc-500" />
            <span>Policies</span>
          </Link>
          <Link
            href="/approvals"
            className="flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
          >
            <Layers className="h-3.5 w-3.5 text-zinc-500" />
            <span>Approvals</span>
          </Link>
          <Link
            href="/settings/cohorts"
            className="flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
          >
            <GraduationCap className="h-3.5 w-3.5 text-zinc-500" />
            <span>Cohorts</span>
          </Link>
          <Link
            href="/settings/imports"
            className="flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-zinc-500" />
            <span>Imports</span>
          </Link>
          <Link
            href="/settings/audit"
            className="flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
          >
            <History className="h-3.5 w-3.5 text-zinc-500" />
            <span>Audit Trail</span>
          </Link>
          <span className="flex items-center gap-1.5 rounded-lg border border-purple-300 bg-purple-50 px-3 py-1.5 text-xs font-semibold text-purple-900 shadow-2xs">
            <Server className="h-3.5 w-3.5 text-purple-700" />
            <span>System (A08)</span>
          </span>
        </div>
      </div>

      {/* Live Health Monitor */}
      <SystemHealthCard health={health} />

      {/* Action Bar & Filters */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 items-center gap-3">
          <div className="relative max-w-md flex-1">
            <Search className="absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              placeholder="Search setting keys or descriptions..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-xl border border-gray-200 bg-white py-2 pr-4 pl-10 text-xs text-gray-900 placeholder:text-gray-400 focus:border-purple-500 focus:ring-1 focus:ring-purple-500 focus:outline-hidden"
            />
          </div>

          <div className="flex items-center gap-1 rounded-xl border border-gray-200 bg-white p-1">
            {namespaces.map((ns) => (
              <button
                key={ns}
                onClick={() => setSelectedNamespace(ns)}
                className={`text-2xs rounded-lg px-2.5 py-1 font-semibold capitalize transition-colors ${
                  selectedNamespace === ns
                    ? "bg-purple-600 text-white"
                    : "text-gray-600 hover:bg-gray-100"
                }`}
              >
                {ns}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => setIsExportOpen(true)}
            disabled={!canInspectSettings}
            className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-xs font-semibold text-gray-700 shadow-2xs hover:bg-gray-50 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5 text-gray-500" />
            <span>Export Configuration</span>
          </button>
        </div>
      </div>

      {/* Settings Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {filteredSettings.length === 0 ? (
          <div className="col-span-full rounded-2xl border border-gray-200 bg-white p-12 text-center text-xs text-gray-500">
            No system settings match your search filters.
          </div>
        ) : (
          filteredSettings.map((item) => {
            const namespace = item.key.split(".")[0];
            return (
              <div
                key={item.key}
                className="flex flex-col justify-between rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs transition-all hover:border-purple-200 sm:p-6"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-2xs rounded-md bg-purple-100 px-2 py-0.5 font-mono font-bold text-purple-800 uppercase">
                          {namespace}
                        </span>
                        <h4 className="font-mono text-xs font-bold text-gray-900 sm:text-sm">
                          {item.key}
                        </h4>
                      </div>
                      <p className="text-xs text-gray-500">
                        {item.description ||
                          "No operational description provided."}
                      </p>
                    </div>

                    <button
                      onClick={() => setActiveSettingForRevisions(item)}
                      className="text-2xs inline-flex items-center gap-1 rounded-full border border-gray-200 bg-gray-50 px-2.5 py-1 font-mono font-semibold text-gray-600 hover:bg-purple-50 hover:text-purple-700"
                    >
                      <History className="h-3 w-3" />
                      <span>{item.revisionCount ?? 0} revs</span>
                    </button>
                  </div>

                  {/* Value Preview */}
                  <pre className="text-2xs max-h-36 overflow-auto rounded-xl border border-gray-100 bg-gray-50/80 p-3 font-mono text-gray-800">
                    {JSON.stringify(item.value, null, 2)}
                  </pre>
                </div>

                <div className="text-2xs mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-3 text-gray-500">
                  <div className="flex items-center gap-3">
                    <span className="flex items-center gap-1">
                      <User className="h-3 w-3 text-gray-400" />
                      {item.updatedByName || "Platform Admin"}
                    </span>
                    <span className="flex items-center gap-1">
                      <Clock className="h-3 w-3 text-gray-400" />
                      {new Date(item.updatedAt).toLocaleDateString()}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {canManageSettings && (
                      <button
                        onClick={() => setActiveSettingToEdit(item)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-purple-50 px-3 py-1.5 text-xs font-semibold text-purple-700 hover:bg-purple-100"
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
