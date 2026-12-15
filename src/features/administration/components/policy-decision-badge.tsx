"use client";

import React from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import type { PolicyDecisionStatus } from "../types/policies";

interface PolicyDecisionBadgeProps {
  status: PolicyDecisionStatus;
  className?: string;
}

export function PolicyDecisionBadge({
  status,
  className = "",
}: PolicyDecisionBadgeProps) {
  if (status === "resolved") {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800 ring-1 ring-emerald-600/20 ring-inset ${className}`}
      >
        <CheckCircle2 className="h-3 w-3 text-emerald-600" aria-hidden="true" />
        <span>Resolved</span>
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800 ring-1 ring-amber-600/20 ring-inset ${className}`}
    >
      <AlertTriangle className="h-3 w-3 text-amber-600" aria-hidden="true" />
      <span>Unresolved (Blocking)</span>
    </span>
  );
}
