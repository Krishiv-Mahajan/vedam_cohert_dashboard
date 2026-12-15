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
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-8">
      <Link
        className="inline-flex min-h-11 items-center text-primary underline"
        href="/rewards/catalogue"
      >
        Browse rewards
      </Link>
      <h1 className="text-3xl font-semibold">My reservation requests</h1>
      {result.ok ? (
        <ReservationsView data={result.data} />
      ) : (
        <ErrorState title="Requests unavailable" message={result.message} />
      )}
    </main>
  );
}
