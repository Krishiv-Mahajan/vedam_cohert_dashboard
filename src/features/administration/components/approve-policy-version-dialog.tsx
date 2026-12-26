"use client";

import React, { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  X,
  AlertCircle,
  AlertTriangle,
  Loader2,
  ShieldCheck,
  Calendar,
  Lock,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { approvePolicyVersion } from "../actions/approve-policy-version";
import type {
  PolicyVersionDetail,
  PolicyDecisionItem,
} from "../types/policies";
import { AUTHORIZED_DECISION_RESOLUTIONS } from "../types/policies";

interface ApprovePolicyVersionDialogProps {
  isOpen: boolean;
  onClose: () => void;
  version: PolicyVersionDetail;
  decisions: PolicyDecisionItem[];
  currentUserId: string;
}

function toLocalDateTimeInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function validateEffectiveDateValue(value: string): string | null {
  if (!value.trim()) {
    return "Please enter a valid effective date and time.";
  }
  const parsedDate = new Date(value);
  if (isNaN(parsedDate.getTime())) {
    return "Please enter a valid effective date and time.";
  }
  const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
  if (parsedDate < fiveMinutesAgo) {
    return "Non-retroactivity constraint: policies cannot take effect in the past. Effective date must be now or in the future.";
  }
  return null;
}

export function ApprovePolicyVersionDialog({
  isOpen,
  onClose,
  version,
  decisions,
  currentUserId,
}: ApprovePolicyVersionDialogProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const isDrafter = currentUserId === version.drafted_by;
  const isSeparationOfDutiesBlocked = isDrafter;

  // Filter decisions authorized for this policy
  const policyKey = version.policy_key ?? "";
  const authorizedDecisionCodes =
    AUTHORIZED_DECISION_RESOLUTIONS[policyKey] ?? [];
  const relevantDecisions = decisions.filter((d) =>
    authorizedDecisionCodes.includes(d.code),
  );

  // Form state (datetime-local expects local wall-clock YYYY-MM-DDTHH:mm, not UTC)
  const defaultEffectiveDate = toLocalDateTimeInputValue(new Date());
  const [effectiveDate, setEffectiveDate] = useState(defaultEffectiveDate);
  const [selectedDecisions, setSelectedDecisions] = useState<string[]>([]);
  const [resolutionNotes, setResolutionNotes] = useState("");

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [effectiveDateError, setEffectiveDateError] = useState<string | null>(
    null,
  );
  const effectiveDateInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleDecisionToggle = (code: string) => {
    setSelectedDecisions((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code],
    );
  };

  const handleEffectiveDateChange = (value: string) => {
    setEffectiveDate(value);
    const validationError = validateEffectiveDateValue(value);
    setEffectiveDateError(validationError);
    if (!validationError && errorMessage) {
      setErrorMessage(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSeparationOfDutiesBlocked) return;
    setErrorMessage(null);

    const dateError = validateEffectiveDateValue(effectiveDate);
    if (dateError) {
      setEffectiveDateError(dateError);
      setErrorMessage(dateError);
      effectiveDateInputRef.current?.focus();
      effectiveDateInputRef.current?.scrollIntoView({
        block: "nearest",
        behavior: "smooth",
      });
      return;
    }

    setEffectiveDateError(null);
    const parsedDate = new Date(effectiveDate);

    startTransition(async () => {
      const result = await approvePolicyVersion({
        versionId: version.id,
        effectiveFrom: parsedDate.toISOString(),
        resolvesDecisions: selectedDecisions,
        resolutionNotes: resolutionNotes.trim() || undefined,
      });

      if (!result.success) {
        const fieldDateError = result.fieldErrors?.effectiveFrom?.[0] ?? null;
        if (fieldDateError) {
          setEffectiveDateError(fieldDateError);
          effectiveDateInputRef.current?.focus();
        }
        setErrorMessage(
          result.error ??
            fieldDateError ??
            "Failed to approve policy version. Please check the requirements.",
        );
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
      aria-labelledby="approve-policy-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-xs transition-opacity"
        onClick={() => !isPending && onClose()}
      />

      <div className="relative z-10 max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-border bg-card p-6 shadow-xl sm:p-8">
        <div className="flex items-center justify-between border-b border-border pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-100 bg-emerald-50 text-emerald-700">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="approve-policy-title"
                className="text-lg font-bold text-foreground"
              >
                Approve Policy Version v{version.version_number}
              </h2>
              <p className="text-xs text-muted-foreground">
                Authorize activation and resolve associated launch decisions.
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

        {/* Separation of Duties Blocker Banner */}
        {isSeparationOfDutiesBlocked && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50/80 p-4 text-xs text-rose-800"
          >
            <Lock className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
            <div>
              <p className="font-semibold">
                Separation of Duties Violation (Self-Approval Blocked)
              </p>
              <p className="mt-1 leading-relaxed">
                You drafted this policy version ({version.drafter_name || "You"}
                ). Under governance rules and database constraints, the drafter
                cannot approve their own policy version. An independent member
                of the Governance Council must review and execute this approval.
              </p>
            </div>
          </div>
        )}

        {/* Unresolved Keys Warning */}
        {version.unresolved_keys && version.unresolved_keys.length > 0 && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/80 p-4 text-xs text-amber-800">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div>
              <p className="font-semibold">
                Unresolved Configuration Paths Warning
              </p>
              <p className="mt-0.5 leading-relaxed">
                This version marks the following keys as disputed:{" "}
                <code className="font-mono font-semibold">
                  {version.unresolved_keys.join(", ")}
                </code>
                . While approval may proceed, dependent live transactions
                requiring these keys will be blocked until a subsequent approved
                version resolves them.
              </p>
            </div>
          </div>
        )}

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
          {/* Effective Date & Time */}
          <div>
            <label
              htmlFor="effective-date"
              className="block text-xs font-semibold text-foreground"
            >
              Effective Date &amp; Time{" "}
              <span className="text-destructive">*</span>
            </label>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Non-retroactivity rule: policies cannot take effect in the past.
              Must be now or future.
            </p>
            <div className="relative mt-1.5">
              <input
                ref={effectiveDateInputRef}
                id="effective-date"
                type="datetime-local"
                value={effectiveDate}
                onChange={(e) => handleEffectiveDateChange(e.target.value)}
                disabled={isPending || isSeparationOfDutiesBlocked}
                aria-invalid={Boolean(effectiveDateError)}
                aria-describedby={
                  effectiveDateError ? "effective-date-error" : undefined
                }
                className={`block w-full rounded-xl border bg-background px-3.5 py-2.5 text-xs text-foreground shadow-xs focus:ring-1 focus:outline-hidden ${
                  effectiveDateError
                    ? "border-destructive focus:border-destructive focus:ring-destructive"
                    : "border-border focus:border-primary focus:ring-primary"
                }`}
                required
              />
            </div>
            {effectiveDateError && (
              <p
                id="effective-date-error"
                role="alert"
                className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-destructive"
              >
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span>{effectiveDateError}</span>
              </p>
            )}
          </div>

          {/* Decision Resolution Options */}
          {relevantDecisions.length > 0 && (
            <div>
              <label className="block text-xs font-semibold text-foreground">
                Authoritative Launch Decisions to Resolve
              </label>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                Select open launch decisions resolved by this approved policy
                version.
              </p>

              <div className="mt-2 space-y-2">
                {relevantDecisions.map((decision) => {
                  const isChecked = selectedDecisions.includes(decision.code);
                  const isAlreadyResolved = decision.status === "resolved";

                  return (
                    <div
                      key={decision.code}
                      className={`flex items-start gap-3 rounded-xl border p-3 text-xs transition-colors ${
                        isChecked
                          ? "border-emerald-300 bg-emerald-50/50"
                          : "border-border bg-muted/40"
                      }`}
                    >
                      <input
                        type="checkbox"
                        id={`decision-${decision.code}`}
                        checked={isChecked}
                        onChange={() => handleDecisionToggle(decision.code)}
                        disabled={
                          isPending ||
                          isSeparationOfDutiesBlocked ||
                          isAlreadyResolved
                        }
                        className="mt-0.5 h-4 w-4 rounded border-border text-emerald-600 focus:ring-emerald-500"
                      />
                      <label
                        htmlFor={`decision-${decision.code}`}
                        className="flex-1 cursor-pointer"
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-foreground">
                            {decision.code}: {decision.title}
                          </span>
                          {isAlreadyResolved ? (
                            <span className="rounded-full bg-gray-200 px-2 py-0.5 text-[10px] text-foreground">
                              Already Resolved
                            </span>
                          ) : (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] text-amber-800">
                              Open Blocker
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          {decision.description}
                        </p>
                      </label>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Resolution Notes (required if decisions selected) */}
          {selectedDecisions.length > 0 && (
            <div>
              <div className="flex items-center justify-between">
                <label
                  htmlFor="resolution-notes"
                  className="block text-xs font-semibold text-foreground"
                >
                  Resolution Notes
                </label>
                <span className="text-[11px] text-muted-foreground">
                  {resolutionNotes.length} / 2000
                </span>
              </div>
              <textarea
                id="resolution-notes"
                rows={3}
                maxLength={2000}
                value={resolutionNotes}
                onChange={(e) => setResolutionNotes(e.target.value)}
                disabled={isPending || isSeparationOfDutiesBlocked}
                placeholder="Document the council's justification and vote details for resolving the selected decisions..."
                className="mt-1.5 block w-full rounded-xl border border-border bg-background p-3 text-xs text-foreground shadow-xs focus:border-primary focus:ring-1 focus:ring-primary focus:outline-hidden"
              />
            </div>
          )}

          {/* Notice on Immutability */}
          <div className="flex items-start gap-2 rounded-xl border border-border bg-muted p-3 text-[11px] text-muted-foreground">
            <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
            <p>
              Once approved, this policy version becomes immutable. If an
              earlier version of this policy is currently active, its end date
              will be superseded automatically.
            </p>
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
              disabled={isPending || isSeparationOfDutiesBlocked}
              className="bg-emerald-600 font-semibold text-white hover:bg-emerald-700"
            >
              {isPending ? (
                <>
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  <span>Approving...</span>
                </>
              ) : (
                <span>Approve &amp; Activate Version</span>
              )}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
