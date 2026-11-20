import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import {
  getImportJobDetail,
  ImportDetailView,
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

  const detail = await getImportJobDetail(id);

  if (!detail) {
    notFound();
  }

  return (
    <div className="min-h-screen bg-[#FAF8FF]">
      {/* Top Header */}
      <header className="border-b border-purple-100 bg-white/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <Link href="/welcome">
              <Image
                src="/brand/vedam-logo.png"
                alt="Vedam School of Technology"
                width={140}
                height={40}
                className="h-8 w-auto object-contain"
                priority
              />
            </Link>
            <span className="text-zinc-300">|</span>
            <span className="text-xs font-semibold tracking-wide text-purple-900 uppercase">
              Import Reconciliation Inspector
            </span>
          </div>

          <div className="flex items-center gap-4">
            <Link
              href="/settings/imports"
              className="flex items-center gap-1.5 text-xs font-medium text-zinc-600 hover:text-purple-900"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Imports</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        <ImportDetailView detail={detail} />
      </main>
    </div>
  );
}
