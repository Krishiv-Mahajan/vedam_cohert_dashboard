import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getDashboardIdentity } from "@/features/identity/queries/get-dashboard-identity";
import { AccessDeniedState, ErrorState } from "@/components/shared";
import { RecognitionBoard } from "@/features/recognition/components/recognition-board";
import { RecognitionConsentCard } from "@/features/recognition/components/recognition-consent-card";
import {
  getOwnRecognitionPreference,
  getRecognitionBoard,
} from "@/features/recognition/queries/get-recognition";

export const metadata: Metadata = {
  title: "Recognition | Vedam School of Technology",
  description:
    "See verified contribution XP, your own counted contributions, and where you stand in the current recognition period.",
};

export default async function RecognitionPage() {
  const identity = await getDashboardIdentity();
  if (!identity) {
    redirect("/login?returnTo=/app/recognition");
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
          message="Recognition is available to enrolled cohort members and alumni."
        />
      </main>
    );
  }

  const [{ period, entries, own, error }, preference] = await Promise.all([
    getRecognitionBoard(),
    getOwnRecognitionPreference(),
  ]);

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold tracking-wider text-primary uppercase">
            Recognition
          </p>
          <h1 className="mt-1 font-heading text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
            Verified Contributions
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">
            Where the current recognition period stands, and what of yours
            counts toward it.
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

      <RecognitionConsentCard
        initialConsent={preference.publicIdentityConsent}
        initialConsentedAt={preference.consentedAt}
      />

      {error ? (
        <ErrorState title="Unable to load recognition" message={error} />
      ) : period === null ? (
        <div className="rounded-xl border border-dashed border-border px-4 py-10 text-center">
          <p className="font-heading text-sm font-semibold text-foreground">
            No recognition period is open
          </p>
          <p className="mx-auto mt-1 max-w-md text-xs text-muted-foreground">
            Recognition periods are published after they are approved. When one
            is published for your cohort, its board and your counted
            contributions appear here.
          </p>
        </div>
      ) : (
        <RecognitionBoard period={period} entries={entries} own={own} />
      )}
    </main>
  );
}
