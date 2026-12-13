"use client";
import { useActionState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { reservationLifecycle } from "../actions/reservation-lifecycle";
import type {
  LifecycleActionResult,
  LifecycleDetail,
  LifecycleCommand,
} from "../types/fulfillment";
function ActionForm({
  operation,
  reservationId,
  options = [],
  heldPrice = 0,
  verifiedVariantId,
  expectedConsentVersion,
}: {
  operation: LifecycleCommand["operation"];
  reservationId: string;
  options?: LifecycleDetail["options"];
  heldPrice?: number;
  verifiedVariantId?: string;
  expectedConsentVersion?: number;
}) {
  const router = useRouter();
  const [result, action, pending] = useActionState<
    LifecycleActionResult | null,
    FormData
  >(async (_previous, form) => {
    const common = { operation, reservationId };
    const input =
      operation === "fulfill"
        ? {
            ...common,
            verificationNote: form.get("reason"),
            verifiedVariantId,
            memberAcknowledged: form.get("acknowledgment") === "on",
          }
        : operation === "substitute"
          ? {
              ...common,
              substituteVariantId: form.get("variant"),
              expectedConsentVersion,
              memberAgreed: form.get("acknowledgment") === "on",
            }
          : operation === "ready"
            ? common
            : { ...common, reason: form.get("reason") };
    try {
      return await reservationLifecycle(input);
    } catch {
      return {
        ok: false,
        code: "uncertain",
        message:
          "The response was interrupted. Refresh this record before retrying.",
      };
    }
  }, null);
  const mustReconfirm =
    ["fulfill", "substitute"].includes(operation) &&
    result?.ok === false &&
    result.code === "changed";
  const labels = {
    ready: "Mark ready for collection",
    fulfill: "Confirm acknowledged handover",
    cancel: "Cancel reservation and release hold",
    expire: "Expire and release hold",
    fail: "Record failed handover and release",
    substitute: "Record my exact option agreement",
  };
  return (
    <form
      action={action}
      className="space-y-4 rounded-xl border border-border p-5"
    >
      <h3 className="font-semibold">{labels[operation]}</h3>
      <fieldset disabled={pending || mustReconfirm} className="space-y-4">
        {operation === "substitute" && (
          <>
            <label className="block text-sm">
              Exact option
              <select
                name="variant"
                required
                defaultValue=""
                className="mt-2 min-h-11 w-full rounded-lg border border-input bg-card px-3"
              >
                <option value="" disabled>
                  Choose an exact option
                </option>
                {options.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label} · {option.sku}
                  </option>
                ))}
              </select>
            </label>
            <p className="text-sm text-muted-foreground">
              The original unit and {heldPrice} VC stay held. Agreement does not
              hold an additional unit. The substitute must still be available at
              handover; there is no additional VC charge.
            </p>
          </>
        )}
        {!["ready", "substitute"].includes(operation) && (
          <label className="block text-sm">
            {operation === "fulfill" ? "Verification note" : "Reason"}
            <textarea
              name="reason"
              required
              minLength={1}
              maxLength={1000}
              rows={3}
              className="mt-2 w-full rounded-lg border border-input bg-card p-3"
              placeholder={
                operation === "fulfill"
                  ? "Record the in-person check; do not enter identification numbers."
                  : "Explain this release."
              }
            />
          </label>
        )}
        {["fulfill", "substitute"].includes(operation) && (
          <label className="flex items-start gap-3 text-sm">
            <input
              type="checkbox"
              name="acknowledgment"
              required
              className="mt-1 size-5"
            />
            <span>
              {operation === "fulfill"
                ? "I independently verified the member and the actual option, and the member has acknowledged handover. This settles the reserved VC once."
                : "I explicitly agree to the selected option under my recorded reservation and exchange terms. No different option will be substituted automatically."}
            </span>
          </label>
        )}
        <Button type="submit" disabled={pending}>
          {pending ? "Recording…" : labels[operation]}
        </Button>
      </fieldset>
      {result && (
        <p role={result.ok ? "status" : "alert"}>
          {result.ok
            ? "Operation recorded. Refresh to view the current receipt and hold."
            : result.message}
        </p>
      )}
      {result && (
        <Button
          type="button"
          variant="outline"
          onClick={() => router.refresh()}
        >
          Refresh reservation
        </Button>
      )}
    </form>
  );
}
export function LifecycleControls({
  detail,
  mode,
  deadlinePassed,
}: {
  detail: LifecycleDetail;
  mode: "member" | "staff";
  deadlinePassed: boolean;
}) {
  const { row, hold } = detail;
  const open =
    row.status === "reserved" || row.status === "ready_for_collection";
  if (!open)
    return (
      <p role="status">
        This reservation is closed for handover or release. Its recorded outcome
        is preserved.
      </p>
    );
  if (hold?.status !== "active" || hold.amount !== row.vc_price)
    return (
      <p role="alert">
        The active hold could not be verified. Custodian reconciliation is
        required; no automatic release or debit is assumed.
      </p>
    );
  const stockSuspended = Boolean(
    detail.stockSuspended ||
    detail.original?.reconciliation_blocked ||
    detail.agreedOption?.reconciliation_blocked,
  );
  const replacementUnavailable = Boolean(
    row.substitute_variant_id &&
    row.substitute_variant_id !== row.variant_id &&
    (!detail.agreedOption ||
      detail.agreedOption.status !== "published" ||
      detail.agreedOption.available_qty === null ||
      detail.agreedOption.available_qty < 1),
  );
  const key = JSON.stringify([
    row.id,
    row.status,
    row.substitute_variant_id,
    row.substitute_consent_version,
    hold?.status,
    stockSuspended,
    detail.originalStockSuspended,
  ]);
  const choices = detail.options.filter(
    (option) =>
      option.status === "published" &&
      !option.reconciliation_blocked &&
      (option.id === row.variant_id ||
        (option.available_qty !== null && option.available_qty > 0)),
  );
  if (
    stockSuspended &&
    detail.original?.status === "published" &&
    !detail.original.reconciliation_blocked &&
    !choices.some((option) => option.id === row.variant_id)
  )
    choices.unshift(detail.original);
  const originalSuspended =
    detail.originalStockSuspended ??
    (detail.original?.reconciliation_blocked ||
      (!detail.original && stockSuspended));
  const canChangeOption =
    !deadlinePassed && !originalSuspended && choices.length > 0;
  return (
    <section className="space-y-5" aria-label="Reservation controls" key={key}>
      {stockSuspended && (
        <p role="alert">
          A physical count mismatch or provider cancellation has suspended this
          stock. Handover and preparation are paused. The VC and stock hold
          remains active until explicit release.{" "}
          {mode === "member" &&
            canChangeOption &&
            "You can choose an available option to replace the suspended substitute."}
          {mode === "member" &&
            originalSuspended &&
            "Option changes are paused while the original stock is suspended."}
        </p>
      )}
      {deadlinePassed && (
        <p role="status">
          The recorded collection deadline has passed. No handover or new
          substitution can be recorded; the hold stays active until a release is
          recorded.
        </p>
      )}
      {replacementUnavailable && (
        <p role="status">
          The agreed substitute is unavailable for handover. The original unit
          and VC hold remain reserved.
        </p>
      )}
      {mode === "member" ? (
        <>
          <ActionForm operation="cancel" reservationId={row.id} />
          {canChangeOption && (
            <ActionForm
              operation="substitute"
              reservationId={row.id}
              heldPrice={row.vc_price}
              expectedConsentVersion={row.substitute_consent_version}
              options={choices}
            />
          )}
          {!deadlinePassed && !originalSuspended && choices.length === 0 && (
            <p>
              No readable available replacement options on this page.
              Cancellation remains available.
            </p>
          )}
        </>
      ) : (
        <>
          {!deadlinePassed && !stockSuspended && row.status === "reserved" && (
            <ActionForm operation="ready" reservationId={row.id} />
          )}
          {!deadlinePassed &&
            !stockSuspended &&
            row.status === "ready_for_collection" &&
            hold?.status === "active" &&
            !detail.isOwn &&
            !replacementUnavailable && (
              <ActionForm
                operation="fulfill"
                reservationId={row.id}
                verifiedVariantId={row.substitute_variant_id ?? row.variant_id}
              />
            )}
          {detail.isOwn && (
            <p>
              You cannot fulfill your own reservation. Another custodian must
              record handover.
            </p>
          )}
          <ActionForm operation="fail" reservationId={row.id} />
          <ActionForm operation="cancel" reservationId={row.id} />
          {deadlinePassed && (
            <ActionForm operation="expire" reservationId={row.id} />
          )}
        </>
      )}
    </section>
  );
}
