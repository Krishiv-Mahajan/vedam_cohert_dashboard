"use client";

import React from "react";
import {
  FileEdit,
  Clock,
  CheckCircle2,
  Archive,
  Ban,
  type LucideIcon,
} from "lucide-react";
import type { PolicyVersionStatus } from "../types/policies";

interface PolicyStatusBadgeProps {
  status: PolicyVersionStatus;
  className?: string;
}

interface StatusConfig {
  label: string;
  icon: LucideIcon;
  badgeClasses: string;
  iconClasses: string;
}

const STATUS_CONFIGS: Record<PolicyVersionStatus, StatusConfig> = {
  draft: {
    label: "Draft",
    icon: FileEdit,
    badgeClasses:
      "bg-slate-50 text-slate-700 ring-slate-600/20 ring-1 ring-inset",
    iconClasses: "text-slate-500",
  },
  in_review: {
    label: "In Review",
    icon: Clock,
    badgeClasses:
      "bg-amber-50 text-amber-800 ring-amber-600/20 ring-1 ring-inset",
    iconClasses: "text-amber-600",
  },
  approved: {
    label: "Approved & Active",
    icon: CheckCircle2,
    badgeClasses:
      "bg-emerald-50 text-emerald-800 ring-emerald-600/20 ring-1 ring-inset",
    iconClasses: "text-emerald-600",
  },
  superseded: {
    label: "Superseded",
    icon: Archive,
    badgeClasses:
      "bg-gray-100 text-foreground ring-gray-600/20 ring-1 ring-inset",
    iconClasses: "text-muted-foreground",
  },
  withdrawn: {
    label: "Withdrawn",
    icon: Ban,
    badgeClasses: "bg-rose-50 text-rose-700 ring-rose-600/20 ring-1 ring-inset",
    iconClasses: "text-rose-600",
  },
};

export function PolicyStatusBadge({
  status,
  className = "",
}: PolicyStatusBadgeProps) {
  const config = STATUS_CONFIGS[status] ?? {
    label: status,
    icon: Clock,
    badgeClasses:
      "bg-muted text-muted-foreground ring-gray-500/20 ring-1 ring-inset",
    iconClasses: "text-muted-foreground",
  };

  const Icon = config.icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${config.badgeClasses} ${className}`}
    >
      <Icon className={`h-3 w-3 ${config.iconClasses}`} aria-hidden="true" />
      <span>{config.label}</span>
    </span>
  );
}
