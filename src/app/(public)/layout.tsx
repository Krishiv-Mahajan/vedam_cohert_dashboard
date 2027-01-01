import React from "react";
import { PublicHeader, PublicFooter } from "@/components/layout";
import {
  isPublicApplicationSubmissionOpen,
  isPublicSessionSignedIn,
} from "@/features/public-content/queries";

export default async function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [applicationsOpen, isSignedIn] = await Promise.all([
    isPublicApplicationSubmissionOpen(),
    isPublicSessionSignedIn(),
  ]);

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <PublicHeader
        applicationsOpen={applicationsOpen}
        isSignedIn={isSignedIn}
      />
      <div className="flex-1">{children}</div>
      <PublicFooter />
    </div>
  );
}
