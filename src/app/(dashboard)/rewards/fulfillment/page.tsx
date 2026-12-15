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
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-8">
      <Link
        className="inline-flex min-h-11 items-center text-primary underline"
        href="/rewards"
      >
        Back to Rewards
      </Link>
      <h1 className="text-3xl font-semibold">Reward fulfillment desk</h1>
      {result.ok ? (
        <FulfillmentView data={result.data} />
      ) : (
        <ErrorState title="Operations unavailable" message={result.message} />
      )}
    </main>
  );
}
