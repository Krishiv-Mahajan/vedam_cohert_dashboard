import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { redirect } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization, SignOutButton } from "@/features/identity";
import {
  getSystemSettings,
  getSystemHealth,
  SystemSettingsView,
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
  const isPlatformAdmin = authResult.activeRoles.some(
    (r) => r.role === "platform_admin",
  );
  const isGovernance = authResult.activeRoles.some(
    (r) => r.role === "governance",
  );

  const canInspect = isPlatformAdmin || isGovernance;

  if (!canInspect) {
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
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-5xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="rounded-2xl border border-rose-200 bg-white p-8 text-center shadow-xs">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-100 text-rose-600">
              <ShieldAlert className="h-6 w-6" />
            </div>
            <h2 className="mt-4 text-lg font-bold text-gray-900">
              Access Restricted to Platform Administrators (A08)
            </h2>
            <p className="mt-2 text-xs text-gray-600">
              Technical infrastructure settings and system health reports
              require an active Platform Administrator or Governance role grant.
            </p>
            <div className="mt-6 flex justify-center gap-4">
              <Link
                href="/settings/profile"
                className="rounded-xl border border-gray-300 px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50"
              >
                &larr; Return to Personal Settings
              </Link>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // 2. Fetch system settings and health
  const { settings, canManageSettings, canInspectSettings } =
    await getSystemSettings();
  const health = await getSystemHealth();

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
            <span className="text-gray-300">|</span>
            <span className="text-xs font-semibold tracking-wide text-purple-900 uppercase">
              System Settings &amp; Health (A08)
            </span>
          </div>

          <div className="flex items-center gap-4">
            <Link
              href="/welcome"
              className="text-xs font-medium text-purple-600 hover:text-purple-700"
            >
              &larr; Back to Dashboard
            </Link>
            <SignOutButton
              variant="outline"
              className="px-3.5 py-1.5 text-xs"
            />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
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
