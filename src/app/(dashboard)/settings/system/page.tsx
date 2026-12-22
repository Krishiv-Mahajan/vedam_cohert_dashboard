import React from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminSubNav } from "@/components/layout";
import { AccessDeniedState } from "@/components/shared";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import {
  getSystemSettings,
  getSystemHealth,
  SystemSettingsView,
  canAccessSystemAdmin,
  getAdminSubNavCapabilities,
} from "@/features/administration";

export const metadata: Metadata = {
  title:
    "System Settings & Configuration (F36 / A08) | Vedam School of Technology",
  description:
    "Review technical infrastructure configuration, integration parameters, and live system health.",
};

export default async function SettingsSystemPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  // 1. Evaluate user authorization & roles
  const authResult = await getUserAuthorization(supabase, user.id);
  if (!canAccessSystemAdmin(authResult)) {
    return (
      <AccessDeniedState
        title="System Operations Restricted"
        message="Only global Platform Admins (SYS) or Governance (GOV) can access System Settings & Health (A08)."
      />
    );
  }

  const navCapabilities = getAdminSubNavCapabilities(authResult);

  // 2. Fetch system settings and health
  const { settings, canManageSettings, canInspectSettings } =
    await getSystemSettings();
  const health = await getSystemHealth();

  return (
    <div className="py-6 sm:py-8">
      {/* Main Content */}
      <main className="mx-auto max-w-6xl space-y-6 px-4 sm:px-6 lg:px-8">
        <AdminSubNav className="mb-6" capabilities={navCapabilities} />

        {/* Title */}
        <div className="mb-6">
          <h1 className="font-heading text-xl font-bold tracking-tight text-foreground sm:text-2xl">
            System Settings &amp; Health (A08)
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Review technical infrastructure configuration, integration
            parameters, and live system health.
          </p>
        </div>

        <SystemSettingsView
          settings={settings}
          health={health}
          canManageSettings={canManageSettings}
          canInspectSettings={canInspectSettings}
        />
      </main>
    </div>
  );
}
