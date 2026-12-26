import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getDashboardIdentity } from "@/features/identity/queries/get-dashboard-identity";
import { AccessDeniedState, ErrorState } from "@/components/shared";
import { PortfolioEditor } from "@/features/portfolio/components/portfolio-editor";
import { getMyPortfolio } from "@/features/portfolio/queries/get-my-portfolio";
import { getPortfolioCandidates } from "@/features/portfolio/queries/get-portfolio-candidates";

export const metadata: Metadata = {
  title: "Portfolio | Vedam School of Technology",
  description:
    "Assemble your own evidence into a portfolio. Preview public fields, give item-level consent, and withdraw at any time.",
};

export default async function PortfolioPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const identity = await getDashboardIdentity();
  if (!identity) {
    redirect("/login?returnTo=/app/portfolio");
  }
  const { authResult: auth } = identity;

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

  const { portfolio, items, consentPolicy, error } = await getMyPortfolio();
  const candidates = await getPortfolioCandidates(
    items
      .map((item) => item.sourceId)
      .filter((sourceId) => sourceId.length > 0),
  );

  const { notice } = await searchParams;
  const noticeText = Array.isArray(notice) ? notice[0] : notice;

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold tracking-wider text-primary uppercase">
            Portfolio
          </p>
          <h1 className="mt-1 font-heading text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
            Your Portfolio
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">
            Pick the work you want to be known for. Preview exactly what would
            become public, give item-level consent, and withdraw at any time.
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
          consentPolicy={consentPolicy}
        />
      )}
    </main>
  );
}
