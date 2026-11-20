"use client";

import React, { useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Shield,
  Calendar,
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

export function RoleGrantCard({
  grant,
  currentUserId,
  isGovernance,
  isPlatformAdmin,
  onDecide,
  onRevoke,
}: RoleGrantCardProps) {
  const [isExpanded, setIsExpanded] = useState(false);

  const isGrantee = currentUserId === grant.user_id;
  const isRequester = currentUserId === grant.requested_by;

  // Separation of duties and role checks:
  // 1. Only governance can decide, and caller cannot be grantee or requester
  const canDecide = isGovernance && !isGrantee && !isRequester;

  // 2. Only governance or platform admin can revoke, and caller cannot be grantee
  const isGovOrAdmin = isGovernance || isPlatformAdmin;
  const canRevoke = isGovOrAdmin && !isGrantee;

  const granteeName =
    grant.grantee?.full_name || grant.grantee?.display_name || "Unknown Member";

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
    <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-2xs transition-all hover:border-gray-300">
      {/* Top summary row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-purple-50 text-purple-700 ring-1 ring-purple-600/20">
            <Shield className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-gray-900">{granteeName}</span>
              <span className="text-gray-300">•</span>
              <span className="rounded bg-purple-50 px-2 py-0.5 font-mono text-xs font-semibold text-purple-900">
                {grant.role}
              </span>
              {grant.is_senior && (
                <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 ring-1 ring-amber-600/20">
                  Senior
                </span>
              )}
              <RoleGrantStatusBadge
                status={grant.status}
                isExpired={grant.isExpired}
              />
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500">
              <span className="flex items-center gap-1">
                <span className="font-medium text-gray-600">Scope:</span>{" "}
                <span className="capitalize">{grant.scope_type}</span>
                {grant.scope_id && (
                  <span className="font-mono text-[10px] text-gray-400">
                    ({grant.scope_id.slice(0, 8)}...)
                  </span>
                )}
              </span>
              <span className="flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5 text-gray-400" />
                <span>Expires: {formatDate(grant.valid_until)}</span>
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
                <span className="text-[11px] text-gray-400 italic">
                  {isGrantee
                    ? "Grantee recusal"
                    : isRequester
                      ? "Requester recusal"
                      : "Governance only"}
                </span>
              )}
            </>
          )}

          {grant.status === "active" && !grant.isExpired && (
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
                <span className="text-[11px] text-gray-400 italic">
                  {isGrantee ? "Self-revocation forbidden" : "Gov/Admin only"}
                </span>
              )}
            </>
          )}

          <button
            type="button"
            onClick={() => setIsExpanded(!isExpanded)}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-50 hover:text-gray-700"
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
        <div className="mt-4 border-t border-gray-100 pt-4 text-xs">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {/* Metadata Section */}
            <div className="space-y-2">
              <h4 className="font-semibold text-gray-700">Grant Identifiers</h4>
              <div className="text-gray-600">
                <span className="font-medium text-gray-500">Grant ID:</span>{" "}
                <span className="font-mono text-[11px] text-gray-800">
                  {grant.id}
                </span>
              </div>
              <div className="text-gray-600">
                <span className="font-medium text-gray-500">
                  Grantee User ID:
                </span>{" "}
                <span className="font-mono text-[11px] text-gray-800">
                  {grant.user_id}
                </span>
              </div>
              {grant.scope_id && (
                <div className="text-gray-600">
                  <span className="font-medium text-gray-500">
                    Scope Target ID:
                  </span>{" "}
                  <span className="font-mono text-[11px] text-gray-800">
                    {grant.scope_id}
                  </span>
                </div>
              )}
              <div className="text-gray-600">
                <span className="font-medium text-gray-500">Created:</span>{" "}
                <span>{formatDate(grant.created_at)}</span>
              </div>
            </div>

            {/* Request Details */}
            <div className="space-y-2">
              <h4 className="font-semibold text-gray-700">
                Request Information
              </h4>
              <div className="text-gray-600">
                <span className="font-medium text-gray-500">Requested By:</span>{" "}
                <span>
                  {grant.requester?.full_name ?? (
                    <span className="font-mono">
                      {grant.requested_by.slice(0, 8)}...
                    </span>
                  )}
                </span>
              </div>
              <div className="text-gray-600">
                <span className="font-medium text-gray-500">Active From:</span>{" "}
                <span>{formatDate(grant.valid_from)}</span>
              </div>
              <div className="text-gray-600">
                <span className="font-medium text-gray-500">
                  Request Reason:
                </span>
                <p className="mt-0.5 rounded bg-gray-50 p-2 text-gray-800 italic">
                  &quot;{grant.reason}&quot;
                </p>
              </div>
            </div>

            {/* Decision / Revocation Trail */}
            <div className="space-y-2">
              <h4 className="font-semibold text-gray-700">
                Audit & Decision Trail
              </h4>
              {grant.decided_at ? (
                <div className="rounded border border-gray-100 bg-gray-50 p-2 text-gray-700">
                  <div className="flex items-center gap-1 font-medium text-gray-900">
                    {grant.status === "active" || grant.status === "revoked" ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <XCircle className="h-3.5 w-3.5 text-rose-600" />
                    )}
                    <span>
                      Decided by: {grant.decider?.full_name ?? "Governance"}
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] text-gray-500">
                    {formatDate(grant.decided_at)}
                  </div>
                  {grant.decision_reason && (
                    <p className="mt-1 text-[11px] text-gray-800 italic">
                      &quot;{grant.decision_reason}&quot;
                    </p>
                  )}
                </div>
              ) : (
                <div className="text-gray-500 italic">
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
