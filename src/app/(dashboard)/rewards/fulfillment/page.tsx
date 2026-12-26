import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ErrorState } from "@/components/shared/ErrorState";
import { loadFulfillmentDesk } from "@/features/rewards/queries/load-fulfillment";
import { FulfillmentView } from "@/features/rewards/components/fulfillment-view";
export const metadata = { title: "Reward fulfillment | Vedam Cohort" };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const result = await loadFulfillmentDesk(
    await createClient(),
    await searchParams,
  );
  if (!result.ok && result.code === "unauthenticated")
    redirect("/login?returnTo=%2Frewards%2Ffulfillment");
  if (!result.ok && result.code === "forbidden") redirect("/access-denied");
  return (
    <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <header className="space-y-4">
        <Link
          className="inline-flex h-9 items-center rounded-full border border-border bg-card px-4 text-xs font-semibold text-foreground transition-colors hover:bg-muted"
          href="/rewards"
        >
          Back to Rewards
        </Link>
        <div>
          <span className="text-xs font-semibold tracking-wider text-primary uppercase">
            Rewards · Fulfillment
          </span>
          <h1 className="mt-1 font-heading text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
            Reward fulfillment desk
          </h1>
        </div>
      </header>
      {result.ok ? (
        <FulfillmentView data={result.data} />
      ) : (
        <ErrorState title="Operations unavailable" message={result.message} />
      )}
    </main>
  );
}
