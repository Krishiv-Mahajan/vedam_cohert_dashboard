import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/shared/ErrorState";
import { loadOwnWallet } from "@/features/rewards/queries/load-own-wallet";
import { getWalletAccess } from "@/features/rewards/queries/get-wallet-access";
import { WalletView } from "@/features/rewards/components/wallet-view";
import { getMyAwards } from "@/features/contributions/queries/get-my-awards";
import { ContributionAwardCard } from "@/features/contributions/components/contribution-award-card";

export const metadata = { title: "My Wallet | Vedam Cohort" };

export default async function WalletPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const supabase = await createClient();
  const access = await getWalletAccess(supabase);
  if (access === "unauthenticated")
    redirect("/login?returnTo=%2Frewards%2Fwallet");
  if (access === "forbidden") redirect("/access-denied");
  // Never read wallet data when the capability lookup itself failed.
  const result =
    access === "unavailable"
      ? {
          ok: false as const,
          code: "unavailable" as const,
          message: "Your wallet could not be loaded. Please try again.",
        }
      : await loadOwnWallet(supabase, await searchParams);
  const { awards } = await getMyAwards();
  if (!result.ok && result.code === "unauthenticated")
    redirect("/login?returnTo=%2Frewards%2Fwallet");
  return (
    <main className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      <header className="space-y-4">
        <Button asChild variant="outline" size="sm" className="rounded-full">
          <Link href="/rewards">
            <ArrowLeft aria-hidden="true" />
            Rewards
          </Link>
        </Button>
        <div>
          <span className="text-xs font-semibold tracking-wider text-primary uppercase">
            Rewards · Wallet
          </span>
          <h1 className="mt-1 font-heading text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
            My wallet
          </h1>
          <p className="mt-1 text-sm text-muted-foreground sm:text-base">
            Understand your contribution recognition, reward balance and
            reservations.
          </p>
        </div>
      </header>
      {result.ok ? (
        <WalletView data={result.data} />
      ) : (
        <div className="space-y-4">
          <ErrorState
            title={
              result.code === "invalid_query"
                ? "Invalid wallet link"
                : "Wallet unavailable"
            }
            message={result.message}
          />
          <Button asChild variant="outline">
            <Link href="/rewards/wallet">Open latest wallet entries</Link>
          </Button>
        </div>
      )}

      {awards.length > 0 && (
        <section className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold tracking-tight">
              Contribution awards
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              One award per verified pull request. A shared award pays each
              author their own share, and a correction appends a linked reversal
              rather than changing what was posted.
            </p>
          </div>
          <div className="space-y-4">
            {awards.map((award) => (
              <ContributionAwardCard key={award.awardId} award={award} />
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
