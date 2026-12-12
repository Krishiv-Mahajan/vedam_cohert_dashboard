"use client";

import React, { useState, useTransition } from "react";
import Link from "next/link";
import {
  Bell,
  Check,
  CheckCheck,
  ExternalLink,
  Info,
  Lock,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  markAllNotificationsRead,
  markNotificationRead,
} from "../actions/manage-notifications";
import type {
  NotificationInboxItem,
  NotificationsInboxData,
} from "../types/notifications";

interface NotificationsInboxProps {
  initialData: NotificationsInboxData;
}

type FilterTab =
  "all" | "unread" | "learning" | "track_pod" | "rewards" | "announcement";

const CATEGORY_LABELS: Record<string, string> = {
  learning: "Learning",
  track_pod: "Track & Pod",
  rewards: "Rewards",
  announcement: "Announcement",
};

const CATEGORY_BADGE_STYLES: Record<string, string> = {
  learning: "border-blue-200 bg-blue-50 text-blue-700",
  track_pod: "border-emerald-200 bg-emerald-50 text-emerald-700",
  rewards: "border-amber-200 bg-amber-50 text-amber-700",
  announcement: "border-purple-200 bg-purple-50 text-purple-700",
};

function getCategoryLabel(category: string): string {
  return CATEGORY_LABELS[category] ?? category;
}

export function NotificationsInbox({ initialData }: NotificationsInboxProps) {
  const [items, setItems] = useState<NotificationInboxItem[]>(
    initialData.items,
  );
  const [activeTab, setActiveTab] = useState<FilterTab>("all");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const unreadCount = items.filter((item) => !item.readAt).length;

  const filteredItems = items.filter((item) => {
    if (activeTab === "unread") return !item.readAt;
    if (activeTab === "all") return true;
    return item.category === activeTab;
  });

  function handleMarkRead(recipientId: string) {
    setErrorMsg(null);
    startTransition(async () => {
      const res = await markNotificationRead(recipientId);
      if (!res.success) {
        setErrorMsg(res.error ?? "Failed to mark notification as read.");
        return;
      }
      const nowIso = new Date().toISOString();
      setItems((prev) =>
        prev.map((item) =>
          item.recipientId === recipientId ? { ...item, readAt: nowIso } : item,
        ),
      );
    });
  }

  function handleMarkAllRead() {
    setErrorMsg(null);
    startTransition(async () => {
      const res = await markAllNotificationsRead();
      if (!res.success) {
        setErrorMsg(res.error ?? "Failed to mark all notifications as read.");
        return;
      }
      const nowIso = new Date().toISOString();
      setItems((prev) =>
        prev.map((item) => ({
          ...item,
          readAt: item.readAt ?? nowIso,
        })),
      );
    });
  }

  const tabs: { id: FilterTab; label: string }[] = [
    { id: "all", label: `All (${items.length})` },
    { id: "unread", label: `Unread (${unreadCount})` },
    { id: "learning", label: "Learning" },
    { id: "track_pod", label: "Track & Pod" },
    { id: "rewards", label: "Rewards" },
    { id: "announcement", label: "Announcement" },
  ];

  return (
    <div className="space-y-6">
      {/* Header & Bulk Actions */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="flex size-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Bell className="size-4.5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="font-heading text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                Notifications Inbox
              </h1>
              <p className="text-xs text-slate-500">
                In-app updates for your missions, pod placement, rewards, and
                cohort announcements.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/settings/profile"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            Preferences
          </Link>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isPending || unreadCount === 0}
            onClick={handleMarkAllRead}
            className="gap-1.5 text-xs font-semibold"
          >
            <CheckCheck className="size-3.5" aria-hidden="true" />
            Mark All Read
          </Button>
        </div>
      </div>

      {/* D09 Email Gate Notice */}
      {!initialData.isD09Resolved && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-900">
          <Info
            className="mt-0.5 size-4 shrink-0 text-amber-600"
            aria-hidden="true"
          />
          <div>
            <span className="font-semibold">In-App Delivery Active:</span>{" "}
            External email notification channels remain policy-gated until
            governance Decision <span className="font-semibold">D09</span> is
            resolved. All cohort updates are delivered directly here.
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
          {errorMsg}
        </div>
      )}

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              "rounded-full px-3.5 py-1.5 text-xs font-semibold transition",
              activeTab === tab.id
                ? "bg-slate-900 text-white"
                : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Notifications List */}
      {filteredItems.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-10 text-center">
          <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
            <Sparkles className="size-6" aria-hidden="true" />
          </div>
          <h2 className="font-heading text-sm font-bold text-slate-900">
            {activeTab === "unread"
              ? "You're all caught up"
              : "No notifications yet"}
          </h2>
          <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
            {activeTab === "unread"
              ? "You have no unread notifications in this view."
              : "Notifications about missions, pod updates, rewards, and announcements will appear here."}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredItems.map((item) => {
            const isUnread = !item.readAt;
            const badgeStyle =
              CATEGORY_BADGE_STYLES[item.category] ??
              "border-slate-200 bg-slate-50 text-slate-700";

            return (
              <div
                key={item.recipientId}
                className={cn(
                  "rounded-2xl border p-5 transition",
                  isUnread
                    ? "border-primary/30 bg-primary/[0.03] shadow-xs"
                    : "border-slate-200/80 bg-white",
                )}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      {isUnread && (
                        <span className="inline-block size-2 rounded-full bg-primary" />
                      )}
                      <span
                        className={cn(
                          "inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                          badgeStyle,
                        )}
                      >
                        {getCategoryLabel(item.category)}
                      </span>
                      {item.sensitivity === "confidential" && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                          <Lock className="size-2.5" aria-hidden="true" />
                          Confidential
                        </span>
                      )}
                      <span className="text-[11px] text-slate-400">
                        {new Date(item.createdAt).toLocaleString()}
                      </span>
                    </div>

                    <h3 className="text-sm font-bold text-slate-900">
                      {item.title}
                    </h3>

                    <p className="text-xs leading-relaxed text-slate-600">
                      {item.body ?? item.neutralPreview}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {item.deepLink && (
                      <Link
                        href={item.deepLink}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                      >
                        Open
                        <ExternalLink className="size-3" aria-hidden="true" />
                      </Link>
                    )}
                    {isUnread && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isPending}
                        onClick={() => handleMarkRead(item.recipientId)}
                        className="gap-1 text-xs font-semibold"
                      >
                        <Check className="size-3.5" aria-hidden="true" />
                        Mark Read
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
