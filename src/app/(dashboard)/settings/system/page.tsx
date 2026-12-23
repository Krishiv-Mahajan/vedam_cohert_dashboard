import React from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getDashboardIdentity } from "@/features/identity/queries/get-dashboard-identity";
import { getSystemSettings } from "@/features/administration/queries/get-system-settings";
import { getSystemHealth } from "@/features/administration/queries/get-system-health";
import { SystemSettingsView } from "@/features/administration/components/system-settings-view";
import { canAccessSystemAdmin } from "@/features/administration/utils/admin-authorization";

export const metadata: Metadata = {
  title:
    "System Settings & Configuration (F36 / A08) | Vedam School of Technology",
  description:
    "Review technical infrastructure configuration, integration parameters, and live system health.",
};

export default async function SettingsSystemPage() {
  const identity = await getDashboardIdentity();
  if (!identity) {
    redirect("/login");
  }
  const { authResult } = identity;

  if (!canAccessSystemAdmin(authResult)) {
    redirect("/access-denied");
  }

  // 2. Fetch system settings and health
  const { settings, canManageSettings, canInspectSettings } =
    await getSystemSettings();
  const health = await getSystemHealth();

  return (
    <div className="flex flex-col gap-6">
      {/* Page Header */}
      <section className="flex flex-col gap-1">
        <span className="text-xs font-semibold tracking-wider text-primary uppercase">
          Settings · System
        </span>
        <h1 className="font-heading text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
          System State &amp; Health
        </h1>
        <p className="text-sm text-muted-foreground sm:text-base">
          Review technical infrastructure configuration, integration parameters,
          and live system health.
        </p>
      </section>

      <SystemSettingsView
        settings={settings}
        health={health}
        canManageSettings={canManageSettings}
        canInspectSettings={canInspectSettings}
      />
    </div>
  );
}
