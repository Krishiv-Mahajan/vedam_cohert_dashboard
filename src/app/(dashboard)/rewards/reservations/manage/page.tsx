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
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-8">
      <Link
        className="inline-flex min-h-11 items-center text-primary underline"
        href="/rewards/reservations"
      >
        My request history
      </Link>
      <h1 className="text-3xl font-semibold">Manage my reservation</h1>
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
