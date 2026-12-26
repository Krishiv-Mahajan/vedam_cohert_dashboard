"use client";

import { useActionState, useState } from "react";
import { cancelBenefitOffer } from "../actions/cancel-benefit-offer";

export function CancelBenefitOfferForm({
  itemId,
  itemName,
  onSuccess,
}: {
  itemId: string;
  itemName: string;
  onSuccess: () => void;
}) {
  const [reason, setReason] = useState("");
  const [error, submit, pending] = useActionState(
    async (previous: string, form: FormData) => {
      const result = await cancelBenefitOffer(previous, form);
      if (!result) {
        setReason("");
        onSuccess();
      }
      return result;
    },
    "",
  );

  return (
    <details className="text-left">
      <summary className="cursor-pointer text-xs font-medium text-rose-700">
        Cancel offer
      </summary>
      <form action={submit} className="mt-2 grid min-w-52 gap-2">
        <input type="hidden" name="itemId" value={itemId} />
        <p className="text-xs text-muted-foreground">
          Stop new bookings for {itemName}. Reconcile existing reservations
          individually.
        </p>
        <label className="grid gap-1 text-xs font-medium">
          Provider cancellation reason
          <textarea
            className="rounded-md border border-border p-2"
            name="reason"
            required
            minLength={5}
            maxLength={982}
            rows={3}
            value={reason}
            disabled={pending}
            onChange={(event) => setReason(event.target.value)}
          />
        </label>
        <button
          type="submit"
          disabled={pending}
          className="justify-self-start rounded-lg bg-rose-700 px-2.5 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
        >
          {pending ? "Cancelling…" : "Confirm cancellation"}
        </button>
        {error && (
          <p role="alert" className="text-xs text-rose-700">
            {error}
          </p>
        )}
      </form>
    </details>
  );
}
