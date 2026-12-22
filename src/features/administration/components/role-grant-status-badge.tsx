"use client";

import React from "react";
import {
  CheckCircle2,
  Clock,
  XCircle,
  ShieldOff,
  AlertTriangle,
} from "lucide-react";
import type { RoleGrantStatus } from "../types/roles";

interface RoleGrantStatusBadgeProps {
  status: RoleGrantStatus;
  isExpired?: boolean;
}

export function RoleGrantStatusBadge({
  status,
  isExpired,
}: RoleGrantStatusBadgeProps) {
  if (isExpired || (status === "active" && isExpired)) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700 ring-1 ring-amber-600/20 ring-inset">
        <AlertTriangle className="h-3 w-3 text-amber-600" />
        Expired
      </span>
    );
  }

  switch (status) {
    case "active":
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-emerald-600/20 ring-inset">
          <CheckCircle2 className="h-3 w-3 text-emerald-600" />
          Active
        </span>
      );
    case "pending_approval":
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800 ring-1 ring-amber-600/20 ring-inset">
          <Clock className="h-3 w-3 text-amber-600" />
          Pending Approval
        </span>
      );
    case "rejected":
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-medium text-rose-700 ring-1 ring-rose-600/20 ring-inset">
          <XCircle className="h-3 w-3 text-rose-600" />
          Rejected
        </span>
      );
    case "revoked":
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-foreground ring-1 ring-gray-600/20 ring-inset">
          <ShieldOff className="h-3 w-3 text-muted-foreground" />
          Revoked
        </span>
      );
    default:
      return null;
  }
}
