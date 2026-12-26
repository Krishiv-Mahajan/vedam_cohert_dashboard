"use client";

import React from "react";
import {
  FileEdit,
  Calendar,
  PlayCircle,
  PauseCircle,
  CheckCircle2,
  Archive,
  type LucideIcon,
} from "lucide-react";
import type { CohortStatus } from "../types/cohorts";

interface CohortStatusBadgeProps {
  status: CohortStatus;
  className?: string;
}

interface StatusConfig {
  label: string;
  icon: LucideIcon;
  badgeClasses: string;
  iconClasses: string;
}

const STATUS_CONFIGS: Record<CohortStatus, StatusConfig> = {
  draft: {
    label: "Draft",
    icon: FileEdit,
    badgeClasses:
      "bg-slate-50 text-slate-700 ring-slate-600/20 ring-1 ring-inset",
    iconClasses: "text-slate-500",
  },
  scheduled: {
    label: "Scheduled",
    icon: Calendar,
    badgeClasses: "bg-blue-50 text-blue-700 ring-blue-600/20 ring-1 ring-inset",
    iconClasses: "text-blue-600",
  },
  active: {
    label: "Active",
    icon: PlayCircle,
    badgeClasses:
      "bg-emerald-50 text-emerald-800 ring-emerald-600/20 ring-1 ring-inset",
    iconClasses: "text-emerald-600",
  },
  paused: {
    label: "Paused",
    icon: PauseCircle,
    badgeClasses:
      "bg-amber-50 text-amber-800 ring-amber-600/20 ring-1 ring-inset",
    iconClasses: "text-amber-600",
  },
  completed: {
    label: "Completed",
    icon: CheckCircle2,
    badgeClasses:
      "bg-purple-50 text-purple-800 ring-purple-600/20 ring-1 ring-inset",
    iconClasses: "text-purple-600",
  },
  archived: {
    label: "Archived",
    icon: Archive,
    badgeClasses:
      "bg-gray-100 text-foreground ring-gray-600/20 ring-1 ring-inset",
    iconClasses: "text-muted-foreground",
  },
};

export function CohortStatusBadge({
  status,
  className = "",
}: CohortStatusBadgeProps) {
  const config = STATUS_CONFIGS[status] ?? {
    label: status,
    icon: FileEdit,
    badgeClasses:
      "bg-muted text-muted-foreground ring-gray-500/20 ring-1 ring-inset",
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
