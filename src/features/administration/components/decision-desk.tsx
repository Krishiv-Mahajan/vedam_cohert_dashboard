"use client";

import Link from "next/link";
import React, { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  XCircle,
  AlertCircle,
  ShieldAlert,
  Loader2,
  Undo2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { decideApproval } from "../actions/decide-approval";
import { withdrawApproval } from "../actions/withdraw-approval";
import { ReviseApprovalDialog } from "./revise-approval-dialog";
import type {
  ApprovalDecisionValue,
  ApprovalRequestDetail,
} from "../types/approvals";

interface DecisionDeskProps {
  request: ApprovalRequestDetail;
}

export function DecisionDesk({ request }: DecisionDeskProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  // Decision state
  const [decision, setDecision] = useState<ApprovalDecisionValue>("approved");
  const [reason, setReason] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Withdrawal state
  const [isWithdrawing, setIsWithdrawing] = useState(false);
  const [withdrawalReason, setWithdrawalReason] = useState("");

  const handleDecisionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!reason.trim()) {
      setErrorMessage("Please provide a decision reason.");
      return;
    }

    startTransition(async () => {
      const result = await decideApproval({
        requestId: request.id,
        requestVersion: request.request_version,
        decision,
        reason,
      });

      if (!result.success) {
        setErrorMessage(result.error ?? "Failed to record decision.");
      } else {
        setSuccessMessage("Decision successfully recorded.");
        setReason("");
        router.refresh();
      }
    });
  };

  const handleWithdrawalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!withdrawalReason.trim()) {
      setErrorMessage("Please provide a reason for withdrawal.");
      return;
    }

    startTransition(async () => {
      const result = await withdrawApproval({
        requestId: request.id,
        reason: withdrawalReason,
      });

      if (!result.success) {
        setErrorMessage(result.error ?? "Failed to withdraw request.");
      } else {
        setSuccessMessage("Request successfully withdrawn.");
        setIsWithdrawing(false);
        setWithdrawalReason("");
        router.refresh();
      }
    });
  };

  return (
    <div className="rounded-xl border border-border bg-card p-6 shadow-sm">
      <div className="flex items-center justify-between border-b border-border pb-4">
        <div>
          <h2 className="text-base font-semibold text-foreground">
            Decision Desk
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Evaluating Version {request.request_version} • Status:{" "}
            <span className="font-medium capitalize">{request.status}</span>
          </p>
        </div>

        {request.canWithdraw && !isWithdrawing && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsWithdrawing(true)}
            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
          >
            <Undo2 className="mr-1.5 h-4 w-4" />
            Withdraw Request
          </Button>
        )}
      </div>

      {errorMessage && (
        <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-destructive/20 bg-destructive/10 p-3 text-xs text-destructive">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div className="flex-1">
            <p className="font-semibold">Action Failed</p>
            <p className="mt-0.5">{errorMessage}</p>
          </div>
        </div>
      )}

      {successMessage && (
        <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-emerald-500/20 bg-emerald-500/10 p-3 text-xs text-emerald-600 dark:text-emerald-400">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <div className="flex-1">
            <p className="font-semibold">Success</p>
            <p className="mt-0.5">{successMessage}</p>
          </div>
        </div>
      )}

      {/* Mode A: Withdrawal form */}
      {isWithdrawing && (
        <form onSubmit={handleWithdrawalSubmit} className="mt-4 space-y-3">
          <div className="rounded-lg border border-border bg-muted/30 p-3">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <Undo2 className="h-4 w-4 text-destructive" />
              Confirm Withdrawal
            </h3>
            <p className="mt-1 text-xs text-muted-foreground">
              Withdrawing will cancel this request permanently. A private audit
              event will be recorded.
            </p>

            <div className="mt-3">
              <label
                htmlFor="withdrawalReason"
                className="mb-1 block text-xs font-medium text-foreground"
              >
                Withdrawal Reason <span className="text-destructive">*</span>
              </label>
              <textarea
                id="withdrawalReason"
                rows={3}
                value={withdrawalReason}
                onChange={(e) => setWithdrawalReason(e.target.value)}
                placeholder="Why is this request being withdrawn?"
                maxLength={1000}
                required
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:ring-2 focus:ring-primary/20 focus:outline-none"
              />
              <span className="text-[10px] text-muted-foreground">
                {withdrawalReason.length}/1,000 characters
              </span>
            </div>

            <div className="mt-3 flex gap-2">
              <Button
                type="submit"
                variant="destructive"
                size="sm"
                disabled={isPending}
              >
                {isPending ? (
                  <>
                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    Withdrawing...
                  </>
                ) : (
                  "Confirm Withdrawal"
                )}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setIsWithdrawing(false);
                  setWithdrawalReason("");
                }}
                disabled={isPending}
              >
                Cancel
              </Button>
            </div>
          </div>
        </form>
      )}

      {/* Mode B: Approver Decision Controls */}
      {request.canDecide && !isWithdrawing && (
        <form onSubmit={handleDecisionSubmit} className="mt-4 space-y-4">
          <div>
            <label className="mb-2 block text-xs font-medium text-foreground">
              Select Decision
            </label>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <button
                type="button"
                onClick={() => setDecision("approved")}
                className={`flex items-center justify-center gap-2 rounded-lg border p-3 text-xs font-medium transition-all ${
                  decision === "approved"
                    ? "border-emerald-500 bg-emerald-500/10 text-emerald-600 ring-2 ring-emerald-500/20 dark:text-emerald-400"
                    : "border-border text-muted-foreground hover:bg-muted/40"
                }`}
              >
                <CheckCircle2 className="h-4 w-4" />
                Approve
              </button>

              <button
                type="button"
                onClick={() => setDecision("changes_requested")}
                className={`flex items-center justify-center gap-2 rounded-lg border p-3 text-xs font-medium transition-all ${
                  decision === "changes_requested"
                    ? "border-amber-500 bg-amber-500/10 text-amber-600 ring-2 ring-amber-500/20 dark:text-amber-400"
                    : "border-border text-muted-foreground hover:bg-muted/40"
                }`}
              >
                <AlertCircle className="h-4 w-4" />
                Request Changes
              </button>

              <button
                type="button"
                onClick={() => setDecision("declined")}
                className={`flex items-center justify-center gap-2 rounded-lg border p-3 text-xs font-medium transition-all ${
                  decision === "declined"
                    ? "border-destructive bg-destructive/10 text-destructive ring-2 ring-destructive/20"
                    : "border-border text-muted-foreground hover:bg-muted/40"
                }`}
              >
                <XCircle className="h-4 w-4" />
                Decline
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="decisionReason"
              className="mb-1 block text-xs font-medium text-foreground"
            >
              Decision Reason & Evidence Notes{" "}
              <span className="text-destructive">*</span>
            </label>
            <textarea
              id="decisionReason"
              rows={4}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Explain the reason for this decision. Required by policy for all transitions."
              maxLength={5000}
              required
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:ring-2 focus:ring-primary/20 focus:outline-none"
            />
            <div className="mt-1 flex items-center justify-between">
              <span className="text-[10px] text-muted-foreground">
                Mandatory justification recorded in append-only audit trail
              </span>
              <span className="text-[10px] text-muted-foreground">
                {reason.length}/5,000 characters
              </span>
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <Button type="submit" size="sm" disabled={isPending}>
              {isPending ? (
                <>
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  Recording Decision...
                </>
              ) : (
                `Confirm ${
                  decision === "approved"
                    ? "Approval"
                    : decision === "declined"
                      ? "Decline"
                      : "Changes Request"
                }`
              )}
            </Button>
          </div>
        </form>
      )}

      {/* Mode C: Requester Separation of Duties Recusal Banner */}
      {request.isRequester && request.status === "submitted" && (
        <div className="mt-4 flex items-start gap-3 rounded-lg border border-border bg-muted/40 p-4 text-xs text-muted-foreground">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          <div>
            <p className="font-semibold text-foreground">
              Separation of Duties Recusal
            </p>
            <p className="mt-0.5">
              You are the requester of this operational submission. Under
              programme governance policies, requesters must recuse from
              deciding their own requests. An independent approver with role{" "}
              <span className="font-mono font-medium text-foreground">
                {request.approver_role}
              </span>{" "}
              must review and resolve it.
            </p>
          </div>
        </div>
      )}

      {/* Mode C2: Requester Revision Allowed on Changes Requested */}
      {request.isRequester && request.status === "changes_requested" && (
        <div className="mt-4 flex flex-col gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 text-xs sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <p className="font-semibold text-amber-800 dark:text-amber-300">
              Changes Requested by Reviewer
            </p>
            <p className="text-muted-foreground">
              {request.procurementRevisionHref
                ? request.kind === "commitment"
                  ? "Review the feedback, then request fresh commitment signoff in Procurement."
                  : "Review the feedback, then revise and resubmit the linked proposal in Procurement."
                : `Review the feedback below and submit an updated revision. Submitting increments the request to version ${request.request_version + 1}.`}
            </p>
          </div>
          <div className="shrink-0">
            {request.procurementRevisionHref ? (
              <Button asChild variant="outline" size="sm">
                <Link href={request.procurementRevisionHref}>
                  Revise in Procurement
                </Link>
              </Button>
            ) : (
              <ReviseApprovalDialog request={request} />
            )}
          </div>
        </div>
      )}

      {/* Mode C3: Non-requester Awaiting Revision */}
      {!request.isRequester && request.status === "changes_requested" && (
        <div className="mt-4 rounded-lg border border-amber-500/20 bg-amber-500/5 p-4 text-xs text-muted-foreground">
          <p className="font-semibold text-amber-800 dark:text-amber-300">
            Awaiting Requester Revision
          </p>
          <p className="mt-0.5">
            Changes were requested on this proposal. The requester has been
            notified to provide an updated revision. Decisions are paused until
            version {request.request_version + 1} is submitted.
          </p>
        </div>
      )}

      {/* Mode D: Decided Request Notice */}
      {!["submitted", "changes_requested"].includes(request.status) && (
        <div className="mt-4 rounded-lg border border-border bg-muted/20 p-4 text-center text-xs text-muted-foreground">
          This approval request has been resolved as{" "}
          <span className="font-semibold text-foreground capitalize">
            {request.status}
          </span>
          . Decided approval records are append-only and immutable.
        </div>
      )}

      {/* Mode E: Unauthorized Approver Notice */}
      {!request.canDecide &&
        !request.isRequester &&
        request.status === "submitted" && (
          <div className="mt-4 rounded-lg border border-border bg-muted/30 p-4 text-xs text-muted-foreground">
            <p className="font-semibold text-foreground">
              Viewing in Read-Only Mode
            </p>
            <p className="mt-0.5">
              This request requires an active grant for role{" "}
              <span className="font-mono font-medium text-foreground">
                {request.approver_role}
              </span>
              {request.cohort_name ? ` in ${request.cohort_name}` : ""}. Your
              account does not hold decision authority for this scope.
            </p>
          </div>
        )}
    </div>
  );
}
