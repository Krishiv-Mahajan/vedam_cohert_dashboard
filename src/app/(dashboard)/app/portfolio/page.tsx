import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity/queries/get-user-authorization";
import { AccessDeniedState, ErrorState } from "@/components/shared";
import {
  PortfolioEditor,
  getMyPortfolio,
  getPortfolioCandidates,
} from "@/features/portfolio";

export const metadata: Metadata = {
  title: "Portfolio (S16 / F25) | Vedam Cohort Dashboard",
  description:
    "Assemble your own evidence into a portfolio. Private until you choose otherwise.",
};

export default async function PortfolioPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?returnTo=/app/portfolio");
  }

  const auth = await getUserAuthorization(supabase, user.id);

  if (auth.error) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <ErrorState
          title="Unable to verify cohort access"
          message="A temporary error occurred while verifying your cohort authorization. Please refresh the page to try again."
        />
      </main>
    );
  }

  if (!auth.isAuthorized) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <AccessDeniedState
          title="Cohort access required"
          message="The portfolio is available to enrolled cohort members and alumni."
        />
      </main>
    );
  }

  const { portfolio, items, error } = await getMyPortfolio();
  const candidates = await getPortfolioCandidates(
    items
      .map((item) => item.sourceId)
      .filter((sourceId) => sourceId.length > 0),
  );

  const { notice } = await searchParams;
  const noticeText = Array.isArray(notice) ? notice[0] : notice;

  return (
    <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold tracking-wide text-secondary-foreground uppercase">
            Portfolio (S16 · F25)
          </p>
          <h1 className="mt-1 font-heading text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Your Portfolio
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">
            Pick the work you want to be known for. It stays private here until
            you ask for it to be published, and each item needs its own consent.
          </p>
        </div>

        <Link
          href="/welcome"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Dashboard
        </Link>
      </div>

      {noticeText ? (
        <p className="mb-4 rounded-lg border border-border bg-secondary/60 px-3 py-2 text-xs text-secondary-foreground">
          {noticeText}
        </p>
      ) : null}

      {error ? (
        <ErrorState title="Unable to load your portfolio" message={error} />
      ) : (
        <PortfolioEditor
          portfolio={portfolio}
          items={items}
          candidates={candidates.candidates}
        />
      )}
    </main>
  );
}
