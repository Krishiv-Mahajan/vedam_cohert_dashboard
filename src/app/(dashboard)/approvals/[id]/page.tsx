import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { redirect } from "next/navigation";
import { ArrowLeft, Inbox } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import {
  getApprovalRequestDetail,
  ApprovalRequestDetailView,
} from "@/features/administration";

interface ApprovalDetailPageProps {
  params: Promise<{
    id: string;
  }>;
}

export async function generateMetadata({
  params,
}: ApprovalDetailPageProps): Promise<Metadata> {
  const { id } = await params;
  const request = await getApprovalRequestDetail(id);

  if (!request) {
    return {
      title: "Approval Request Not Found | Vedam School of Technology",
    };
  }

  return {
    title: `${request.title} | Operational Approvals (F38)`,
    description:
      request.summary ?? "Review operational approval request details.",
  };
}

export default async function ApprovalDetailPage({
  params,
}: ApprovalDetailPageProps) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { id } = await params;
  const request = await getApprovalRequestDetail(id);

  if (!request) {
    return (
      <div className="min-h-screen bg-[#FAF8FF]">
        <header className="border-b border-purple-100 bg-white/80 backdrop-blur-md">
          <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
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
              <span className="text-gray-300">|</span>
              <span className="text-xs font-semibold tracking-wide text-purple-900 uppercase">
                Operations & Governance (F38)
              </span>
            </div>
            <div className="flex items-center gap-4">
              <Link
                href="/approvals"
                className="text-xs font-medium text-purple-600 hover:text-purple-700"
              >
                &larr; Back to Approvals Inbox
              </Link>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-xl px-4 py-16 text-center sm:px-6">
          <div className="rounded-xl border border-border bg-card p-10 shadow-sm">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-muted">
              <Inbox className="h-6 w-6 text-muted-foreground" />
            </div>
            <h1 className="mt-4 text-lg font-bold text-foreground">
              Approval Request Not Found
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              This request does not exist, or your account does not have
              authorization under row-level security to view its details.
            </p>
            <div className="mt-6">
              <Link href="/approvals">
                <Button variant="outline" size="sm" className="gap-1.5 text-xs">
                  <ArrowLeft className="h-4 w-4" />
                  Return to Inbox
                </Button>
              </Link>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF8FF]">
      {/* Top Header */}
      <header className="border-b border-purple-100 bg-white/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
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
            <span className="text-gray-300">|</span>
            <span className="text-xs font-semibold tracking-wide text-purple-900 uppercase">
              Operations & Governance (F38)
            </span>
          </div>

          <div className="flex items-center gap-4">
            <Link
              href="/approvals"
              className="text-xs font-medium text-purple-600 hover:text-purple-700"
            >
              &larr; Back to Approvals Inbox
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
        <ApprovalRequestDetailView request={request} />
      </main>
    </div>
  );
}
