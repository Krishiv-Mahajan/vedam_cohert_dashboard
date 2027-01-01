import React from "react";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getDashboardIdentity } from "@/features/identity/queries/get-dashboard-identity";
import { getImportJobDetail } from "@/features/administration/queries/get-import-job-detail";
import { ImportDetailView } from "@/features/administration/components/import-detail-view";
import { canAccessImportsAdmin } from "@/features/administration/utils/admin-authorization";

interface ImportDetailPageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({
  params,
}: ImportDetailPageProps): Promise<Metadata> {
  const { id } = await params;
  const detail = await getImportJobDetail(id);

  if (!detail) {
    return {
      title: "Import Job Not Found | Vedam School of Technology",
    };
  }

  return {
    title: `Import ${detail.job.sourceReference} (${detail.job.status}) | Vedam School of Technology`,
    description: `Audit staged data rows and reconciliation diffs for ${detail.job.sourceReference}.`,
  };
}

export default async function ImportDetailPage({
  params,
}: ImportDetailPageProps) {
  const { id } = await params;
  const identity = await getDashboardIdentity();
  if (!identity) {
    redirect("/login");
  }
  const { authResult } = identity;

  if (!canAccessImportsAdmin(authResult)) {
    redirect("/access-denied");
  }

  const detail = await getImportJobDetail(id);

  if (!detail) {
    notFound();
  }

  if (
    detail.job.cohortId &&
    !canAccessImportsAdmin(authResult, detail.job.cohortId)
  ) {
    redirect("/access-denied");
  }

  const { data: approverRows } = await identity.supabase.rpc(
    "list_eligible_import_approvers",
    { p_job_id: id },
  );

  const eligibleApprovers = Array.isArray(approverRows)
    ? approverRows.map((row) => ({
        userId: row.user_id,
        displayName: row.display_name,
        role: row.role,
      }))
    : [];

  return (
    <div className="py-6 sm:py-8">
      {/* Main Content Area */}
      <main className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <ImportDetailView
          detail={detail}
          eligibleApprovers={eligibleApprovers}
        />
      </main>
    </div>
  );
}
