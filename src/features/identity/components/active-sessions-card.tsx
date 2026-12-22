"use client";

import React, { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Laptop,
  Shield,
  Clock,
  LogOut,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Info,
} from "lucide-react";
import type { SessionInfo } from "../types/preferences";
import { revokeSessions } from "../actions/revoke-sessions";

interface ActiveSessionsCardProps {
  currentSession: SessionInfo | null;
  providerNotice: {
    notice: string;
  };
}

export function ActiveSessionsCard({
  currentSession,
  providerNotice,
}: ActiveSessionsCardProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleRevokeOthers = () => {
    if (
      !window.confirm(
        "Are you sure you want to sign out of all other devices? This will invalidate all active sessions except this browser.",
      )
    ) {
      return;
    }

    setActionMessage(null);
    setErrorMessage(null);

    startTransition(async () => {
      const res = await revokeSessions("others");
      if (res.success) {
        setActionMessage(
          res.message || "All other sessions have been successfully revoked.",
        );
      } else {
        setErrorMessage(res.error || "Failed to revoke sessions.");
      }
    });
  };

  const handleGlobalSignOut = () => {
    if (
      !window.confirm(
        "Are you sure you want to sign out everywhere? You will need to sign back in on this device.",
      )
    ) {
      return;
    }

    setActionMessage(null);
    setErrorMessage(null);

    startTransition(async () => {
      const res = await revokeSessions("global");
      if (res.success) {
        router.push("/login");
      } else {
        setErrorMessage(res.error || "Failed to complete global sign-out.");
      }
    });
  };

  return (
    <div className="space-y-6 rounded-2xl border border-border bg-card p-6 shadow-card">
      <div className="flex items-center justify-between border-b border-border pb-4">
        <div>
          <h3 className="flex items-center gap-2 text-lg font-bold text-foreground">
            <Shield className="h-5 w-5 text-purple-600" />
            <span>Active Sessions &amp; Device Access (F36 / X02)</span>
          </h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Review your current authenticated session and manage security
            credentials across devices.
          </p>
        </div>
      </div>

      {actionMessage && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-800">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          <span>{actionMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-800">
          <AlertCircle className="h-4 w-4 text-rose-600" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Current Session Card */}
      {currentSession ? (
        <div className="rounded-xl border border-purple-100 bg-purple-50/50 p-4">
          <div className="flex items-start justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-purple-200 bg-card text-purple-600 shadow-card">
                <Laptop className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-foreground">
                    Current Device Session
                  </span>
                  <span className="text-2xs inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700 ring-1 ring-emerald-200">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    Active Now
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">
                  Authenticated via{" "}
                  <strong className="text-foreground capitalize">
                    {currentSession.provider}
                  </strong>{" "}
                  ({currentSession.email})
                </p>
                <div className="text-2xs flex flex-wrap items-center gap-x-4 gap-y-1 text-muted-foreground">
                  <span className="flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    Last active:{" "}
                    {currentSession.lastSignInAt
                      ? new Date(currentSession.lastSignInAt).toLocaleString(
                          "en-IN",
                          {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                            hour12: false,
                            timeZone: "Asia/Kolkata",
                          },
                        ) + " IST"
                      : "Recently"}
                  </span>
                  {currentSession.expiresAt && (
                    <span>
                      Token expires:{" "}
                      {new Date(currentSession.expiresAt).toLocaleTimeString(
                        "en-IN",
                        {
                          hour: "2-digit",
                          minute: "2-digit",
                          hour12: false,
                          timeZone: "Asia/Kolkata",
                        },
                      )}{" "}
                      IST
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-border bg-muted p-4 text-xs text-muted-foreground">
          No active session detected.
        </div>
      )}

      {/* Provider Architecture & Limitation Notice */}
      <div className="rounded-xl border border-border bg-muted p-4 text-xs text-muted-foreground">
        <div className="flex items-start gap-2.5">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
          <div className="space-y-1">
            <span className="font-semibold text-foreground">
              Provider Session Model:
            </span>
            <p className="text-2xs leading-relaxed text-muted-foreground">
              {providerNotice.notice}
            </p>
          </div>
        </div>
      </div>

      {/* Session Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border pt-4">
        <div>
          <span className="text-xs font-medium text-muted-foreground">
            Suspect unauthorized access?
          </span>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={isPending}
            onClick={handleRevokeOthers}
            className="inline-flex items-center gap-2 rounded-xl border border-border bg-card px-4 py-2 text-xs font-semibold text-foreground shadow-card hover:bg-muted disabled:opacity-50"
          >
            {isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Shield className="h-3.5 w-3.5 text-purple-600" />
            )}
            <span>Revoke Other Sessions</span>
          </button>

          <button
            type="button"
            disabled={isPending}
            onClick={handleGlobalSignOut}
            className="inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700 shadow-card hover:bg-rose-100 disabled:opacity-50"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out Everywhere</span>
          </button>
        </div>
      </div>
    </div>
  );
}
