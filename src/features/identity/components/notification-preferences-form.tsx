"use client";

import React, { useState, useTransition } from "react";
import {
  Bell,
  Mail,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  ShieldAlert,
} from "lucide-react";
import {
  NOTIFICATION_CATEGORY_METAS,
  type NotificationPreferenceItem,
} from "../types/preferences";
import { updateNotificationPreferences } from "../actions/update-notification-preferences";

interface NotificationPreferencesFormProps {
  initialPreferences: NotificationPreferenceItem[];
  isD09Resolved: boolean;
}

export function NotificationPreferencesForm({
  initialPreferences,
  isD09Resolved,
}: NotificationPreferencesFormProps) {
  const [preferences, setPreferences] =
    useState<NotificationPreferenceItem[]>(initialPreferences);
  const [isPending, startTransition] = useTransition();
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleToggle = (
    category: NotificationPreferenceItem["category"],
    field: "inAppEnabled" | "emailEnabled",
  ) => {
    setSuccessMessage(null);
    setErrorMessage(null);

    setPreferences((prev) =>
      prev.map((item) => {
        if (item.category !== category) return item;
        return {
          ...item,
          [field]: !item[field],
        };
      }),
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSuccessMessage(null);
    setErrorMessage(null);

    startTransition(async () => {
      const res = await updateNotificationPreferences({ preferences });
      if (res.success) {
        setSuccessMessage("Notification preferences saved successfully.");
      } else {
        setErrorMessage(
          res.error || "Failed to update notification preferences.",
        );
      }
    });
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-6 rounded-2xl border border-border bg-card p-6 shadow-card"
    >
      <div className="flex items-center justify-between border-b border-border pb-4">
        <div>
          <h3 className="flex items-center gap-2 text-lg font-bold text-foreground">
            <Bell className="h-5 w-5 text-purple-600" />
            <span>Notification Channels &amp; Preferences (F27 / F36)</span>
          </h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Customize which events deliver in-app feed alerts and email
            notifications.
          </p>
        </div>
      </div>

      {!isD09Resolved && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-4 text-xs text-amber-800">
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div>
              <strong className="font-semibold text-amber-900">
                Decision D09 Governance Hold:
              </strong>{" "}
              External notification delivery (email) requires an approved policy
              version before it can be activated. In-app notifications are fully
              operational and delivered to your personal dashboard feed.
            </div>
          </div>
        </div>
      )}

      {successMessage && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-800">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          <span>{successMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-800">
          <AlertTriangle className="h-4 w-4 text-rose-600" />
          <span>{errorMessage}</span>
        </div>
      )}

      <div className="divide-y divide-gray-100">
        {preferences.map((pref) => {
          const meta = NOTIFICATION_CATEGORY_METAS[pref.category];
          return (
            <div
              key={pref.category}
              className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="max-w-md">
                <h4 className="text-sm font-semibold text-foreground">
                  {meta?.label || pref.category}
                </h4>
                <p className="text-xs text-muted-foreground">
                  {meta?.description || "Notifications for this category."}
                </p>
              </div>

              <div className="flex items-center gap-6">
                {/* In-App Toggle */}
                <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-foreground">
                  <input
                    type="checkbox"
                    checked={pref.inAppEnabled}
                    onChange={() => handleToggle(pref.category, "inAppEnabled")}
                    className="h-4 w-4 rounded border-border text-purple-600 focus:ring-purple-500"
                  />
                  <span className="flex items-center gap-1">
                    <Bell className="h-3.5 w-3.5 text-muted-foreground" />
                    <span>In-App</span>
                  </span>
                </label>

                {/* Email Toggle */}
                <label
                  className={`flex items-center gap-2 text-xs font-medium ${
                    !isD09Resolved
                      ? "cursor-not-allowed text-muted-foreground"
                      : "cursor-pointer text-foreground"
                  }`}
                  title={
                    !isD09Resolved
                      ? "Decision D09 unresolved: email delivery unavailable"
                      : undefined
                  }
                >
                  <input
                    type="checkbox"
                    checked={pref.emailEnabled}
                    disabled={!isD09Resolved}
                    onChange={() => handleToggle(pref.category, "emailEnabled")}
                    className="h-4 w-4 rounded border-border text-purple-600 focus:ring-purple-500 disabled:opacity-50"
                  />
                  <span className="flex items-center gap-1">
                    <Mail className="h-3.5 w-3.5 text-muted-foreground" />
                    <span>Email</span>
                    {!isD09Resolved && (
                      <span className="text-2xs rounded bg-amber-100 px-1.5 py-0.5 font-semibold text-amber-700">
                        D09 Hold
                      </span>
                    )}
                  </span>
                </label>
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex items-center justify-end border-t border-border pt-4">
        <button
          type="submit"
          disabled={isPending}
          className="inline-flex items-center gap-2 rounded-xl bg-purple-600 px-5 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-purple-700 disabled:opacity-50"
        >
          {isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          <span>Save Preferences</span>
        </button>
      </div>
    </form>
  );
}
