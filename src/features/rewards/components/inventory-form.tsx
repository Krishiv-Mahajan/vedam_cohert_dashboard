"use client";
import type { InventoryResult } from "../types/inventory";
import { inventorySavedHref } from "../utils/inventory";
import { useId, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { updateInventory } from "../actions/update-inventory";
export type InventoryField = {
  name: string;
  label: string;
  type: "text" | "number" | "textarea" | "select";
  required?: boolean;
  maxLength?: number;
  step?: string;
  max?: number;
  min?: number;
  options?: { value: string; label: string }[];
};
export function InventoryForm({
  base,
  fields,
  label,
  consent,
  returnTo = "/rewards/inventory",
  submitAction,
}: {
  base: Record<string, unknown>;
  fields: InventoryField[];
  label: string;
  consent?: string;
  returnTo?: string;
  submitAction?: (input: unknown) => Promise<InventoryResult>;
}) {
  const id = useId();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [message, setMessage] = useState("");
  const [done, setDone] = useState(false);
  const [savedHref, setSavedHref] = useState(returnTo);
  return (
    <form
      className="space-y-4 rounded-xl border p-5"
      method="post"
      onSubmit={(event) => {
        event.preventDefault();
        if (pending || done) return;
        const data = new FormData(event.currentTarget);
        setMessage("");
        start(async () => {
          const input: Record<string, unknown> = { ...base };
          for (const field of fields) {
            const value = data.get(field.name);
            if (value === "" && !field.required) continue;
            input[field.name] = field.type === "number" ? Number(value) : value;
          }
          if (base.op === "check" || base.op === "stock_check")
            input.confirm =
              input.confirm === "true"
                ? true
                : input.confirm === "false"
                  ? false
                  : undefined;
          if (consent) input.reviewed = data.get("reviewed") === "on";
          try {
            const result = await (submitAction ?? updateInventory)(input);
            if (result.ok) {
              setSavedHref(inventorySavedHref(returnTo, result.variantId));
              setDone(true);
              setMessage(
                "Saved. The record is available in inventory history.",
              );
              router.refresh();
            } else setMessage(result.message);
          } catch {
            setMessage(
              "The result could not be verified. Keep this page and retry the same details, or check history.",
            );
          }
        });
      }}
    >
      <fieldset disabled={pending || done} className="space-y-4">
        <legend className="font-semibold">{label}</legend>
        {fields.map((f) => (
          <label
            key={f.name}
            htmlFor={`${id}-${f.name}`}
            className="block space-y-1"
          >
            <span className="text-sm">
              {f.label}
              {!f.required ? " (optional)" : ""}
            </span>
            {f.type === "textarea" ? (
              <textarea
                className="w-full rounded border p-2"
                id={`${id}-${f.name}`}
                name={f.name}
                required={f.required}
                maxLength={f.maxLength}
              />
            ) : f.type === "select" ? (
              <select
                className="w-full rounded border p-2"
                id={`${id}-${f.name}`}
                name={f.name}
                required={f.required}
                defaultValue=""
              >
                <option value="" disabled>
                  Choose explicitly
                </option>
                {f.options?.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            ) : (
              <input
                className="w-full rounded border p-2"
                id={`${id}-${f.name}`}
                name={f.name}
                type={f.type}
                required={f.required}
                maxLength={f.maxLength}
                min={f.type === "number" ? (f.min ?? 0) : undefined}
                max={f.type === "number" ? (f.max ?? 2147483647) : undefined}
                step={f.step ?? "1"}
              />
            )}
          </label>
        ))}
        {consent && (
          <label className="flex items-start gap-2">
            <input type="checkbox" name="reviewed" required />
            <span className="text-sm">{consent}</span>
          </label>
        )}
        <Button type="submit">{pending ? "Saving…" : label}</Button>
      </fieldset>
      {message && (
        <p role="status" aria-live="polite">
          {message}
        </p>
      )}
      {done && (
        <Link className="underline" href={savedHref}>
          Return to inventory history
        </Link>
      )}
    </form>
  );
}
