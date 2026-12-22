import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ErrorState } from "@/components/shared/ErrorState";
import { loadOwnReservations } from "@/features/rewards/queries/load-own-reservations";
import { ReservationsView } from "@/features/rewards/components/reservations-view";
export const metadata = { title: "My reservations | Vedam Cohort" };
export default async function ReservationsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const result = await loadOwnReservations(
    await createClient(),
    await searchParams,
  );
  if (!result.ok && result.code === "unauthenticated")
    redirect("/login?returnTo=%2Frewards%2Freservations");
  if (!result.ok && result.code === "forbidden") redirect("/access-denied");
  return (
    <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <header className="space-y-4">
        <Link
          className="inline-flex h-9 items-center rounded-full border border-border bg-card px-4 text-xs font-semibold text-foreground transition-colors hover:bg-muted"
          href="/rewards/catalogue"
        >
          Browse rewards
        </Link>
        <div>
          <span className="text-xs font-semibold tracking-wider text-primary uppercase">
            Rewards · Reservations
          </span>
          <h1 className="mt-1 font-heading text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
            My reservation requests
          </h1>
        </div>
      </header>
      {result.ok ? (
        <ReservationsView data={result.data} />
      ) : (
        <ErrorState title="Requests unavailable" message={result.message} />
      )}
    </main>
  );
}
