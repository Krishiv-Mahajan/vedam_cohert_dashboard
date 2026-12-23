import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, Scale } from "lucide-react";

import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity/queries/get-user-authorization";
import { AccessDeniedState, EmptyState, ErrorState } from "@/components/shared";
import { getMyPanelAppeals } from "@/features/contributions/queries/get-my-panel-appeals";
import { AppealPanelCard } from "@/features/contributions/components/appeal-panel-card";

export const metadata: Metadata = {
  title: "Appeal Panel (F16) | Vedam Cohort Dashboard",
  description:
    "Appeals assigned to you as an appeals panelist, with their grounds and the decision.",
};

export default async function AppealPanelPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?returnTo=/work/appeals");
  }

  const auth = await getUserAuthorization(supabase, user.id);

  if (auth.error) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <ErrorState
          title="Unable to verify access"
          message="A temporary error occurred while verifying your authorization. Please refresh the page to try again."
        />
      </main>
    );
  }

  const isPanelist = auth.activeRoles.some(
    (grant) => grant.role === "appeals_panel",
  );

  if (!isPanelist) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <AccessDeniedState
          title="Appeals panel only"
          message="This workspace lists the appeals assigned to an appeals panelist. Members file and follow their own appeal on their contributions page."
        />
      </main>
    );
  }

  const { appeals, error } = await getMyPanelAppeals();

  return (
    <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold tracking-wide text-secondary-foreground uppercase">
            Appeal panel (F16)
          </p>
          <h1 className="mt-1 font-heading text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Assigned appeals
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">
            Only appeals you are assigned to, and only while the assignment is
            live. A panelist who made or reviewed the original decision is
            refused by the command, not by this page.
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

      {error ? (
        <ErrorState title="Unable to load appeals" message={error} />
      ) : appeals.length === 0 ? (
        <EmptyState
          icon={Scale}
          title="No appeals assigned to you"
          description="When governance routes an appeal to you, it appears here with its grounds and the decision to record."
        />
      ) : (
        <div className="space-y-4">
          {appeals.map((appeal) => (
            <AppealPanelCard key={appeal.appealId} appeal={appeal} />
          ))}
        </div>
      )}
    </main>
  );
}
