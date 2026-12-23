"use client";

import React from "react";
import {
  FileEdit,
  Clock,
  CheckCircle2,
  PlayCircle,
  AlertTriangle,
  XCircle,
  Ban,
  Plus,
  RefreshCw,
  Minus,
  type LucideIcon,
} from "lucide-react";
import type {
  ImportStatus,
  ImportRowAction,
  ImportRowStatus,
} from "../types/imports";

interface ImportStatusBadgeProps {
  status: ImportStatus;
  className?: string;
}

interface StatusConfig {
  label: string;
  icon: LucideIcon;
  badgeClasses: string;
  iconClasses: string;
}

const STATUS_CONFIGS: Record<ImportStatus, StatusConfig> = {
  draft: {
    label: "Draft",
    icon: FileEdit,
    badgeClasses: "bg-muted text-zinc-700 ring-1 ring-inset ring-zinc-300",
    iconClasses: "text-muted-foreground",
  },
  validated: {
    label: "Validated",
    icon: Clock,
    badgeClasses: "bg-blue-50 text-blue-700 ring-1 ring-inset ring-blue-300",
    iconClasses: "text-blue-600",
  },
  approved: {
    label: "Approved",
    icon: CheckCircle2,
    badgeClasses:
      "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-300",
    iconClasses: "text-emerald-600",
  },
  running: {
    label: "Running",
    icon: PlayCircle,
    badgeClasses:
      "bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-300 animate-pulse",
    iconClasses: "text-amber-600",
  },
  completed: {
    label: "Completed",
    icon: CheckCircle2,
    badgeClasses:
      "bg-emerald-600 text-white ring-1 ring-inset ring-emerald-600",
    iconClasses: "text-white",
  },
  partially_failed: {
    label: "Partially Failed",
    icon: AlertTriangle,
    badgeClasses:
      "bg-amber-100 text-amber-900 ring-1 ring-inset ring-amber-400",
    iconClasses: "text-amber-700",
  },
  failed: {
    label: "Failed",
    icon: XCircle,
    badgeClasses: "bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-300",
    iconClasses: "text-rose-600",
  },
  cancelled: {
    label: "Cancelled",
    icon: Ban,
    badgeClasses:
      "bg-zinc-100 text-muted-foreground ring-1 ring-inset ring-zinc-300",
    iconClasses: "text-muted-foreground",
  },
};

export function ImportStatusBadge({
  status,
  className = "",
}: ImportStatusBadgeProps) {
  const config = STATUS_CONFIGS[status] ?? {
    label: status,
    icon: FileEdit,
    badgeClasses: "bg-muted text-zinc-700 ring-1 ring-inset ring-zinc-300",
    iconClasses: "text-muted-foreground",
  };

  const Icon = config.icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium ${config.badgeClasses} ${className}`}
    >
      <Icon className={`h-3.5 w-3.5 shrink-0 ${config.iconClasses}`} />
      <span>{config.label}</span>
    </span>
  );
}

export function ImportActionBadge({
  action,
  className = "",
}: {
  action: ImportRowAction;
  className?: string;
}) {
  switch (action) {
    case "create":
      return (
        <span
          className={`inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200 ring-inset ${className}`}
        >
          <Plus className="h-3 w-3" />
          <span>Create</span>
        </span>
      );
    case "update":
      return (
        <span
          className={`inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700 ring-1 ring-amber-200 ring-inset ${className}`}
        >
          <RefreshCw className="h-3 w-3" />
          <span>Update</span>
        </span>
      );
    case "skip":
      return (
        <span
          className={`inline-flex items-center gap-1 rounded-md bg-zinc-100 px-2 py-0.5 text-xs font-medium text-muted-foreground ring-1 ring-zinc-200 ring-inset ${className}`}
        >
          <Minus className="h-3 w-3" />
          <span>Skip</span>
        </span>
      );
    case "conflict":
      return (
        <span
          className={`inline-flex items-center gap-1 rounded-md bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-700 ring-1 ring-rose-200 ring-inset ${className}`}
        >
          <AlertTriangle className="h-3 w-3" />
          <span>Conflict</span>
        </span>
      );
  }
}

export function ImportRowStatusBadge({
  status,
  className = "",
}: {
  status: ImportRowStatus;
  className?: string;
}) {
  switch (status) {
    case "pending":
      return (
        <span
          className={`inline-flex items-center rounded-md bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-muted-foreground ${className}`}
        >
          Pending
        </span>
      );
    case "applied":
      return (
        <span
          className={`inline-flex items-center rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 ring-1 ring-emerald-200 ring-inset ${className}`}
        >
          Applied
        </span>
      );
    case "failed":
      return (
        <span
          className={`inline-flex items-center rounded-md bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700 ring-1 ring-rose-200 ring-inset ${className}`}
        >
          Failed
        </span>
      );
    case "skipped":
      return (
        <span
          className={`inline-flex items-center rounded-md bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-400 ${className}`}
        >
          Skipped
        </span>
      );
  }
}
