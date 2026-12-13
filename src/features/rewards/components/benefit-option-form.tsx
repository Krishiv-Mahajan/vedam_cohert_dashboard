"use client";

import { useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { confirmBenefitOption } from "../actions/confirm-benefit-option";
import type { FutureBenefitItem } from "../types/benefits";

export function BenefitOptionForm({
  benefits,
  onRefresh,
}: {
  benefits: FutureBenefitItem[];
  onRefresh: () => void;
}) {
  const eligible = benefits.filter((benefit) => benefit.status === "confirmed");
  const request = useRef<{ id: string; intent: string } | null>(null);
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const field = "block w-full rounded-md border bg-background p-2";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    const input = {
      itemId: String(values.get("item") ?? ""),
      sku: String(values.get("sku") ?? "")
        .trim()
        .toUpperCase(),
      label: String(values.get("label") ?? "").trim(),
      price: Number(values.get("price")),
      quantity: Number(values.get("quantity")),
      notes: String(values.get("notes") ?? "").trim(),
    };
    const intent = JSON.stringify(input);
    if (request.current?.intent !== intent)
      request.current = { id: crypto.randomUUID(), intent };
    pending.current = true;
    setBusy(true);
    setMessage("");
    try {
      const result = await confirmBenefitOption({
        id: request.current.id,
        ...input,
      });
      if (result.saved) {
        request.current = null;
        form.reset();
        setMessage("Option and capacity confirmed for publication review.");
        onRefresh();
      } else setMessage(result.error ?? "The option could not be saved.");
    } catch {
      setMessage(
        "The save could not be confirmed. Check the offer before retrying.",
      );
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  if (!eligible.length) return null;
  return (
    <form className="space-y-3 rounded-lg border p-4" onSubmit={submit}>
      <h3 className="font-semibold">Confirm an additional benefit option</h3>
      <fieldset disabled={busy} className="grid gap-2 sm:grid-cols-2">
        <label>
          Benefit
          <select name="item" className={field} defaultValue="" required>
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
          SKU
          <input name="sku" className={field} maxLength={64} required />
        </label>
        <label>
          Option name
          <input name="label" className={field} maxLength={200} required />
        </label>
        <label>
          Price in VC
          <input
            name="price"
            className={field}
            type="number"
            min={1}
            max={2147483647}
            required
          />
        </label>
        <label>
          Confirmed capacity
          <input
            name="quantity"
            className={field}
            type="number"
            min={1}
            max={2147483647}
            required
          />
        </label>
        <label>
          Provider confirmation notes
          <textarea name="notes" className={field} maxLength={2000} required />
        </label>
      </fieldset>
      <Button size="sm" type="submit" disabled={busy}>
        Confirm option
      </Button>
      <p role="status">{message}</p>
    </form>
  );
}
