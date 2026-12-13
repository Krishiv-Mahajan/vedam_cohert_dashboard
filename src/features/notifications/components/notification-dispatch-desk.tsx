"use client";

import React, { useState, useTransition } from "react";
import { AlertTriangle, Info, Megaphone, Send, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { dispatchNotification } from "../actions/manage-notifications";
import { normalizeSafeInternalPath } from "../utils/safe-path";
import type {
  DispatchAudienceType,
  NotificationCategory,
  NotificationDispatchDeskData,
  NotificationDispatchHistoryItem,
} from "../types/notifications";

interface NotificationDispatchDeskProps {
  initialData: NotificationDispatchDeskData;
}

export function NotificationDispatchDesk({
  initialData,
}: NotificationDispatchDeskProps) {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [category, setCategory] =
    useState<NotificationCategory>("announcement");
  const [audienceType, setAudienceType] =
    useState<DispatchAudienceType>("all_enrolled");
  const [cohortId, setCohortId] = useState(initialData.cohorts[0]?.id ?? "");
  const [trackId, setTrackId] = useState(initialData.tracks[0]?.id ?? "");
  const [podId, setPodId] = useState(initialData.pods[0]?.id ?? "");
  const [deepLink, setDeepLink] = useState("");
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());

  const [history, setHistory] = useState<NotificationDispatchHistoryItem[]>(
    initialData.history,
  );
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  const missingCohortScope =
    (audienceType === "all_enrolled" || audienceType === "track") && !cohortId;
  const missingPodScope = audienceType === "pod" && !podId;
  const isSendBlocked =
    Boolean(initialData.lookupError) || missingCohortScope || missingPodScope;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);

    if (isSendBlocked) {
      setFeedback({
        type: "error",
        message:
          initialData.lookupError ||
          "Please select a valid target scope before dispatching.",
      });
      return;
    }

    const trimmedDeepLink = deepLink.trim();
    const safeDeepLink = trimmedDeepLink
      ? normalizeSafeInternalPath(trimmedDeepLink)
      : null;
    if (trimmedDeepLink && !safeDeepLink) {
      setFeedback({
        type: "error",
        message:
          "Optional deep link must be a strict same-origin path starting with a single '/'.",
      });
      return;
    }

    startTransition(async () => {
      const res = await dispatchNotification({
        title,
        body,
        category,
        audienceType,
        requestId,
        cohortId: cohortId || null,
        trackId: audienceType === "track" ? trackId : null,
        podId: audienceType === "pod" ? podId : null,
        deepLink: safeDeepLink,
      });

      if (!res.success) {
        // Rotate requestId so any subsequent edit/retry cannot collide with a rejected payload
        setRequestId(crypto.randomUUID());
        setFeedback({
          type: "error",
          message: res.error ?? "Failed to dispatch announcement.",
        });
        return;
      }

      const newHistoryItem: NotificationDispatchHistoryItem = {
        id: crypto.randomUUID(),
        title: title.trim(),
        category,
        neutralPreview: body.trim().slice(0, 280),
        deepLink: trimmedDeepLink || null,
        cohortId: cohortId || null,
        createdAt: new Date().toISOString(),
      };

      setHistory((prev) => [newHistoryItem, ...prev]);
      setTitle("");
      setBody("");
      setDeepLink("");
      setRequestId(crypto.randomUUID());
      setFeedback({
        type: "success",
        message: `Announcement dispatched via in-app channel to ${res.recipientCount ?? 0} recipient(s).`,
      });
    });
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Megaphone className="size-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="font-heading text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              Notification &amp; Announcement Dispatch (A05)
            </h1>
            <p className="text-xs text-slate-500">
              Send targeted in-app announcements to enrolled learners, tracks,
              pods, or staff.
            </p>
          </div>
        </div>
      </div>

      {/* D09 Policy Banner */}
      <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-900">
        <Info
          className="mt-0.5 size-4 shrink-0 text-amber-600"
          aria-hidden="true"
        />
        <div>
          <span className="font-semibold">Channel Policy (Decision D09):</span>{" "}
          <code>in_app</code> delivery is active. External <code>email</code>{" "}
          delivery remains{" "}
          {initialData.isD09Resolved
            ? "enabled by governance."
            : "disabled and policy-gated until Decision D09 is resolved."}
        </div>
      </div>

      {/* Scope Lookup Error Banner */}
      {initialData.lookupError && (
        <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
          <AlertTriangle
            className="mt-0.5 size-4 shrink-0 text-rose-600"
            aria-hidden="true"
          />
          <div>
            <span className="font-semibold">Scope Lookup Failed:</span>{" "}
            {initialData.lookupError}. Dispatching is disabled until target
            cohorts, tracks, and pods load cleanly.
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        {/* Compose Form */}
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs lg:col-span-3"
        >
          <h2 className="font-heading text-base font-bold text-slate-900">
            Compose Announcement
          </h2>

          {feedback && (
            <div
              className={
                feedback.type === "success"
                  ? "rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800"
                  : "rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700"
              }
            >
              {feedback.message}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Category
              </label>
              <select
                value={category}
                onChange={(e) =>
                  setCategory(e.target.value as NotificationCategory)
                }
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-primary focus:outline-none"
              >
                <option value="announcement">Announcement</option>
                <option value="learning">Learning</option>
                <option value="track_pod">Track &amp; Pod</option>
                <option value="rewards">Rewards</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Target Audience
              </label>
              <select
                value={audienceType}
                onChange={(e) =>
                  setAudienceType(e.target.value as DispatchAudienceType)
                }
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-primary focus:outline-none"
              >
                <option value="all_enrolled">All Enrolled Cohort</option>
                <option value="track">Specific Track</option>
                <option value="pod">Specific Pod</option>
                <option value="staff">Staff</option>
              </select>
            </div>
          </div>

          {audienceType !== "staff" && (
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Cohort Scope
              </label>
              <select
                value={cohortId}
                onChange={(e) => setCohortId(e.target.value)}
                required={audienceType !== "pod"}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-primary focus:outline-none"
              >
                {initialData.cohorts.length === 0 ? (
                  <option value="">No cohorts available</option>
                ) : (
                  initialData.cohorts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))
                )}
              </select>
            </div>
          )}

          {audienceType === "track" && (
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Target Track
              </label>
              <select
                value={trackId}
                onChange={(e) => setTrackId(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-primary focus:outline-none"
              >
                {initialData.tracks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {audienceType === "pod" && (
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Target Pod
              </label>
              <select
                value={podId}
                onChange={(e) => setPodId(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-primary focus:outline-none"
              >
                {initialData.pods.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Title
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={200}
              required
              placeholder="e.g., Week 4 Demo Day Schedule Published"
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-primary focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Message Body
            </label>
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={4}
              maxLength={5000}
              required
              placeholder="Write a clear, non-confidential announcement..."
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-primary focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Optional Deep Link Path
            </label>
            <input
              type="text"
              value={deepLink}
              onChange={(e) => setDeepLink(e.target.value)}
              placeholder="/app/missions or /app/pod"
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-primary focus:outline-none"
            />
          </div>

          <div className="pt-2">
            <Button
              type="submit"
              disabled={isPending || isSendBlocked}
              className="gap-1.5 text-xs font-semibold"
            >
              <Send className="size-3.5" aria-hidden="true" />
              {isPending ? "Dispatching..." : "Dispatch In-App Notification"}
            </Button>
          </div>
        </form>

        {/* Live Preview */}
        <div className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs lg:col-span-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 uppercase">
            <Users className="size-3.5" aria-hidden="true" />
            Live In-App Preview
          </div>
          <div className="rounded-xl border border-primary/25 bg-primary/[0.03] p-4">
            <div className="mb-1.5 flex items-center justify-between">
              <span className="rounded-full border border-purple-200 bg-purple-50 px-2 py-0.5 text-[10px] font-semibold text-purple-700">
                {category}
              </span>
              <span className="text-[10px] text-slate-400">Just now</span>
            </div>
            <h3 className="text-sm font-bold text-slate-900">
              {title.trim() || "Announcement Title"}
            </h3>
            <p className="mt-1 text-xs whitespace-pre-wrap text-slate-600">
              {body.trim() ||
                "Your notification message preview will appear here."}
            </p>
            {deepLink.trim() && (
              <p className="mt-2 text-[11px] font-semibold text-primary">
                Link: {deepLink.trim()}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Recent Dispatch History */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
        <h2 className="mb-4 font-heading text-base font-bold text-slate-900">
          Recent Dispatches
        </h2>
        {history.length === 0 ? (
          <p className="text-xs text-slate-500">
            No announcements dispatched yet.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {history.map((item) => (
              <div
                key={item.id}
                className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="text-xs font-bold text-slate-900">
                    {item.title}
                  </p>
                  <p className="line-clamp-1 text-xs text-slate-500">
                    {item.neutralPreview}
                  </p>
                </div>
                <div className="flex items-center gap-2 text-[11px] text-slate-400">
                  <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 font-medium text-slate-600">
                    {item.category}
                  </span>
                  <span>{new Date(item.createdAt).toLocaleString()}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
