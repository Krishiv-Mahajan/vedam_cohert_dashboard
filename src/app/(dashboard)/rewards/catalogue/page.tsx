import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/shared/ErrorState";
import { loadRewardCatalogue } from "@/features/rewards/queries/load-reward-catalogue";
import { CatalogueView } from "@/features/rewards/components/catalogue-view";

export const metadata = { title: "Rewards Catalogue | Vedam Cohort" };
export default async function CataloguePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const result = await loadRewardCatalogue(
    await createClient(),
    await searchParams,
  );
  if (!result.ok && result.code === "unauthenticated")
    redirect("/login?returnTo=%2Frewards%2Fcatalogue");
  if (!result.ok && result.code === "forbidden") redirect("/access-denied");
  return (
    <main className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      <header className="space-y-4">
        <Button asChild variant="outline" size="sm" className="rounded-full">
          <Link href="/rewards">Back to Rewards</Link>
        </Button>
        <div>
          <span className="text-xs font-semibold tracking-wider text-primary uppercase">
            Rewards · Catalogue
          </span>
          <h1 className="mt-1 font-heading text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
            Rewards catalogue
          </h1>
          <p className="mt-1 text-sm text-muted-foreground sm:text-base">
            Browse confirmed merchandise, passes and sponsored benefits.
          </p>
        </div>
      </header>
      {result.ok ? (
        <CatalogueView data={result.data} />
      ) : (
        <div className="space-y-4">
          <ErrorState
            title={
              result.code === "invalid_query"
                ? "Invalid catalogue link"
                : "Catalogue unavailable"
            }
            message={result.message}
          />
          <Button asChild variant="outline" className="min-h-11">
            <Link href="/rewards/catalogue">Open catalogue</Link>
          </Button>
        </div>
      )}
    </main>
  );
}
