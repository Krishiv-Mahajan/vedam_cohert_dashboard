"use client";

import React from "react";
import {
  Database,
  ShieldCheck,
  HardDrive,
  Scale,
  Activity,
} from "lucide-react";
import type { SystemHealthReport } from "../types/system";

interface SystemHealthCardProps {
  health: SystemHealthReport;
}

export function SystemHealthCard({ health }: SystemHealthCardProps) {
  const {
    isDatabaseConnected,
    databaseLatencyMs,
    isAuthHealthy,
    storageBucketsStatus,
    governanceStatus,
  } = health;

  const isStorageHealthy =
    storageBucketsStatus.toLowerCase() === "available" ||
    storageBucketsStatus.toLowerCase() === "healthy" ||
    storageBucketsStatus.toLowerCase() === "connected";

  return (
    <div className="rounded-2xl border border-border bg-card p-6 shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex size-9 items-center justify-center rounded-xl bg-[#f5ebff] text-[#530e99]">
            <Activity className="size-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-heading text-base font-semibold text-foreground sm:text-lg">
              Infrastructure &amp; services
            </h2>
            <p className="text-xs text-muted-foreground">
              Live database, auth, storage, and governance gates
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e3f6e8] px-3 py-1 text-xs font-semibold text-[#166534]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#166534]" />
          Systems Live
        </span>
      </div>

      <div className="divide-y divide-border">
        {/* Database Core */}
        <div className="flex items-center justify-between gap-4 py-4">
          <div className="flex items-center gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#f5ebff] text-[#530e99]">
              <Database className="size-4" aria-hidden="true" />
            </div>
            <div>
              <p className="text-sm font-semibold text-foreground">
                Database Core
              </p>
              <p className="text-xs text-muted-foreground">
                PostgreSQL 17 connection pool
                {isDatabaseConnected ? ` · ${databaseLatencyMs}ms` : ""}
              </p>
            </div>
          </div>
          <span
            className={
              isDatabaseConnected
                ? "rounded-full bg-[#e3f6e8] px-3 py-1 text-xs font-semibold text-[#166534]"
                : "rounded-full bg-[#fdece8] px-3 py-1 text-xs font-semibold text-[#991b1b]"
            }
          >
            {isDatabaseConnected ? "Connected" : "Offline"}
          </span>
        </div>

        {/* Auth Service */}
        <div className="flex items-center justify-between gap-4 py-4">
          <div className="flex items-center gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#f5ebff] text-[#530e99]">
              <ShieldCheck className="size-4" aria-hidden="true" />
            </div>
            <div>
              <p className="text-sm font-semibold text-foreground">
                Auth Service
              </p>
              <p className="text-xs text-muted-foreground">
                GoTrue / OAuth token issuing
              </p>
            </div>
          </div>
          <span
            className={
              isAuthHealthy
                ? "rounded-full bg-[#e3f6e8] px-3 py-1 text-xs font-semibold text-[#166534]"
                : "rounded-full bg-[#fdece8] px-3 py-1 text-xs font-semibold text-[#991b1b]"
            }
          >
            {isAuthHealthy ? "Operational" : "Degraded"}
          </span>
        </div>

        {/* Storage Buckets */}
        <div
          className={
            isStorageHealthy
              ? "flex items-center justify-between gap-4 py-4"
              : "-mx-2 flex items-center justify-between gap-4 rounded-xl bg-[#fdece8] px-3 py-4"
          }
        >
          <div className="flex items-center gap-3">
            <div
              className={
                isStorageHealthy
                  ? "flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#f5ebff] text-[#530e99]"
                  : "flex size-10 shrink-0 items-center justify-center rounded-xl bg-card text-[#991b1b]"
              }
            >
              <HardDrive className="size-4" aria-hidden="true" />
            </div>
            <div>
              <p
                className={
                  isStorageHealthy
                    ? "text-sm font-semibold text-foreground"
                    : "text-sm font-semibold text-[#991b1b]"
                }
              >
                Storage Buckets
              </p>
              <p
                className={
                  isStorageHealthy
                    ? "text-xs text-muted-foreground"
                    : "text-xs text-[#991b1b]/80"
                }
              >
                Public evidence &amp; avatar stores
              </p>
            </div>
          </div>
          <span
            className={
              isStorageHealthy
                ? "rounded-full bg-[#e3f6e8] px-3 py-1 text-xs font-semibold text-[#166534] capitalize"
                : "rounded-full bg-card px-3 py-1 text-xs font-semibold text-[#991b1b] capitalize"
            }
          >
            {storageBucketsStatus}
          </span>
        </div>

        {/* Policy Decisions */}
        <div className="flex items-center justify-between gap-4 pt-4">
          <div className="flex items-center gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#f5ebff] text-[#530e99]">
              <Scale className="size-4" aria-hidden="true" />
            </div>
            <div>
              <p className="text-sm font-semibold text-foreground">
                Policy Decisions
              </p>
              <p className="text-xs text-muted-foreground">
                {governanceStatus.openCount === null
                  ? "Governance status unavailable"
                  : `${governanceStatus.openCount} governance holds active`}
              </p>
            </div>
          </div>
          <span className="rounded-full bg-[#f5ebff] px-3 py-1 text-xs font-semibold text-[#530e99] tabular-nums">
            {governanceStatus.resolvedCount ?? "?"} /{" "}
            {governanceStatus.totalDecisions ?? "?"} Resolved
          </span>
        </div>
      </div>
    </div>
  );
}
