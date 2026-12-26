import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { getDashboardIdentity } from "@/features/identity/queries/get-dashboard-identity";
import { canAccessImportsAdmin } from "@/features/administration/utils/admin-authorization";
import { getGitHubImportJobs } from "@/features/administration/queries/get-github-import-jobs";
import { GitHubImportForm } from "@/features/administration/components/github-import-form";
import { GitHubImportJobActions } from "@/features/administration/components/github-import-job-actions";
import { AccessDeniedState, ErrorState } from "@/components/shared";

export const metadata: Metadata = {
  title: "GitHub Repository Import | Vedam School of Technology",
  description:
    "Stage, approve and run a GitHub repository import for a cohort, with a preview of what will be created and what conflicts.",
};

export default async function GitHubImportPage() {
  const identity = await getDashboardIdentity();
  if (!identity) {
    redirect("/login?returnTo=/settings/imports/github");
  }
  const { user, authResult: auth } = identity;
  const canStageGitHubImport = auth.activeRoles.some(
    (grant) =>
      grant.role === "verification_lead" ||
      (grant.role === "platform_admin" && grant.scope_type === "global"),
  );
  const isImportsAdmin = canAccessImportsAdmin(auth);

  if (!canStageGitHubImport && !isImportsAdmin) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <AccessDeniedState
          title="GitHub imports are staff only"
          message="Staging a GitHub repository import needs a verification lead or platform admin grant; approving one needs an imports administrator."
        />
      </main>
    );
  }

  const { jobs, cohorts, error } = await getGitHubImportJobs();

  return (
    <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <div className="mb-6">
        <Link
          href="/settings/imports"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Imports
        </Link>
        <h1 className="mt-2 font-heading text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          GitHub repository import
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">
          Stages the repositories a cohort&apos;s contributions are read from.
          Staging reads each repository through the App; a second person
          approves, then the run applies one row at a time and can be re-run to
          retry only what failed.
        </p>
      </div>

      <section className="rounded-2xl border border-border bg-card p-5 shadow-xs">
        {canStageGitHubImport ? (
          <GitHubImportForm cohorts={cohorts} />
        ) : (
          <p className="text-sm text-muted-foreground">
            Staging a GitHub import is limited to a verification lead or
            platform admin. As an imports administrator you can approve a staged
            import and read its result below.
          </p>
        )}
      </section>

      <section className="mt-8">
        <h2 className="font-heading text-lg font-semibold text-foreground">
          Recent imports
        </h2>

        {error ? (
          <ErrorState title="Unable to load imports" message={error} />
        ) : jobs.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">
            No GitHub repository imports yet.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-border rounded-2xl border border-border bg-card">
            {jobs.map((job) => (
              <li key={job.id} className="p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-foreground">
                      {job.status.replace("_", " ")}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Staged {new Date(job.createdAt).toLocaleString()}
                      {typeof job.preview.create === "number"
                        ? ` · ${job.preview.create} new, ${job.preview.update} updates, ${job.preview.conflict} conflicts`
                        : ""}
                      {typeof job.checkpoint.applied === "number"
                        ? ` · applied ${job.checkpoint.applied}, failed ${job.checkpoint.failed}`
                        : ""}
                    </p>
                    {job.errorSummary && (
                      <p className="mt-1 text-xs text-rose-700">
                        {job.errorSummary}
                      </p>
                    )}
                  </div>

                  <GitHubImportJobActions
                    jobId={job.id}
                    status={job.status}
                    canApprove={isImportsAdmin && job.requestedBy !== user.id}
                    canRun={canStageGitHubImport || isImportsAdmin}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
