"use client";

import { useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { saveSpending } from "./actions";

type SpendingFormProps = { budget: string; source: string } & (
  | { kind: "commitment"; amount: string; requestId?: string }
  | { kind: "actual"; currency: string }
);

export function SpendingForm(props: SpendingFormProps) {
  const request = useRef<{ id: string; intent: string } | null>(null);
  const inFlight = useRef(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [message, setMessage] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current || saved) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const amount =
      props.kind === "commitment"
        ? props.amount
        : String(fields.get("amount") ?? "").trim();
    const invoice =
      props.kind === "actual"
        ? String(fields.get("invoice") ?? "").trim()
        : undefined;
    const intent = JSON.stringify([amount, invoice]);
    if (request.current?.intent !== intent) {
      request.current = {
        id:
          (props.kind === "commitment" && props.requestId) ||
          crypto.randomUUID(),
        intent,
      };
    }
    inFlight.current = true;
    setBusy(true);
    setMessage("");
    try {
      const result = await saveSpending({
        id: request.current.id,
        kind: props.kind,
        budget: props.budget,
        source: props.source,
        amount,
        invoice,
      });
      if ("error" in result) {
        setMessage(result.error ?? "");
      } else if (result.status === "pending") {
        setMessage("Waiting for independent finance signoff.");
      } else {
        if (props.kind === "actual") {
          form.reset();
          request.current = null;
        } else {
          setSaved(true);
        }
        setMessage("Recorded.");
      }
    } catch {
      setMessage(
        "The save could not be confirmed. Retry with the same details.",
      );
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-2">
      {props.kind === "actual" && (
        <fieldset
          disabled={busy || saved}
          className="grid gap-2 sm:grid-cols-2"
        >
          <label>
            Invoice reference
            <input
              className="block w-full rounded-md border bg-background p-2"
              name="invoice"
              required
              maxLength={200}
            />
          </label>
          <label>
            Invoice amount ({props.currency})
            <input
              className="block w-full rounded-md border bg-background p-2"
              name="amount"
              type="text"
              inputMode="decimal"
              pattern="[0-9]{1,10}([.][0-9]{1,2})?"
              required
            />
          </label>
        </fieldset>
      )}
      <Button type="submit" size="sm" disabled={busy || saved}>
        {props.kind === "actual"
          ? "Record invoice"
          : props.requestId
            ? "Apply commitment approval"
            : "Record commitment"}
      </Button>
      <p role="status">{message}</p>
    </form>
  );
}
