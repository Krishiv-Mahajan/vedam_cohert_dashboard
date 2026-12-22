import React from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import {
  getSystemSettings,
  getSystemHealth,
  SystemSettingsView,
  canAccessSystemAdmin,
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
