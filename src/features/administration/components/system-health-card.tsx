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

  return (
    <div className="space-y-4 rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs sm:p-6">
      <div className="flex items-center justify-between border-b border-gray-100 pb-3">
        <div className="flex items-center gap-2.5">
          <Activity className="h-5 w-5 text-purple-600" />
          <h3 className="text-sm font-bold text-gray-900 sm:text-base">
            System Infrastructure &amp; Health Monitor (A08)
          </h3>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
          Systems Live
        </span>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* Metric 1: Database Latency */}
        <div className="rounded-xl border border-gray-100 bg-gray-50/60 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-500">
              Database Core
            </span>
            <Database className="h-4 w-4 text-purple-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-xl font-bold text-gray-900">
              {isDatabaseConnected ? `${databaseLatencyMs}ms` : "Offline"}
            </span>
            {isDatabaseConnected && (
              <span className="text-2xs font-semibold text-emerald-600">
                Connected
              </span>
            )}
          </div>
          <p className="text-2xs mt-1 text-gray-400">
            PostgreSQL 17 connection pool
          </p>
        </div>

        {/* Metric 2: Auth Provider */}
        <div className="rounded-xl border border-gray-100 bg-gray-50/60 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-500">
              Auth Service
            </span>
            <ShieldCheck className="h-4 w-4 text-blue-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-xl font-bold text-gray-900">
              {isAuthHealthy ? "Operational" : "Degraded"}
            </span>
          </div>
          <p className="text-2xs mt-1 text-gray-400">
            GoTrue / OAuth token issuing
          </p>
        </div>

        {/* Metric 3: Storage Buckets */}
        <div className="rounded-xl border border-gray-100 bg-gray-50/60 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-500">
              Storage Buckets
            </span>
            <HardDrive className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-xl font-bold text-gray-900 capitalize">
              {storageBucketsStatus}
            </span>
          </div>
          <p className="text-2xs mt-1 text-gray-400">
            Public evidence &amp; avatar stores
          </p>
        </div>

        {/* Metric 4: Governance Gate Status */}
        <div className="rounded-xl border border-gray-100 bg-gray-50/60 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-gray-500">
              Policy Decisions
            </span>
            <Scale className="h-4 w-4 text-indigo-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-xl font-bold text-gray-900">
              {governanceStatus.resolvedCount ?? "Unknown"} /{" "}
              {governanceStatus.totalDecisions ?? "Unknown"}
            </span>
            <span className="text-2xs font-semibold text-purple-600">
              Resolved
            </span>
          </div>
          <p className="text-2xs mt-1 text-gray-400">
            {governanceStatus.openCount === null
              ? "Governance status unavailable"
              : `${governanceStatus.openCount} governance holds active`}
          </p>
        </div>
      </div>
    </div>
  );
}
