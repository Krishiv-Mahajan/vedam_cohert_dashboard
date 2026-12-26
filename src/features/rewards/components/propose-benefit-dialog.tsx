"use client";

import React, { useEffect, useRef, useState } from "react";
import { proposeFutureBenefit } from "../actions/propose-future-benefit";

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

interface ProposeBenefitDialogProps {
  onClose: () => void;
  onSuccess: () => void;
}

export function ProposeBenefitDialog({
  onClose,
  onSuccess,
}: ProposeBenefitDialogProps) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [sku, setSku] = useState("");
  const [label, setLabel] = useState("Full Conference Pass");
  const [vcPrice, setVcPrice] = useState<number | "">(50);
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const submittingRef = useRef(submitting);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    submittingRef.current = submitting;
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const dialog = dialogRef.current;
    const focusables = dialog
      ? Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))
      : [];
    (focusables[0] ?? dialog)?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !submittingRef.current) {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab" || !dialog) return;

      const items = Array.from(
        dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
      );
      if (items.length === 0) {
        event.preventDefault();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey) {
        if (
          document.activeElement === first ||
          !dialog.contains(document.activeElement)
        ) {
          event.preventDefault();
          last.focus();
        }
      } else if (
        document.activeElement === last ||
        !dialog.contains(document.activeElement)
      ) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      if (previouslyFocused && document.contains(previouslyFocused)) {
        previouslyFocused.focus();
      }
    };
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (
      !name ||
      !sku ||
      !label ||
      typeof vcPrice !== "number" ||
      vcPrice <= 0
    ) {
      setError("Please complete all required fields with valid values");
      return;
    }

    setSubmitting(true);
    setError(null);

    const res = await proposeFutureBenefit({
      name,
      description: description || undefined,
      sku: sku.toUpperCase(),
      label,
      vcPrice,
      notes: notes || undefined,
    });

    setSubmitting(false);

    if (!res.success) {
      setError(res.error || "Failed to propose benefit");
      return;
    }

    onSuccess();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="propose-benefit-dialog-title"
        tabIndex={-1}
        className="w-full max-w-lg rounded-2xl border border-border bg-card p-6 shadow-xl focus:outline-hidden"
      >
        <div className="flex items-start justify-between">
          <div>
            <span className="inline-flex items-center rounded-full bg-purple-50 px-2.5 py-0.5 text-xs font-semibold text-purple-700 ring-1 ring-purple-200">
              Step 1
            </span>
            <h2
              id="propose-benefit-dialog-title"
              className="mt-2 text-lg font-bold text-foreground"
            >
              Propose Future Benefit
            </h2>
            <p className="text-xs text-muted-foreground">
              Create a proposed pass or sponsored offer. Future offers start
              disabled until provider rights and capacity are verified.
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-lg p-1 text-muted-foreground hover:bg-gray-100 hover:text-muted-foreground disabled:opacity-50"
          >
            ✕
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="text-xs font-semibold text-foreground">
              Benefit Name *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. FOSS Conference 2027 In-Person Pass"
              className="mt-1 w-full rounded-xl border border-border px-3 py-2 text-xs focus:border-gray-900 focus:outline-hidden"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-foreground">
              Description
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Include pass benefits, workshop access, and event schedule details..."
              className="mt-1 w-full rounded-xl border border-border px-3 py-2 text-xs focus:border-gray-900 focus:outline-hidden"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-foreground">
                SKU (Alphanumeric/Dashes) *
              </label>
              <input
                type="text"
                required
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="BEN-FOSS-2027"
                className="mt-1 w-full rounded-xl border border-border px-3 py-2 font-mono text-xs uppercase focus:border-gray-900 focus:outline-hidden"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-foreground">
                Variant Label *
              </label>
              <input
                type="text"
                required
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="Full Pass"
                className="mt-1 w-full rounded-xl border border-border px-3 py-2 text-xs focus:border-gray-900 focus:outline-hidden"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-foreground">
                VC Price (Points) *
              </label>
              <input
                type="number"
                required
                min={1}
                value={vcPrice}
                onChange={(e) =>
                  setVcPrice(e.target.value ? parseInt(e.target.value, 10) : "")
                }
                placeholder="50"
                className="mt-1 w-full rounded-xl border border-border px-3 py-2 text-xs focus:border-gray-900 focus:outline-hidden"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-foreground">
                Initial Stock
              </label>
              <div className="mt-1 flex h-9 items-center rounded-xl bg-gray-100 px-3 font-mono text-xs text-muted-foreground">
                0 (Set during Step 2)
              </div>
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-foreground">
              Partnership & Verification Notes
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Proposed via open sponsor agreement"
              className="mt-1 w-full rounded-xl border border-border px-3 py-2 text-xs focus:border-gray-900 focus:outline-hidden"
            />
          </div>

          <div className="mt-6 flex justify-end gap-3 pt-2">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="rounded-xl border border-border bg-card px-4 py-2 text-xs font-semibold text-foreground shadow-card transition-colors hover:bg-muted disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex items-center gap-2 rounded-xl bg-gray-900 px-4 py-2 text-xs font-semibold text-white shadow-card transition-colors hover:bg-gray-800 disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <span className="h-3 w-3 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  Creating...
                </>
              ) : (
                "Propose Benefit Offer"
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
