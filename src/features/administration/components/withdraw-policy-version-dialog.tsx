"use client";

import React, { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Ban, X, AlertCircle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { withdrawPolicyVersion } from "../actions/withdraw-policy-version";
import type { PolicyVersionDetail } from "../types/policies";

interface WithdrawPolicyVersionDialogProps {
  isOpen: boolean;
  onClose: () => void;
  version: PolicyVersionDetail;
}

export function WithdrawPolicyVersionDialog({
  isOpen,
  onClose,
  version,
}: WithdrawPolicyVersionDialogProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [reason, setReason] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    startTransition(async () => {
      const result = await withdrawPolicyVersion({
        versionId: version.id,
        reason: reason.trim() || undefined,
      });

      if (!result.success) {
        setErrorMessage(result.error ?? "Failed to withdraw policy version.");
      } else {
        onClose();
        router.refresh();
      }
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="withdraw-policy-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-xs transition-opacity"
        onClick={() => !isPending && onClose()}
      />

      <div className="relative z-10 w-full max-w-lg rounded-2xl border border-border bg-card p-6 shadow-xl sm:p-8">
        <div className="flex items-center justify-between border-b border-border pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-rose-100 bg-rose-50 text-rose-700">
              <Ban className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="withdraw-policy-title"
                className="text-lg font-bold text-foreground"
              >
                Withdraw Policy Version v{version.version_number}
              </h2>
              <p className="text-xs text-muted-foreground">
                Irreversible cancellation of this draft version.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            className="rounded-lg p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label="Close dialog"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2.5 rounded-xl border border-destructive/20 bg-destructive/5 p-4 text-xs text-destructive"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="flex-1 font-medium">{errorMessage}</div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3.5 text-xs text-rose-800">
            <p className="font-semibold">Important Withdrawal Warning:</p>
            <p className="mt-1 leading-relaxed">
              Withdrawing version <strong>v{version.version_number}</strong> of{" "}
              <strong>{version.policy_title}</strong> permanently halts its
              review and prevents it from ever being approved or taking effect.
              This action is irreversible.
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label
                htmlFor="withdraw-reason"
                className="block text-xs font-semibold text-foreground"
              >
                Withdrawal Reason (Optional)
              </label>
              <span className="text-[11px] text-muted-foreground">
                {reason.length} / 1000
              </span>
            </div>
            <textarea
              id="withdraw-reason"
              rows={3}
              maxLength={1000}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              disabled={isPending}
              placeholder="Explain why this draft is being withdrawn or abandoned..."
              className="mt-1.5 block w-full rounded-xl border border-border bg-background p-3 text-xs text-foreground shadow-xs focus:border-primary focus:ring-1 focus:ring-primary focus:outline-hidden"
            />
          </div>

          <div className="mt-6 flex items-center justify-end gap-3 border-t border-border pt-4">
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
              disabled={isPending}
              className="bg-rose-600 font-semibold text-white hover:bg-rose-700"
            >
              {isPending ? (
                <>
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  <span>Withdrawing...</span>
                </>
              ) : (
                <span>Confirm Withdrawal</span>
              )}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
