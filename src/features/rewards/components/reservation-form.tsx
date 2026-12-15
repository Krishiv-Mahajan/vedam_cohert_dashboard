"use client";
import { useActionState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { reserveReward } from "../actions/reserve-reward";
import type { ReservationSnapshot, ReserveResult } from "../types/reservations";
import { receiptHref, requestHref } from "../utils/reservations";
export function ReservationForm({
  variantId,
  requestId,
  snapshot,
}: {
  variantId: string;
  requestId: string;
  snapshot: ReservationSnapshot;
}) {
  const router = useRouter();
  const [result, action, pending] = useActionState<
    ReserveResult | null,
    FormData
  >(async (_previous, form) => {
    try {
      return await reserveReward({
        variantId,
        requestId,
        expectedSnapshot: snapshot,
        acceptedTerms: form.get("acceptedTerms") === "on",
      });
    } catch {
      return {
        ok: false,
        code: "uncertain",
        message:
          "The response was interrupted. Check this request or retry with the same request ID.",
      };
    }
  }, null);
  if (result?.ok)
    return (
      <section
        role="status"
        className="space-y-4 rounded-xl border border-border bg-card p-5"
      >
        <h2 className="text-xl font-semibold">Reservation recorded</h2>
        <p>
          Open the receipt to see the recorded stock and VC hold. VC is debited
          only at confirmed fulfillment; XP is unchanged.
        </p>
        <Button asChild>
          <Link href={receiptHref(result.reservationId)}>
            View reservation receipt
          </Link>
        </Button>
      </section>
    );
  return (
    <form action={action} className="space-y-5">
      <label className="flex items-start gap-3 text-sm">
        <input
          type="checkbox"
          name="acceptedTerms"
          required
          disabled={pending}
          className="mt-1 size-5"
        />
        <span>
          I agree to the displayed option, price, collection, cancellation and
          exchange terms. Confirmation holds one unit and {snapshot.vc_price}{" "}
          VC; it does not debit VC.
        </span>
      </label>
      {result && !result.ok && (
        <p
          role="alert"
          className="rounded-lg border border-border bg-muted p-4"
        >
          {result.message}
        </p>
      )}
      {result && !result.ok && result.code === "changed" && (
        <Button
          type="button"
          variant="outline"
          onClick={() => router.refresh()}
        >
          Reload reviewed details
        </Button>
      )}
      <Button type="submit" disabled={pending}>
        {pending ? "Confirming…" : "Confirm stock and VC hold"}
      </Button>
      <p className="text-sm text-muted-foreground">
        After an interrupted response, use this same request to recover or
        retry. Check history before starting a new request.
      </p>
      <p className="text-xs break-all text-muted-foreground">
        Request ID: {requestId}
      </p>
      <Link
        className="inline-flex min-h-11 items-center text-primary underline"
        href={requestHref(requestId)}
      >
        Check this request in my history
      </Link>
    </form>
  );
}
