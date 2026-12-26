"use client";

import React from "react";
import Link from "next/link";
import {
  X,
  ShieldCheck,
  User,
  Scale,
  ExternalLink,
  Layers,
  Clock,
} from "lucide-react";
import type {
  AuditEventItem,
  SourceDecisionInfo,
  LinkedCorrectionInfo,
} from "../types/audit";
import { formatActionBadge, resolveEntityLink } from "../utils/audit-sanitizer";

interface AuditEventDetailDialogProps {
  event: AuditEventItem | null;
  sourceDecision?: SourceDecisionInfo | null;
  linkedCorrection?: LinkedCorrectionInfo | null;
  isOpen: boolean;
  onClose: () => void;
}

export function AuditEventDetailDialog({
  event,
  sourceDecision,
  linkedCorrection,
  isOpen,
  onClose,
}: AuditEventDetailDialogProps) {
  if (!isOpen || !event) return null;

  const actionStyle = formatActionBadge(event.action);
  const entityLink = resolveEntityLink(event.entityTable, event.entityId);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <div className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-border bg-card p-6 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-purple-50 p-2 text-purple-700">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-foreground">
                  Audit Event #{event.id}
                </h3>
                <span
                  className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${actionStyle.badgeClasses}`}
                >
                  {actionStyle.label}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-zinc-400">
                Action:{" "}
                <span className="font-mono text-muted-foreground">
                  {event.action}
                </span>
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-muted-foreground"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="mt-5 space-y-5">
          {/* Reason Callout */}
          {event.reason && (
            <div className="rounded-xl border border-purple-100 bg-purple-50/60 p-4">
              <span className="block text-[11px] font-semibold text-purple-900 uppercase">
                Audit Reason &amp; Justification
              </span>
              <p className="mt-1 text-xs text-purple-950">{event.reason}</p>
            </div>
          )}

          {/* Primary Metadata Grid */}
          <div className="grid grid-cols-1 gap-4 rounded-xl border border-zinc-100 bg-muted/80 p-4 sm:grid-cols-2">
            <div>
              <span className="block text-[11px] font-semibold text-zinc-400 uppercase">
                Occurred At (UTC)
              </span>
              <div className="mt-1 flex items-center gap-1.5 text-xs font-medium text-zinc-800">
                <Clock className="h-3.5 w-3.5 text-zinc-400" />
                <span>{new Date(event.occurredAt).toUTCString()}</span>
              </div>
            </div>

            <div>
              <span className="block text-[11px] font-semibold text-zinc-400 uppercase">
                Actor &amp; Authority Role
              </span>
              <div className="mt-1 flex items-center gap-1.5 text-xs font-medium text-zinc-800">
                <User className="h-3.5 w-3.5 text-zinc-400" />
                <span>{event.actorName ?? "System"}</span>
                <span className="py-0.2 rounded-sm bg-zinc-200 px-1.5 text-[10px] text-zinc-700">
                  {event.actorRole}
                </span>
              </div>
            </div>

            <div>
              <span className="block text-[11px] font-semibold text-zinc-400 uppercase">
                Target Entity
              </span>
              <div className="mt-1 flex items-center gap-2 text-xs font-medium text-zinc-800">
                <span className="font-mono text-purple-700">
                  {event.entityTable}
                </span>
                {event.entityKey && (
                  <span className="font-mono text-muted-foreground">
                    ({event.entityKey})
                  </span>
                )}
                {entityLink && (
                  <Link
                    href={entityLink}
                    className="inline-flex items-center gap-0.5 text-purple-600 hover:text-purple-800 hover:underline"
                  >
                    <span>View</span>
                    <ExternalLink className="h-3 w-3" />
                  </Link>
                )}
              </div>
              {event.entityId && (
                <span className="font-mono text-[10px] text-zinc-400">
                  ID: {event.entityId}
                </span>
              )}
            </div>

            <div>
              <span className="block text-[11px] font-semibold text-zinc-400 uppercase">
                Scope / Cohort
              </span>
              <div className="mt-1 flex items-center gap-1.5 text-xs font-medium text-zinc-800">
                <Layers className="h-3.5 w-3.5 text-zinc-400" />
                <span>
                  {event.cohortCode
                    ? `${event.cohortCode} — ${event.cohortName}`
                    : "Global Scope"}
                </span>
              </div>
            </div>
          </div>

          {/* Policy Version Context */}
          {(event.policyVersionId || event.policyVersionNumber) && (
            <div className="flex items-center justify-between rounded-xl border border-border bg-card p-3.5 shadow-card">
              <div className="flex items-center gap-2">
                <Scale className="h-4 w-4 text-purple-600" />
                <span className="text-xs font-semibold text-zinc-800">
                  Governed under Policy Version:
                </span>
                <span className="rounded-md bg-purple-50 px-2 py-0.5 text-xs font-bold text-purple-700">
                  v{event.policyVersionNumber ?? "1"}
                </span>
              </div>
              {event.policyVersionId && (
                <Link
                  href={`/settings/policies/${event.policyVersionId}`}
                  className="inline-flex items-center gap-1 text-xs font-medium text-purple-700 hover:underline"
                >
                  <span>Inspect Policy</span>
                  <ExternalLink className="h-3 w-3" />
                </Link>
              )}
            </div>
          )}

          {/* Source Decision Linkage */}
          {sourceDecision && (
            <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-blue-900 uppercase">
                  Source Decision Provenance
                </span>
                <span className="rounded-md bg-blue-100 px-2 py-0.5 text-[10px] font-semibold text-blue-800">
                  Status: {sourceDecision.status}
                </span>
              </div>
              <div className="mt-2 text-xs text-blue-950">
                <div>
                  Source ID:{" "}
                  <span className="font-mono">{sourceDecision.id}</span>
                </div>
                {sourceDecision.decidedAt && (
                  <div className="mt-0.5 text-blue-700">
                    Decided: {new Date(sourceDecision.decidedAt).toUTCString()}
                  </div>
                )}
                {sourceDecision.reason && (
                  <div className="mt-1 font-medium text-blue-900">
                    Decision Note: {sourceDecision.reason}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Linked Correction / Reversal Provenance */}
          {linkedCorrection && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-amber-900 uppercase">
                  Linked Correction &amp; Reversal Record
                </span>
                <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                  Type: {linkedCorrection.type}
                </span>
              </div>
              <p className="mt-1 text-xs text-amber-950">
                Financial and inventory ledgers are append-only. Linked
                corrections reverse or supersede prior state without destructive
                rewrite.
              </p>
              {linkedCorrection.originalId && (
                <div className="mt-2 font-mono text-[11px] text-amber-800">
                  Target Linked ID: {linkedCorrection.originalId}
                </div>
              )}
            </div>
          )}

          {/* Sanitized Event Metadata */}
          <div>
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-muted-foreground uppercase">
                Event Payload &amp; Column Changes (Sanitized)
              </span>
              <span className="text-[10px] text-zinc-400">
                Secrets &amp; credentials redacted
              </span>
            </div>
            <pre className="mt-2 max-h-48 overflow-y-auto rounded-xl border border-border bg-zinc-900 p-3 font-mono text-xs text-zinc-100">
              {JSON.stringify(event.metadata, null, 2)}
            </pre>
          </div>
        </div>

        {/* Footer */}
        <div className="mt-6 flex justify-end border-t border-zinc-100 pt-4">
          <button
            onClick={onClose}
            className="rounded-lg border border-border bg-card px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-muted"
          >
            Close Details
          </button>
        </div>
      </div>
    </div>
  );
}
