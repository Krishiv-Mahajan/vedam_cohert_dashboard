import React from "react";
import { CheckCircle2, XCircle, AlertCircle, Clock } from "lucide-react";
import type { ApprovalDecisionItem } from "../types/approvals";

interface ApprovalHistoryListProps {
  decisions: ApprovalDecisionItem[];
}

export function ApprovalHistoryList({ decisions }: ApprovalHistoryListProps) {
  if (!decisions || decisions.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
        <Clock className="mx-auto mb-2 h-5 w-5 opacity-50" />
        No decisions recorded yet. This request is awaiting initial review.
      </div>
    );
  }

  const getDecisionIcon = (decision: string) => {
    switch (decision) {
      case "approved":
        return <CheckCircle2 className="h-5 w-5 text-emerald-500" />;
      case "declined":
        return <XCircle className="h-5 w-5 text-destructive" />;
      case "changes_requested":
        return <AlertCircle className="h-5 w-5 text-amber-500" />;
      default:
        return <Clock className="h-5 w-5 text-muted-foreground" />;
    }
  };

  const getDecisionBadge = (decision: string) => {
    switch (decision) {
      case "approved":
        return (
          <span className="inline-flex items-center rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
            Approved
          </span>
        );
      case "declined":
        return (
          <span className="inline-flex items-center rounded-full bg-destructive/10 px-2.5 py-0.5 text-xs font-semibold text-destructive">
            Declined
          </span>
        );
      case "changes_requested":
        return (
          <span className="inline-flex items-center rounded-full bg-amber-500/10 px-2.5 py-0.5 text-xs font-semibold text-amber-600 dark:text-amber-400">
            Changes Requested
          </span>
        );
      default:
        return null;
    }
  };

  return (
    <div className="flow-root">
      <ul className="-mb-8">
        {decisions.map((decision, idx) => (
          <li key={decision.id || idx}>
            <div className="relative pb-8">
              {idx !== decisions.length - 1 ? (
                <span
                  className="absolute top-4 left-4 -ml-px h-full w-0.5 bg-border"
                  aria-hidden="true"
                />
              ) : null}
              <div className="relative flex space-x-3">
                <div>{getDecisionIcon(decision.decision)}</div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span className="font-medium text-foreground">
                      {decision.decider_name || "Authorized Approver"}
                    </span>
                    <time dateTime={decision.created_at}>
                      {new Date(decision.created_at).toLocaleString()}
                    </time>
                  </div>
                  <div className="mt-1 flex items-center gap-2">
                    {getDecisionBadge(decision.decision)}
                    <span className="text-xs text-muted-foreground">
                      Reviewed Version {decision.request_version}
                    </span>
                  </div>
                  <blockquote className="mt-2 rounded border-l-2 border-primary/50 bg-muted/40 p-3 text-xs whitespace-pre-wrap text-muted-foreground">
                    {decision.reason}
                  </blockquote>
                </div>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
