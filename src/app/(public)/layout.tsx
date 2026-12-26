import React from "react";
import { PublicHeader, PublicFooter } from "@/components/layout";
import { isPublicApplicationSubmissionOpen } from "@/features/public-content/queries";

export default async function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const applicationsOpen = await isPublicApplicationSubmissionOpen();

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <PublicHeader applicationsOpen={applicationsOpen} />
      <div className="flex-1">{children}</div>
      <PublicFooter />
    </div>
  );
}
