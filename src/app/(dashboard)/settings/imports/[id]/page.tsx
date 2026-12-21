import React from "react";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import {
  getImportJobDetail,
  ImportDetailView,
  canAccessImportsAdmin,
} from "@/features/administration";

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
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const authResult = await getUserAuthorization(supabase, user.id);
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

  return (
    <div className="py-6 sm:py-8">
      {/* Main Content Area */}
      <main className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <ImportDetailView detail={detail} />
      </main>
    </div>
  );
}
