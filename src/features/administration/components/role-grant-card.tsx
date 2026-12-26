"use client";

import React, { useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Shield,
  Calendar,
  Clock,
  Globe,
  CheckCircle2,
  XCircle,
  ShieldOff,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { RoleGrantStatusBadge } from "./role-grant-status-badge";
import type { RoleGrantItem } from "../types/roles";

interface RoleGrantCardProps {
  grant: RoleGrantItem;
  currentUserId?: string;
  isGovernance: boolean;
  isPlatformAdmin: boolean;
  onDecide: (grant: RoleGrantItem) => void;
  onRevoke: (grant: RoleGrantItem) => void;
}

export function formatScopePresentation(
  scopeType: string,
  scopeId?: string | null,
  scopeLabel?: string | null,
) {
  switch (scopeType) {
    case "global":
      return {
        label: "Global",
        detail: "All Cohorts, Tracks & Pods",
        className: "bg-blue-50 text-blue-700 ring-1 ring-blue-600/20",
      };
    case "cohort":
      return {
        label: "Cohort",
        detail:
          scopeLabel ||
          (scopeId ? `Cohort ${scopeId.slice(0, 8)}...` : "Cohort Scoped"),
        className: "bg-purple-50 text-purple-700 ring-1 ring-purple-600/20",
      };
    case "track":
      return {
        label: "Track",
        detail:
          scopeLabel ||
          (scopeId ? `Track ${scopeId.slice(0, 8)}...` : "Track Scoped"),
        className: "bg-cyan-50 text-cyan-700 ring-1 ring-cyan-600/20",
      };
    case "cohort_track":
      return {
        label: "Cohort Track",
        detail: scopeId ? `Target ${scopeId.slice(0, 8)}...` : "Cohort Track",
        className: "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-600/20",
      };
    case "pod":
      return {
        label: "Pod",
        detail: scopeId ? `Pod ${scopeId.slice(0, 8)}...` : "Pod Scoped",
        className: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20",
      };
    case "repository":
      return {
        label: "Repository",
        detail: scopeId
          ? `Repo ${scopeId.slice(0, 8)}...`
          : "Repository Scoped",
        className: "bg-slate-50 text-slate-700 ring-1 ring-slate-600/20",
      };
    case "project":
      return {
        label: "Project",
        detail: scopeId
          ? `Project ${scopeId.slice(0, 8)}...`
          : "Project Scoped",
        className: "bg-violet-50 text-violet-700 ring-1 ring-violet-600/20",
      };
    default:
      return {
        label: scopeType,
        detail: scopeId ? `ID ${scopeId.slice(0, 8)}...` : "",
        className: "bg-muted text-foreground ring-1 ring-gray-600/20",
      };
  }
}

export function formatExpiryCountdown(validUntil?: string | null) {
  if (!validUntil) {
    return {
      text: "Indefinite / Permanent",
      isExpiringSoon: false,
      isExpired: false,
    };
  }
  const expiryTime = new Date(validUntil).getTime();
  const now = Date.now();
  const diffMs = expiryTime - now;

  if (diffMs <= 0) {
    const daysAgo = Math.floor(Math.abs(diffMs) / (1000 * 60 * 60 * 24));
    return {
      text: daysAgo === 0 ? "Expired today" : `Expired ${daysAgo}d ago`,
      isExpiringSoon: false,
      isExpired: true,
    };
  }

  const hoursRemaining = Math.floor(diffMs / (1000 * 60 * 60));
  const daysRemaining = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (daysRemaining === 0) {
    return {
      text:
        hoursRemaining <= 1
          ? "Expires in <1h"
          : `Expires in ${hoursRemaining}h`,
      isExpiringSoon: true,
      isExpired: false,
    };
  }

  if (daysRemaining <= 7) {
    return {
      text: `Expires in ${daysRemaining}d`,
      isExpiringSoon: true,
      isExpired: false,
    };
  }

  return {
    text: `Expires in ${daysRemaining}d`,
    isExpiringSoon: false,
    isExpired: false,
  };
}

export function RoleGrantCard({
  grant,
  currentUserId,
  isGovernance,
  isPlatformAdmin,
  onDecide,
  onRevoke,
}: RoleGrantCardProps) {
  const [isExpanded, setIsExpanded] = useState(false);

  const isGrantee = Boolean(currentUserId && currentUserId === grant.user_id);
  const isRequester = Boolean(
    currentUserId && currentUserId === grant.requested_by,
  );

  // Separation of duties and role checks:
  // 1. Only governance can decide, and caller cannot be grantee or requester
  const canDecide = isGovernance && !isGrantee && !isRequester;

  // 2. Only governance or platform admin can revoke, and caller cannot be grantee
  const isGovOrAdmin = isGovernance || isPlatformAdmin;
  const canRevoke = isGovOrAdmin && !isGrantee;

  const granteeName =
    grant.grantee?.full_name || grant.grantee?.display_name || "Unknown Member";

  const scopeInfo = formatScopePresentation(
    grant.scope_type,
    grant.scope_id,
    grant.scopeLabel,
  );
  const expiryInfo = formatExpiryCountdown(grant.valid_until);

  const formatDate = (isoString?: string | null) => {
    if (!isoString) return "Indefinite / Permanent";
    try {
      return new Date(isoString).toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return isoString;
    }
  };

  return (
    <div className="rounded-xl border border-border bg-card p-4 shadow-card transition-all hover:border-border">
      {/* Top summary row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-purple-50 text-purple-700 ring-1 ring-purple-600/20">
            <Shield className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-foreground">
                {granteeName}
              </span>
              {isGrantee && (
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-emerald-600/20">
                  You
                </span>
              )}
              <span
                className="font-mono text-[11px] text-muted-foreground"
                title={grant.user_id}
              >
                #{grant.user_id.slice(0, 8)}
              </span>
              <span className="text-gray-300">•</span>
              <span className="rounded bg-purple-50 px-2 py-0.5 font-mono text-xs font-semibold text-purple-900">
                {grant.role}
              </span>
              {grant.is_senior && (
                <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 ring-1 ring-amber-600/20">
                  Senior
                </span>
              )}
              {/* Scope Badge */}
              <span
                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium ${scopeInfo.className}`}
              >
                {grant.scope_type === "global" && <Globe className="h-3 w-3" />}
                <span>{scopeInfo.label}</span>
              </span>
              <RoleGrantStatusBadge
                status={grant.status}
                isExpired={grant.isExpired || expiryInfo.isExpired}
              />
              {/* Expiring Soon Pill */}
              {grant.status === "active" && expiryInfo.isExpiringSoon && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800 ring-1 ring-amber-600/20">
                  <Clock className="h-3 w-3 text-amber-600" />
                  {expiryInfo.text}
                </span>
              )}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
              <span className="flex items-center gap-1">
                <span className="font-medium text-muted-foreground">
                  Scope Target:
                </span>{" "}
                <span>{scopeInfo.detail}</span>
              </span>
              <span className="flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
                <span>
                  Expires: {formatDate(grant.valid_until)}
                  {grant.valid_until && !expiryInfo.isExpired && (
                    <span className="ml-1 text-muted-foreground">
                      ({expiryInfo.text})
                    </span>
                  )}
                </span>
              </span>
            </div>
          </div>
        </div>

        {/* Actions & Expand Toggle */}
        <div className="flex items-center gap-2 self-end sm:self-center">
          {grant.status === "pending_approval" && (
            <>
              {canDecide ? (
                <Button
                  size="sm"
                  onClick={() => onDecide(grant)}
                  className="h-8 bg-purple-900 text-xs text-white hover:bg-purple-800"
                >
                  Decide Request
                </Button>
              ) : (
                <span className="text-[11px] text-muted-foreground italic">
                  {isGrantee
                    ? "Grantee recusal"
                    : isRequester
                      ? "Requester recusal"
                      : "Governance only"}
                </span>
              )}
            </>
          )}

          {grant.status === "active" &&
            !grant.isExpired &&
            !expiryInfo.isExpired && (
              <>
                {canRevoke ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => onRevoke(grant)}
                    className="h-8 border-rose-200 text-xs text-rose-700 hover:bg-rose-50"
                  >
                    Revoke
                  </Button>
                ) : (
                  <span className="text-[11px] text-muted-foreground italic">
                    {isGrantee ? "Self-revocation forbidden" : "Gov/Admin only"}
                  </span>
                )}
              </>
            )}

          <button
            type="button"
            onClick={() => setIsExpanded(!isExpanded)}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-border text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label={isExpanded ? "Collapse details" : "Expand details"}
          >
            {isExpanded ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>

      {/* Expanded Details Panel */}
      {isExpanded && (
        <div className="mt-4 border-t border-border pt-4 text-xs">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {/* Metadata Section */}
            <div className="space-y-2">
              <h4 className="font-semibold text-foreground">
                Grant Identifiers
              </h4>
              <div className="text-muted-foreground">
                <span className="font-medium text-muted-foreground">
                  Grant ID:
                </span>{" "}
                <span className="font-mono text-[11px] text-foreground">
                  {grant.id}
                </span>
              </div>
              <div className="text-muted-foreground">
                <span className="font-medium text-muted-foreground">
                  Grantee User ID:
                </span>{" "}
                <span className="font-mono text-[11px] text-foreground">
                  {grant.user_id}
                </span>
              </div>
              <div className="text-muted-foreground">
                <span className="font-medium text-muted-foreground">
                  Scope Type:
                </span>{" "}
                <span className="font-semibold text-foreground capitalize">
                  {grant.scope_type}
                </span>
              </div>
              {grant.scope_id && (
                <div className="text-muted-foreground">
                  <span className="font-medium text-muted-foreground">
                    Scope Target ID:
                  </span>{" "}
                  <span className="font-mono text-[11px] text-foreground">
                    {grant.scope_id}
                  </span>
                </div>
              )}
              <div className="text-muted-foreground">
                <span className="font-medium text-muted-foreground">
                  Created:
                </span>{" "}
                <span>{formatDate(grant.created_at)}</span>
              </div>
            </div>

            {/* Request Details */}
            <div className="space-y-2">
              <h4 className="font-semibold text-foreground">
                Request Information
              </h4>
              <div className="text-muted-foreground">
                <span className="font-medium text-muted-foreground">
                  Requested By:
                </span>{" "}
                <span>
                  {grant.requester?.full_name ?? (
                    <span className="font-mono">
                      {grant.requested_by.slice(0, 8)}...
                    </span>
                  )}
                </span>
              </div>
              <div className="text-muted-foreground">
                <span className="font-medium text-muted-foreground">
                  Active From:
                </span>{" "}
                <span>{formatDate(grant.valid_from)}</span>
              </div>
              <div className="text-muted-foreground">
                <span className="font-medium text-muted-foreground">
                  Validity:
                </span>{" "}
                <span>
                  {formatDate(grant.valid_until)}{" "}
                  {grant.valid_until && (
                    <span className="font-medium text-foreground">
                      ({expiryInfo.text})
                    </span>
                  )}
                </span>
              </div>
              <div className="text-muted-foreground">
                <span className="font-medium text-muted-foreground">
                  Request Reason:
                </span>
                <p className="mt-0.5 rounded bg-muted p-2 text-foreground italic">
                  &quot;{grant.reason}&quot;
                </p>
              </div>
            </div>

            {/* Decision / Revocation Trail */}
            <div className="space-y-2">
              <h4 className="font-semibold text-foreground">
                Audit & Decision Trail
              </h4>
              {grant.decided_at ? (
                <div className="rounded border border-border bg-muted p-2 text-foreground">
                  <div className="flex items-center gap-1 font-medium text-foreground">
                    {grant.status === "active" || grant.status === "revoked" ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <XCircle className="h-3.5 w-3.5 text-rose-600" />
                    )}
                    <span>
                      Decided by: {grant.decider?.full_name ?? "Governance"}
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] text-muted-foreground">
                    {formatDate(grant.decided_at)}
                  </div>
                  {grant.decision_reason && (
                    <p className="mt-1 text-[11px] text-foreground italic">
                      &quot;{grant.decision_reason}&quot;
                    </p>
                  )}
                </div>
              ) : (
                <div className="text-muted-foreground italic">
                  Awaiting governance decision
                </div>
              )}

              {grant.status === "revoked" && (
                <div className="mt-2 rounded border border-rose-100 bg-rose-50/50 p-2 text-rose-900">
                  <div className="flex items-center gap-1 font-medium">
                    <ShieldOff className="h-3.5 w-3.5 text-rose-600" />
                    <span>
                      Revoked by:{" "}
                      {grant.revoker?.full_name ?? "Governance/Admin"}
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] text-rose-700">
                    {formatDate(grant.revoked_at)}
                  </div>
                  {grant.revoke_reason && (
                    <p className="mt-1 text-[11px] italic">
                      &quot;{grant.revoke_reason}&quot;
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
