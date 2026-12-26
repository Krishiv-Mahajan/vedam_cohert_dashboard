import React from "react";
import { getDashboardIdentity } from "@/features/identity/queries/get-dashboard-identity";
import { getAdminSubNavCapabilities } from "@/features/administration/utils/admin-authorization";
import { SettingsSidebar } from "@/components/layout/SettingsSidebar";

export default async function SettingsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const identity = await getDashboardIdentity();
  const capabilities = identity
    ? getAdminSubNavCapabilities(identity.authResult)
    : undefined;

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6 lg:flex-row lg:items-start lg:gap-8 lg:px-8 lg:py-8">
      <SettingsSidebar capabilities={capabilities} />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
