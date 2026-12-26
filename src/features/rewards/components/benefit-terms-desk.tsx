"use client";

import { useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import type { BenefitOfferTerms, FutureBenefitItem } from "../types/benefits";
import { saveBenefitOfferTerms } from "../actions/benefit-offer-terms";

export function BenefitTermsDesk({
  benefits,
  terms,
  viewerId,
  canDraft,
  canApprove,
  onRefresh,
}: {
  benefits: FutureBenefitItem[];
  terms: BenefitOfferTerms[];
  viewerId: string;
  canDraft: boolean;
  canApprove: boolean;
  onRefresh: () => void;
}) {
  const pending = useRef(false);
  const draft = useRef<{ id: string; intent: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [confirmApproveId, setConfirmApproveId] = useState<string | null>(null);
  const eligible = benefits.filter(
    (benefit) =>
      benefit.status === "proposed" ||
      benefit.status === "confirmed" ||
      benefit.status === "published",
  );
  const scopedTerms = terms.filter((term) => term.benefitItemId);
  const field = "block w-full rounded-md border bg-background p-2";

  async function save(input: unknown, message: string, form?: HTMLFormElement) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setStatus("");
    try {
      const result = await saveBenefitOfferTerms(input);
      if (result.saved) {
        form?.reset();
        if (form) draft.current = null;
        setStatus(message);
        onRefresh();
      } else setStatus(result.error ?? "Could not save terms.");
    } catch {
      setStatus(
        "The save could not be confirmed. Refresh to check before retrying.",
      );
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  function submitDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const input = {
      itemId: String(data.get("item") ?? ""),
      holdHours: Number(data.get("hold")),
      collection: String(data.get("collection") ?? "").trim(),
      cancellation: String(data.get("cancellation") ?? "").trim(),
      exchange: String(data.get("exchange") ?? "").trim(),
    };
    const intent = JSON.stringify(input);
    if (draft.current?.intent !== intent)
      draft.current = { intent, id: crypto.randomUUID() };
    void save(
      { action: "draft", id: draft.current.id, ...input },
      "Draft saved for independent review.",
      form,
    );
  }

  if (!canDraft && !canApprove && !scopedTerms.length) return null;

  return (
    <section
      className="space-y-4 rounded-lg border p-4"
      aria-label="Benefit offer terms"
    >
      <h3 className="font-semibold">Benefit offer terms</h3>
      {canDraft && eligible.length > 0 && (
        <form className="space-y-2" onSubmit={submitDraft}>
          <fieldset className="grid gap-2 sm:grid-cols-2" disabled={busy}>
            <label>
              Benefit
              <select name="item" className={field} required defaultValue="">
                <option value="" disabled>
                  Select a benefit
                </option>
                {eligible.map((benefit) => (
                  <option key={benefit.id} value={benefit.id}>
                    {benefit.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Hold duration in hours
              <input
                className={field}
                name="hold"
                type="number"
                required
                min={1}
                max={596523}
                step={1}
              />
            </label>
            <label>
              Collection window
              <textarea
                className={field}
                name="collection"
                required
                maxLength={2000}
              />
            </label>
            <label>
              Cancellation terms
              <textarea
                className={field}
                name="cancellation"
                required
                maxLength={2000}
              />
            </label>
            <label>
              Exchange rules
              <textarea
                className={field}
                name="exchange"
                required
                maxLength={2000}
              />
            </label>
          </fieldset>
          <Button size="sm" type="submit" disabled={busy}>
            Save terms draft
          </Button>
        </form>
      )}
      {scopedTerms.length > 0 && (
        <ul className="divide-y">
          {scopedTerms.map((term) => (
            <li className="space-y-2 py-3" key={term.id}>
              <p className="font-medium">
                {benefits.find((benefit) => benefit.id === term.benefitItemId)
                  ?.name ?? "Benefit"}{" "}
                · Version {term.versionNumber} · {term.status}
              </p>
              <dl className="space-y-1 text-sm">
                <div>
                  <dt className="font-medium">Hold</dt>
                  <dd>{term.holdDuration}</dd>
                </div>
                <div>
                  <dt className="font-medium">Collection</dt>
                  <dd className="break-words whitespace-pre-wrap">
                    {term.collectionWindow}
                  </dd>
                </div>
                <div>
                  <dt className="font-medium">Cancellation</dt>
                  <dd className="break-words whitespace-pre-wrap">
                    {term.cancellationTerms}
                  </dd>
                </div>
                <div>
                  <dt className="font-medium">Exchange</dt>
                  <dd className="break-words whitespace-pre-wrap">
                    {term.exchangeRules}
                  </dd>
                </div>
              </dl>
              {canApprove &&
                term.status === "draft" &&
                term.draftedById !== viewerId &&
                eligible.some((benefit) => benefit.id === term.benefitItemId) &&
                (confirmApproveId === term.id ? (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <span className="text-xs font-medium text-foreground">
                      Approve v{term.versionNumber} as independent reviewer?
                    </span>
                    <Button
                      size="sm"
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setConfirmApproveId(null);
                        void save(
                          {
                            action: "approve",
                            id: term.id,
                            expected: {
                              item_id: term.benefitItemId,
                              version: term.versionNumber,
                              hold: term.holdDuration,
                              collection: term.collectionWindow,
                              cancellation: term.cancellationTerms,
                              exchange: term.exchangeRules,
                            },
                          },
                          "Terms approved.",
                        );
                      }}
                    >
                      Confirm approval
                    </Button>
                    <Button
                      size="sm"
                      type="button"
                      variant="outline"
                      disabled={busy}
                      onClick={() => setConfirmApproveId(null)}
                    >
                      Cancel
                    </Button>
                  </div>
                ) : (
                  <Button
                    size="sm"
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirmApproveId(term.id)}
                  >
                    Approve displayed terms
                  </Button>
                ))}
            </li>
          ))}
        </ul>
      )}
      <p role="status">{status}</p>
    </section>
  );
}
