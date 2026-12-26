import { managementLoginHref } from "@/features/rewards/utils/fulfillment";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ErrorState } from "@/components/shared/ErrorState";
import { loadMemberLifecycle } from "@/features/rewards/queries/load-fulfillment";
import { LifecycleDetailView } from "@/features/rewards/components/fulfillment-view";
export const metadata = { title: "Manage my reservation | Vedam Cohort" };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const input = await searchParams;
  const result = await loadMemberLifecycle(await createClient(), input);
  if (!result.ok && result.code === "unauthenticated")
    redirect(managementLoginHref(input));
  if (!result.ok && result.code === "forbidden") redirect("/access-denied");
  return (
    <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <header className="space-y-4">
        <Link
          className="inline-flex h-9 items-center rounded-full border border-border bg-card px-4 text-xs font-semibold text-foreground transition-colors hover:bg-muted"
          href="/rewards/reservations"
        >
          My request history
        </Link>
        <div>
          <span className="text-xs font-semibold tracking-wider text-primary uppercase">
            Rewards · Reservation
          </span>
          <h1 className="mt-1 font-heading text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
            Manage my reservation
          </h1>
        </div>
      </header>
      {result.ok ? (
        <>
          <LifecycleDetailView detail={result.data} mode="member" />
          <nav aria-label="Substitution option pages" className="flex gap-4">
            {input.variantsBefore && (
              <Link
                className="inline-flex min-h-11 items-center text-primary underline"
                href={`/rewards/reservations/manage?${new URLSearchParams({ reservation: result.data.row.id })}`}
              >
                Latest options
              </Link>
            )}
            {result.data.nextVariantCursor && (
              <Link
                className="inline-flex min-h-11 items-center text-primary underline"
                href={`/rewards/reservations/manage?${new URLSearchParams({ reservation: result.data.row.id, variantsBefore: result.data.nextVariantCursor })}`}
              >
                More options
              </Link>
            )}
          </nav>
        </>
      ) : (
        <ErrorState title="Reservation unavailable" message={result.message} />
      )}
    </main>
  );
}
