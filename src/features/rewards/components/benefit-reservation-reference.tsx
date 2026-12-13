import type { BenefitReservationItem } from "../types/benefits";

export function BenefitReservationReference({
  reservation,
}: {
  reservation: BenefitReservationItem;
}) {
  const { issuedVariant } = reservation;
  const issued =
    reservation.status === "fulfilled" || reservation.status === "refunded";
  const label = issued
    ? (issuedVariant?.label ?? "Unavailable")
    : reservation.variantLabel;
  const identifier = issued
    ? (issuedVariant?.sku ?? issuedVariant?.id)
    : (reservation.variantSku ?? reservation.variantId);
  return (
    <>
      <p className="break-words">
        {issued ? "Issued option" : "Reserved option"} {label}
        {identifier && (
          <>
            {" "}
            · <span className="font-mono break-all">{identifier}</span>
          </>
        )}
      </p>
      <p className="break-all">
        Reservation <span className="font-mono">{reservation.id}</span>
      </p>
    </>
  );
}
