"use client";

import React, { useState, useTransition } from "react";
import {
  AlertTriangle,
  AlertCircle,
  Loader2,
  X,
  ShieldOff,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { revokeRoleGrant } from "../actions/revoke-role-grant";
import type { RoleGrantItem } from "../types/roles";

interface RevokeRoleGrantDialogProps {
  grant: RoleGrantItem;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  currentUserId?: string;
  isGovOrAdmin?: boolean;
}

export function RevokeRoleGrantDialog({
  grant,
  isOpen,
  onClose,
  onSuccess,
  currentUserId,
  isGovOrAdmin,
}: RevokeRoleGrantDialogProps) {
  const [isPending, startTransition] = useTransition();
  const [reason, setReason] = useState<string>("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  const isGrantee = Boolean(currentUserId && currentUserId === grant.user_id);
  const isUnauthorized = isGovOrAdmin === false;
  const cannotRevoke = isGrantee || isUnauthorized;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cannotRevoke) return;
    setErrorMessage(null);

    const trimmed = reason.trim();
    if (!trimmed) {
      setErrorMessage("Please enter a revocation reason.");
      return;
    }

    startTransition(async () => {
      const result = await revokeRoleGrant({
        grantId: grant.id,
        reason: trimmed,
      });

      if (!result.success) {
        setErrorMessage(
          result.error ?? "Failed to revoke role grant. Please try again.",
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
          <div className="flex items-center gap-2 text-rose-700">
            <ShieldOff className="h-5 w-5" />
            <h3 className="text-base font-semibold text-foreground">
              Revoke Role Grant
            </h3>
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

        {/* Separation of Duties Warning */}
        {isGrantee && (
          <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div>
              <span className="font-semibold">
                Separation of Duties Recusal (F31):
              </span>{" "}
              You cannot revoke your own active role grant. Operating rules
              mandate that self-revocations must be processed by another
              authorized governance officer or administrator.
            </div>
          </div>
        )}

        {/* Warning Banner */}
        {!isGrantee && (
          <div className="text-amber-850 mt-4 flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div>
              <span className="font-semibold">Security Warning:</span> Revoking
              this grant immediately terminates all permissions associated with
              this role and scope across both interactive sessions and
              background tasks.
            </div>
          </div>
        )}

        {/* Target Grant Details */}
        <div className="mt-3 rounded-lg bg-muted p-3 text-xs text-foreground">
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
                Grant ID:
              </span>{" "}
              <span className="font-mono text-[10px] text-muted-foreground">
                {grant.id.slice(0, 8)}...
              </span>
            </div>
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
          <div>
            <label
              htmlFor="revoke-reason"
              className="block text-xs font-medium text-foreground"
            >
              Revocation Reason <span className="text-red-500">*</span>
            </label>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Please document why this role grant is being revoked. This is
              recorded in the permanent audit trail.
            </p>
            <textarea
              id="revoke-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              disabled={isPending || cannotRevoke}
              maxLength={1000}
              rows={3}
              placeholder={
                cannotRevoke
                  ? "Revocation disabled due to self-revocation policy."
                  : "e.g. Term ended, staff member rotated off this pod, or separation of duties conflict arose."
              }
              className="mt-1.5 w-full rounded-lg border border-border p-2.5 text-xs text-foreground placeholder-gray-400 focus:border-rose-600 focus:ring-1 focus:ring-rose-600 disabled:cursor-not-allowed disabled:opacity-50"
            />
            <div className="mt-1 text-right text-[10px] text-muted-foreground">
              {reason.length}/1,000 characters
            </div>
          </div>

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
              disabled={isPending || cannotRevoke || !reason.trim()}
              className="bg-rose-600 text-white hover:bg-rose-700 disabled:opacity-50"
            >
              {isPending ? (
                <>
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  Revoking Grant...
                </>
              ) : cannotRevoke ? (
                "Self-Revocation Blocked"
              ) : (
                "Confirm Immediate Revocation"
              )}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
