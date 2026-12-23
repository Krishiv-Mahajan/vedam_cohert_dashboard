import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity/queries/get-user-authorization";
import { AccessDeniedState, ErrorState } from "@/components/shared";
import { canAccessMyContributions } from "@/features/contributions";
import { RecordPullRequestForm } from "@/features/contributions/components/record-pull-request-form";

export const metadata: Metadata = {
  title: "Record a Pull Request (F12) | Vedam Cohort Dashboard",
  description:
    "Record a merged GitHub pull request as contribution evidence for verification.",
};

export default async function RecordPullRequestPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?returnTo=/app/contributions/pull-requests");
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

  if (!canAccessMyContributions(auth)) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <AccessDeniedState
          title="Active enrolment required"
          message="Recording a pull request (F12) is for actively enrolled students. Staff review claims in the verification workspace."
        />
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <div className="mb-6">
        <p className="text-xs font-semibold tracking-wide text-secondary-foreground uppercase">
          Contributions (F12)
        </p>
        <h1 className="mt-1 font-heading text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          Record a pull request
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">
          One pull request at a time. A tracked pull request earns nothing until
          it is merged and a reviewer verifies it.
        </p>
      </div>

      <RecordPullRequestForm />

      <div className="mt-6">
        <Link
          href="/app/contributions"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          My contributions
        </Link>
      </div>
    </main>
  );
}
