"use client";

import React, { useState, useTransition } from "react";
import {
  CheckCircle2,
  XCircle,
  AlertCircle,
  AlertTriangle,
  Loader2,
  X,
  ShieldAlert,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { decideRoleGrant } from "../actions/decide-role-grant";
import type { RoleGrantItem } from "../types/roles";

interface DecideRoleGrantDialogProps {
  grant: RoleGrantItem;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  currentUserId?: string;
  isGovernance?: boolean;
}

export function DecideRoleGrantDialog({
  grant,
  isOpen,
  onClose,
  onSuccess,
  currentUserId,
  isGovernance,
}: DecideRoleGrantDialogProps) {
  const [isPending, startTransition] = useTransition();
  const [approve, setApprove] = useState<boolean>(true);
  const [reason, setReason] = useState<string>("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  const isGrantee = Boolean(currentUserId && currentUserId === grant.user_id);
  const isRequester = Boolean(
    currentUserId && currentUserId === grant.requested_by,
  );
  const isConflicted = isGrantee || isRequester;
  const isUnauthorized = isGovernance === false;
  const cannotDecide = isConflicted || isUnauthorized;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cannotDecide) return;
    setErrorMessage(null);

    const trimmed = reason.trim();
    if (!trimmed) {
      setErrorMessage("Please enter a decision reason.");
      return;
    }

    startTransition(async () => {
      const result = await decideRoleGrant({
        grantId: grant.id,
        approve,
        reason: trimmed,
      });

      if (!result.success) {
        setErrorMessage(
          result.error ?? "Failed to record decision. Please try again.",
        );
      } else {
        setReason("");
        onSuccess();
        onClose();
      }
    });
  };

  const granteeName =
    grant.grantee?.full_name || grant.grantee?.display_name || "Unknown Member";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-xl border border-border bg-card p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-border pb-4">
          <div>
            <h3 className="text-base font-semibold text-foreground">
              Decide Role Grant Request
            </h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Review and record an independent governance decision.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            className="rounded-lg p-1 text-muted-foreground hover:bg-gray-100 hover:text-muted-foreground disabled:opacity-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Separation of Duties & Conflict Notice */}
        {isConflicted && (
          <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div>
              <span className="font-semibold">
                Separation of Duties Recusal (F31):
              </span>{" "}
              You are the {isGrantee ? "grantee" : "requester"} of this role
              grant request. Under PRD separation-of-duties rules, neither the
              grantee nor the requester may decide a grant. An independent
              governance officer must decide this request.
            </div>
          </div>
        )}

        {/* Governance Authority Check */}
        {!isConflicted && isUnauthorized && (
          <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <div>
              <span className="font-semibold">Authority Required:</span> Only
              members with an active global governance grant can decide role
              assignments. Platform administrators receive no implicit decision
              authority.
            </div>
          </div>
        )}

        {/* Request Summary */}
        <div className="mt-4 rounded-lg bg-muted p-3 text-xs text-foreground">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <span className="font-medium text-muted-foreground">
                Grantee:
              </span>{" "}
              <span className="font-semibold text-foreground">
                {granteeName}
              </span>
            </div>
            <div>
              <span className="font-medium text-muted-foreground">Role:</span>{" "}
              <span className="font-semibold text-purple-900">
                {grant.role}
              </span>
              {grant.is_senior && (
                <span className="ml-1 text-xs font-medium text-amber-700">
                  (Senior)
                </span>
              )}
            </div>
            <div>
              <span className="font-medium text-muted-foreground">Scope:</span>{" "}
              <span className="capitalize">{grant.scope_type}</span>
              {grant.scope_id && (
                <span className="ml-1 font-mono text-[10px] text-muted-foreground">
                  ({grant.scope_id.slice(0, 8)}...)
                </span>
              )}
            </div>
            <div>
              <span className="font-medium text-muted-foreground">
                Requested By:
              </span>{" "}
              <span>{grant.requester?.full_name ?? "Governance/Admin"}</span>
            </div>
          </div>
          <div className="mt-2 border-t border-border pt-2">
            <span className="font-medium text-muted-foreground">
              Request Reason:
            </span>
            <p className="mt-0.5 text-foreground italic">
              &quot;{grant.reason}&quot;
            </p>
          </div>
        </div>

        {/* Error Banner */}
        {errorMessage && (
          <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <p>{errorMessage}</p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {/* Approve / Reject Choice */}
          <div>
            <label className="block text-xs font-medium text-foreground">
              Decision Outcome
            </label>
            <div className="mt-1.5 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setApprove(true)}
                disabled={isPending || cannotDecide}
                className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                  approve
                    ? "border-emerald-600 bg-emerald-50 text-emerald-800 ring-2 ring-emerald-600/20"
                    : "border-border bg-card text-foreground hover:bg-muted"
                } disabled:cursor-not-allowed disabled:opacity-50`}
              >
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                Approve Grant
              </button>
              <button
                type="button"
                onClick={() => setApprove(false)}
                disabled={isPending || cannotDecide}
                className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                  !approve
                    ? "border-rose-600 bg-rose-50 text-rose-800 ring-2 ring-rose-600/20"
                    : "border-border bg-card text-foreground hover:bg-muted"
                } disabled:cursor-not-allowed disabled:opacity-50`}
              >
                <XCircle className="h-4 w-4 text-rose-600" />
                Reject Request
              </button>
            </div>
          </div>

          {/* Reason Textarea */}
          <div>
            <label
              htmlFor="decide-reason"
              className="block text-xs font-medium text-foreground"
            >
              Decision Reason <span className="text-red-500">*</span>
            </label>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              This reason will be recorded immutably in the role grant audit
              log.
            </p>
            <textarea
              id="decide-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              disabled={isPending || cannotDecide}
              maxLength={1000}
              rows={3}
              placeholder={
                cannotDecide
                  ? "Decision disabled due to recusal or role restrictions."
                  : approve
                    ? "e.g. Approved following review of credentials and cohort needs."
                    : "e.g. Declined due to unmitigated conflict of interest."
              }
              className="mt-1.5 w-full rounded-lg border border-border p-2.5 text-xs text-foreground placeholder-gray-400 focus:border-purple-600 focus:ring-1 focus:ring-purple-600 disabled:cursor-not-allowed disabled:opacity-50"
            />
            <div className="mt-1 text-right text-[10px] text-muted-foreground">
              {reason.length}/1,000 characters
            </div>
          </div>

          {/* Dialog Actions */}
          <div className="flex items-center justify-end gap-2.5 border-t border-border pt-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onClose}
              disabled={isPending}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={isPending || cannotDecide || !reason.trim()}
              className={
                approve
                  ? "bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
                  : "bg-rose-600 text-white hover:bg-rose-700 disabled:opacity-50"
              }
            >
              {isPending ? (
                <>
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  Recording Decision...
                </>
              ) : cannotDecide ? (
                "Recusal Enforced"
              ) : approve ? (
                "Confirm Approval"
              ) : (
                "Confirm Rejection"
              )}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
