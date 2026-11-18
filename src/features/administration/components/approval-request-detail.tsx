import React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Calendar,
  Layers,
  Shield,
  User,
  Database as DbIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { JsonPayloadViewer } from "./json-payload-viewer";
import { ApprovalHistoryList } from "./approval-history-list";
import { DecisionDesk } from "./decision-desk";
import type { ApprovalRequestDetail } from "../types/approvals";

interface ApprovalRequestDetailViewProps {
  request: ApprovalRequestDetail;
}

export function ApprovalRequestDetailView({
  request,
}: ApprovalRequestDetailViewProps) {
  const getStatusBadge = (status: string) => {
    switch (status) {
      case "approved":
        return (
          <span className="inline-flex items-center rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
            Approved
          </span>
        );
      case "declined":
        return (
          <span className="inline-flex items-center rounded-full border border-destructive/20 bg-destructive/10 px-3 py-1 text-xs font-semibold text-destructive">
            Declined
          </span>
        );
      case "changes_requested":
        return (
          <span className="inline-flex items-center rounded-full border border-amber-500/20 bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-600 dark:text-amber-400">
            Changes Requested
          </span>
        );
      case "withdrawn":
        return (
          <span className="inline-flex items-center rounded-full border border-border bg-muted px-3 py-1 text-xs font-semibold text-muted-foreground">
            Withdrawn
          </span>
        );
      case "submitted":
      default:
        return (
          <span className="inline-flex items-center rounded-full border border-primary/20 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
            Submitted (Pending Review)
          </span>
        );
    }
  };

  const getKindLabel = (kind: string) => {
    return kind.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Back button and title bar */}
      <div className="flex items-center justify-between">
        <Link href="/approvals">
          <Button variant="ghost" size="sm" className="gap-1.5 text-xs">
            <ArrowLeft className="h-4 w-4" />
            Back to Approvals Inbox
          </Button>
        </Link>
        <div>{getStatusBadge(request.status)}</div>
      </div>

      {/* Main Request Header Card */}
      <div className="rounded-xl border border-border bg-card p-6 shadow-sm">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center rounded bg-secondary px-2 py-0.5 font-mono text-[11px] font-medium text-secondary-foreground">
                {getKindLabel(request.kind)}
              </span>
              <span className="font-mono text-xs text-muted-foreground">
                Version {request.request_version}
              </span>
            </div>
            <h1 className="text-xl font-bold tracking-tight text-foreground">
              {request.title}
            </h1>
            {request.summary && (
              <p className="pt-1 text-sm leading-relaxed text-muted-foreground">
                {request.summary}
              </p>
            )}
          </div>
        </div>

        {/* Metadata Grid */}
        <div className="mt-6 grid grid-cols-2 gap-4 border-t border-border pt-4 text-xs sm:grid-cols-4">
          <div>
            <span className="mb-1 flex items-center gap-1.5 text-muted-foreground">
              <User className="h-3.5 w-3.5" /> Requester
            </span>
            <span className="font-medium text-foreground">
              {request.requester_name || "Staff Member"}
            </span>
          </div>

          <div>
            <span className="mb-1 flex items-center gap-1.5 text-muted-foreground">
              <Shield className="h-3.5 w-3.5" /> Required Role
            </span>
            <span className="font-mono font-medium text-foreground">
              {request.approver_role}
            </span>
          </div>

          <div>
            <span className="mb-1 flex items-center gap-1.5 text-muted-foreground">
              <Layers className="h-3.5 w-3.5" /> Cohort Scope
            </span>
            <span className="font-medium text-foreground">
              {request.cohort_name || "Global Scope"}
            </span>
          </div>

          <div>
            <span className="mb-1 flex items-center gap-1.5 text-muted-foreground">
              <Calendar className="h-3.5 w-3.5" /> Submitted
            </span>
            <span className="text-foreground">
              {new Date(request.created_at).toLocaleDateString()}
            </span>
          </div>
        </div>

        {/* Subject Reference (if attached) */}
        {request.subject_table && request.subject_id && (
          <div className="mt-4 flex items-center gap-2 border-t border-border pt-3 text-xs text-muted-foreground">
            <DbIcon className="h-3.5 w-3.5 text-primary" />
            <span>Associated Record:</span>
            <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-foreground">
              {request.subject_table}#{request.subject_id.slice(0, 8)}...
            </span>
          </div>
        )}
      </div>

      {/* Decision Desk (W09) */}
      <DecisionDesk request={request} />

      {/* Structured Payload Viewer */}
      <JsonPayloadViewer payload={request.payload} />

      {/* Decision History Timeline */}
      <div className="rounded-xl border border-border bg-card p-6 shadow-sm">
        <h2 className="mb-4 text-base font-semibold text-foreground">
          Decision History & Audit Trail
        </h2>
        <ApprovalHistoryList decisions={request.decisions} />
      </div>
    </div>
  );
}
