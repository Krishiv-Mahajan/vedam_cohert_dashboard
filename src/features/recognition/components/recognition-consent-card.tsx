"use client";

import React, { useState, useTransition } from "react";
import { ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { updateRecognitionConsent } from "../actions/update-recognition-consent";

interface RecognitionConsentCardProps {
  initialConsent: boolean;
  initialConsentedAt: string | null;
}

export function RecognitionConsentCard({
  initialConsent,
  initialConsentedAt,
}: RecognitionConsentCardProps) {
  const [consented, setConsented] = useState(initialConsent);
  const [consentedAt, setConsentedAt] = useState(initialConsentedAt);
  const [feedback, setFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [pending, startTransition] = useTransition();

  const handleToggle = () => {
    const next = !consented;
    setFeedback(null);
    startTransition(async () => {
      const res = await updateRecognitionConsent(next);
      if (res.ok) {
        setConsented(res.publicIdentityConsent);
        setConsentedAt(res.consentedAt);
      }
      setFeedback({ ok: res.ok, message: res.message });
    });
  };

  return (
    <section className="mb-6 rounded-xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl">
          <div className="flex items-center gap-2">
            <ShieldCheck className="size-4 text-primary" aria-hidden="true" />
            <h2 className="font-heading text-sm font-semibold text-foreground">
              Public Recognition Consent
            </h2>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                consented
                  ? "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200"
                  : "bg-secondary text-muted-foreground"
              }`}
            >
              {consented ? "Opted in" : "Masked"}
            </span>
          </div>
          <p className="mt-1.5 text-xs text-muted-foreground">
            Choose whether your name may appear on published recognition boards
            and the public Hall of Fame. Portfolio item consent is managed
            separately per item.
          </p>
          {consented && consentedAt && (
            <p className="mt-1 text-[11px] text-muted-foreground">
              Consented on {new Date(consentedAt).toLocaleDateString()}
            </p>
          )}
        </div>

        <Button
          type="button"
          variant={consented ? "outline" : "default"}
          size="sm"
          disabled={pending}
          onClick={handleToggle}
        >
          {pending
            ? "Saving..."
            : consented
              ? "Withdraw consent"
              : "Opt in to public recognition"}
        </Button>
      </div>

      {feedback && (
        <p
          role="status"
          className={`mt-3 rounded-lg border px-3 py-2 text-xs ${
            feedback.ok
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-rose-200 bg-rose-50 text-rose-900"
          }`}
        >
          {feedback.message}
        </p>
      )}
    </section>
  );
}
