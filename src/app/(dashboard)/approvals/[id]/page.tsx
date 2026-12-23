import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, Inbox } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/EmptyState";
import { getDashboardIdentity } from "@/features/identity/queries/get-dashboard-identity";
import { getApprovalRequestDetail } from "@/features/administration/queries/get-approval-request-detail";
import { ApprovalRequestDetailView } from "@/features/administration/components/approval-request-detail";
import { isAuthorizedForApprovals } from "@/features/administration/utils/approvals-authorization";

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
  const identity = await getDashboardIdentity();
  if (!identity) {
    redirect("/login");
  }
  const { authResult } = identity;

  if (!isAuthorizedForApprovals(authResult)) {
    redirect("/access-denied");
  }

  const { id } = await params;
  const request = await getApprovalRequestDetail(id);

  if (!request) {
    return (
      <div className="py-12">
        <main className="mx-auto max-w-xl px-4 text-center sm:px-6">
          <EmptyState
            icon={Inbox}
            title="Approval Request Not Found"
            description="This request does not exist, or your account does not have authorization under row-level security to view its details."
            action={
              <Button
                asChild
                variant="outline"
                size="sm"
                className="gap-1.5 text-xs"
              >
                <Link href="/approvals">
                  <ArrowLeft className="h-4 w-4" />
                  Return to Inbox
                </Link>
              </Button>
            }
          />
        </main>
      </div>
    );
  }

  return (
    <div className="py-6 sm:py-8">
      {/* Main Content Area */}
      <main className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        <ApprovalRequestDetailView request={request} />
      </main>
    </div>
  );
}
