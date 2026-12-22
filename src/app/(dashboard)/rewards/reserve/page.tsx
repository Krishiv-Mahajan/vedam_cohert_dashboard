import { randomUUID } from "node:crypto";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ErrorState } from "@/components/shared/ErrorState";
import { getUserAuthorization } from "@/features/identity/queries/get-user-authorization";
import { canReserveRewards } from "@/features/administration/utils/admin-authorization";
import { loadRewardCatalogue } from "@/features/rewards/queries/load-reward-catalogue";
import { loadOwnReservations } from "@/features/rewards/queries/load-own-reservations";
import { reviewQuerySchema } from "@/features/rewards/types/reservations";
import { catalogueAvailability } from "@/features/rewards/utils/catalogue";
import {
  receiptHref,
  reviewedSnapshot,
} from "@/features/rewards/utils/reservations";
import { ReservationTerms } from "@/features/rewards/components/reservation-terms";
import { ReservationForm } from "@/features/rewards/components/reservation-form";
export const metadata = { title: "Confirm reservation | Vedam Cohort" };
export default async function ReservePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const parsed = reviewQuerySchema.safeParse(await searchParams);
  if (!parsed.success)
    return (
      <ErrorState
        title="Invalid reservation link"
        message="Choose an exact option from the catalogue."
      />
    );
  const query = parsed.data;
  const db = await createClient();
  // A durable request URL survives refreshes and lost responses. A committed
  // request recovers its receipt even if the item is now sold out or withdrawn.
  if (query.request) {
    const previous = await loadOwnReservations(db, { request: query.request });
    if (!previous.ok && previous.code === "unauthenticated")
      redirect("/login?returnTo=%2Frewards%2Fcatalogue");
    if (!previous.ok && previous.code === "forbidden")
      redirect("/access-denied");
    if (!previous.ok)
      return (
        <ErrorState
          title="Request could not be verified"
          message="Try this same link again before starting another request."
        />
      );
    if (previous.data.detail) redirect(receiptHref(previous.data.detail.id));
  }
  const result = await loadRewardCatalogue(db, {
    item: query.item,
    variant: query.variant,
  });
  if (!result.ok && result.code === "unauthenticated")
    redirect("/login?returnTo=%2Frewards%2Fcatalogue");
  if (!result.ok && result.code === "forbidden") redirect("/access-denied");
  if (!result.ok || !result.data.detail)
    return (
      <ErrorState
        title="Reward unavailable"
        message="Open the catalogue to choose a currently published item and option."
      />
    );
  if (!query.request)
    redirect(
      `/rewards/reserve?${new URLSearchParams({ ...query, request: randomUUID() })}`,
    );
  const detail = result.data.detail;
  const availability = catalogueAvailability(detail, result.data.availableVc);
  const snapshot = reviewedSnapshot(detail);
  const {
    data: { user },
  } = await db.auth.getUser();
  const eligible = user
    ? canReserveRewards(await getUserAuthorization(db, user.id))
    : false;
  return (
    <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <header className="space-y-4">
        <Link
          className="inline-flex h-9 items-center rounded-full border border-border bg-card px-4 text-xs font-semibold text-foreground transition-colors hover:bg-muted"
          href="/rewards/catalogue"
        >
          Back to catalogue
        </Link>
        <div>
          <span className="text-xs font-semibold tracking-wider text-primary uppercase">
            Rewards · Reserve
          </span>
          <h1 className="mt-1 font-heading text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
            Review and confirm reservation
          </h1>
          <p className="mt-1 text-sm text-muted-foreground sm:text-base">
            Confirm one exact option. Stock and available VC are checked
            together when you submit. A hold is created only after successful
            confirmation.
          </p>
        </div>
      </header>
      {snapshot && (
        <section className="rounded-2xl border border-border bg-card p-6 shadow-card">
          <h2 className="mb-4 text-xl font-semibold">
            Price and approved terms
          </h2>
          <ReservationTerms snapshot={snapshot} />
        </section>
      )}
      <p>
        Available VC:{" "}
        {result.data.availableVc === null
          ? "Unavailable"
          : `${result.data.availableVc} VC`}
        . XP is never spent.
      </p>
      {availability.ready && snapshot && eligible ? (
        <ReservationForm
          key={JSON.stringify([query.request, snapshot])}
          variantId={query.variant}
          requestId={query.request}
          snapshot={snapshot}
        />
      ) : (
        <p
          role="status"
          className="rounded-xl border border-border bg-muted p-5"
        >
          {!eligible
            ? "Only eligible active or graduated members can reserve. Graduation eligibility remains subject to approved policy."
            : !snapshot
              ? "The approved details could not be verified."
              : availability.reason}
        </p>
      )}
    </main>
  );
}
