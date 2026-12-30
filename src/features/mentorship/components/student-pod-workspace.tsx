"use client";

import React, { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  Users,
  AlertCircle,
  CheckCircle2,
  Clock,
  MessageSquare,
  Plus,
  ShieldCheck,
  Calendar,
  MapPin,
} from "lucide-react";
import {
  createBlocker,
  closeOwnBlocker,
  postBlockerUpdate,
} from "../actions/manage-blockers";
import {
  bookOfficeHour,
  cancelOfficeHourBooking,
} from "../actions/manage-office-hours";
import type { StudentPodWorkspaceData, BlockerStatus } from "../types/blockers";

interface StudentPodWorkspaceProps {
  data: StudentPodWorkspaceData;
}

const STATUS_BADGE: Record<BlockerStatus, string> = {
  open: "bg-amber-50 text-amber-800 ring-1 ring-amber-200/80 ring-inset",
  in_progress:
    "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200/80 ring-inset",
  escalated: "bg-rose-50 text-rose-700 ring-1 ring-rose-200/80 ring-inset",
  resolved:
    "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80 ring-inset",
  closed: "bg-slate-100 text-slate-600 ring-1 ring-slate-200/80 ring-inset",
};

export function StudentPodWorkspace({ data }: StudentPodWorkspaceProps) {
  const router = useRouter();
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [showLogForm, setShowLogForm] = useState(false);

  // New blocker form
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("Technical / Setup");
  const [severity, setSeverity] = useState("Medium");
  const [missionLink, setMissionLink] = useState("");
  const [description, setDescription] = useState("");

  // Commenting state
  const [commentByBlocker, setCommentByBlocker] = useState<
    Record<string, string>
  >({});
  const [loading, setLoading] = useState(false);
  const [officeHourBusyId, setOfficeHourBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const filteredBlockers = useMemo(() => {
    if (statusFilter === "all") return data.blockers;
    return data.blockers.filter((b) => b.status === statusFilter);
  }, [data.blockers, statusFilter]);

  if (!data.pod) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            My Pod
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {data.cohortName} ({data.cohortCode})
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-8 shadow-xs">
          <div className="flex items-start gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <Clock className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Pod Assignment Pending (Days 1–28 Readiness Phase)
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                {data.placedTrack
                  ? `You are placed in ${data.placedTrack.trackName} (${data.placedTrack.trackCode}). Your Track Lead is forming mixed-year pods and will assign you to an active pod shortly.`
                  : "Complete your readiness milestones, discovery demonstrations, and station trials. Once your primary track is confirmed, you will be assigned to a pod with a dedicated Pod Mentor."}
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const pod = data.pod;

  const handleLogBlocker = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setLoading(true);

    const res = await createBlocker({
      podId: pod.id,
      membershipId: data.membershipId,
      title,
      category,
      severity,
      missionLink,
      description,
    });

    setLoading(false);
    if (!res.success) {
      setError(res.error || "Could not log blocker.");
      return;
    }

    setTitle("");
    setMissionLink("");
    setDescription("");
    setShowLogForm(false);
    setSuccess(res.message || "Blocker logged.");
    router.refresh();
  };

  const handleConfirmClose = async (blockerId: string) => {
    setError(null);
    setSuccess(null);
    setLoading(true);
    const res = await closeOwnBlocker(blockerId);
    setLoading(false);

    if (!res.success) {
      setError(res.error || "Could not close blocker.");
      return;
    }

    setSuccess(res.message || "Blocker closed.");
    router.refresh();
  };

  const handlePostUpdate = async (blockerId: string) => {
    const body = commentByBlocker[blockerId]?.trim() || "";
    if (!body) return;

    setError(null);
    setSuccess(null);
    setLoading(true);
    const res = await postBlockerUpdate(blockerId, body);
    setLoading(false);

    if (!res.success) {
      setError(res.error || "Could not post update.");
      return;
    }

    setCommentByBlocker((prev) => ({ ...prev, [blockerId]: "" }));
    setSuccess("Update posted.");
    router.refresh();
  };

  const handleBookOfficeHour = async (officeHourId: string) => {
    setError(null);
    setSuccess(null);
    setOfficeHourBusyId(officeHourId);
    const res = await bookOfficeHour(officeHourId, data.membershipId);
    setOfficeHourBusyId(null);
    if (!res.success) {
      setError(res.error || "Could not book office hour.");
      return;
    }
    setSuccess(res.message || "Office hour slot booked.");
    router.refresh();
  };

  const handleCancelOfficeHour = async (officeHourId: string) => {
    setError(null);
    setSuccess(null);
    setOfficeHourBusyId(officeHourId);
    const res = await cancelOfficeHourBooking(officeHourId, data.membershipId);
    setOfficeHourBusyId(null);
    if (!res.success) {
      setError(res.error || "Could not cancel booking.");
      return;
    }
    setSuccess(res.message || "Office hour booking cancelled.");
    router.refresh();
  };

  return (
    <div className="space-y-8">
      {/* Header & Pod Overview */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              {pod.name}
            </h1>
            <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
              {pod.trackName}
            </span>
            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
              {pod.status}
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            {data.cohortName} ({data.cohortCode}) • {pod.peers.length}
            {pod.capacity ? ` / ${pod.capacity}` : ""} members
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowLogForm((prev) => !prev)}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" />
          Log Blocker
        </button>
      </div>

      {/* Mentor Card & Pod Charter */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <p className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
            Assigned Pod Mentor
          </p>
          <div className="mt-3 flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-sm font-bold text-indigo-700">
              {pod.mentor ? pod.mentor.fullName.charAt(0) : "?"}
            </div>
            <div>
              <p className="text-sm font-bold text-slate-900">
                {pod.mentor ? pod.mentor.fullName : "Mentor Pending"}
              </p>
              <p className="text-xs text-slate-500">
                {pod.mentor?.displayName
                  ? `@${pod.mentor.displayName}`
                  : "Conducts weekly check-ins and unblocks learners"}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs lg:col-span-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
              Pod Charter
            </p>
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400">
              <ShieldCheck className="h-3.5 w-3.5" />
              Peer workspace — no grades or support notes shown
            </span>
          </div>
          <p className="mt-2 text-sm text-slate-600">
            {pod.charter ||
              "Collaborate on daily missions, share debugging steps, and surface technical blockers early so your mentor can help."}
          </p>
        </div>
      </div>

      {/* Pod Peer Roster (Public Profile Fields Only - IA03) */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-4">
          <Users className="h-4 w-4 text-indigo-600" />
          <h2 className="text-base font-bold text-slate-900">
            Pod Peer Roster ({pod.peers.length})
          </h2>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {pod.peers.map((peer) => (
            <div
              key={peer.membershipId}
              className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/40 p-3.5"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-200/80 text-xs font-bold text-slate-700">
                  {peer.fullName.charAt(0)}
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-900">
                    {peer.fullName}
                    {peer.userId === data.userId && (
                      <span className="ml-1.5 text-[10px] font-medium text-indigo-600">
                        (You)
                      </span>
                    )}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Year {peer.academicYear}
                    {peer.displayName ? ` • @${peer.displayName}` : ""}
                  </p>
                </div>
              </div>
              {peer.responsibility && (
                <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-medium text-slate-600 ring-1 ring-slate-200">
                  {peer.responsibility}
                </span>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Pod Office Hours */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-indigo-600" />
            <h2 className="text-base font-bold text-slate-900">
              Office Hours ({data.officeHours.length})
            </h2>
          </div>
          <span className="text-xs text-slate-500">
            Mentor &amp; peer check-in slots
          </span>
        </div>

        {data.officeHours.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">
            No office hours scheduled for your pod yet.
          </p>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
            {data.officeHours.map((oh) => {
              const isBooked = oh.myBookingStatus === "booked";
              const isCancelled = oh.status === "cancelled";
              const isCompleted = oh.status === "completed";
              const busy = officeHourBusyId === oh.id;

              return (
                <div
                  key={oh.id}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/40 p-4"
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-bold text-slate-900">
                        {oh.hostName}
                      </p>
                      <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 ring-1 ring-slate-200">
                        {oh.status}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600">
                      {new Date(oh.startsAt).toLocaleString()} –{" "}
                      {new Date(oh.endsAt).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </p>
                    {oh.location && (
                      <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
                        <MapPin className="h-3 w-3" />
                        {oh.location}
                      </p>
                    )}
                    {oh.notes && (
                      <p className="mt-2 text-xs text-slate-600">{oh.notes}</p>
                    )}
                  </div>

                  {!isCancelled && !isCompleted && (
                    <div className="flex items-center justify-between border-t border-slate-200/60 pt-2.5">
                      <span className="text-[11px] font-medium text-slate-500">
                        {isBooked ? "You are booked" : "Open slot"}
                      </span>
                      {isBooked ? (
                        <button
                          type="button"
                          onClick={() => handleCancelOfficeHour(oh.id)}
                          disabled={busy}
                          className="cursor-pointer rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                        >
                          {busy ? "Updating..." : "Cancel booking"}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleBookOfficeHour(oh.id)}
                          disabled={busy}
                          className="cursor-pointer rounded-lg bg-indigo-600 px-3 py-1 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                        >
                          {busy ? "Booking..." : "Book slot"}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Feedback alerts */}
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
          {error}
        </div>
      )}
      {success && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-800">
          {success}
        </div>
      )}

      {/* Log Blocker Form */}
      {showLogForm && (
        <div className="rounded-2xl border border-indigo-200/80 bg-white p-6 shadow-xs">
          <h2 className="text-base font-bold text-slate-900">
            Log a Technical Blocker
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Share what is blocking your progress. Never include confidential or
            welfare matters here — use the Support portal instead.
          </p>

          <form onSubmit={handleLogBlocker} className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Blocker Title <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Docker container fails to connect to local Postgres"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-hidden"
                  maxLength={200}
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-hidden"
                >
                  <option>Technical / Setup</option>
                  <option>Mission Requirement</option>
                  <option>Git / PR Workflow</option>
                  <option>Debugging / Tests</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Severity
                </label>
                <select
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-hidden"
                >
                  <option>Low</option>
                  <option>Medium</option>
                  <option>High (Blocking Progress)</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Mission Link (Optional)
                </label>
                <input
                  type="text"
                  value={missionLink}
                  onChange={(e) => setMissionLink(e.target.value)}
                  placeholder="e.g. Day 38 Mission — API Routing"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-hidden"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Description &amp; What You Tried
                </label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={3}
                  placeholder="Include error messages, steps taken, and where you are stuck..."
                  className="mt-1 w-full rounded-xl border border-slate-200 p-2.5 text-sm text-slate-900 focus:outline-hidden"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowLogForm(false)}
                className="cursor-pointer rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading}
                className="cursor-pointer rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {loading ? "Logging..." : "Submit Blocker"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Blocker Tracker Feed */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
        <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-amber-600" />
            <h2 className="text-base font-bold text-slate-900">
              Pod Blocker Tracker ({filteredBlockers.length})
            </h2>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["all", "All"],
                ["open", "Open"],
                ["in_progress", "In Progress"],
                ["resolved", "Resolved"],
                ["escalated", "Escalated"],
                ["closed", "Closed"],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setStatusFilter(val)}
                className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                  statusFilter === val
                    ? "bg-slate-900 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 space-y-4">
          {filteredBlockers.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-500">
              No blockers match this filter. Click &quot;Log Blocker&quot; if
              you need help from your pod mentor.
            </div>
          ) : (
            filteredBlockers.map((blocker) => {
              const isOwn = blocker.membershipId === data.membershipId;
              return (
                <div
                  key={blocker.id}
                  className="rounded-xl border border-slate-200/80 bg-slate-50/40 p-4"
                >
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-bold text-slate-900">
                          {blocker.title}
                        </h3>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${STATUS_BADGE[blocker.status]}`}
                        >
                          {blocker.status.replace("_", " ")}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        Raised by {blocker.learnerName} •{" "}
                        {new Date(blocker.createdAt).toLocaleDateString()}
                      </p>
                    </div>

                    {isOwn && blocker.status !== "closed" && (
                      <button
                        type="button"
                        onClick={() => handleConfirmClose(blocker.id)}
                        disabled={loading}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Confirm Resolved &amp; Close
                      </button>
                    )}
                  </div>

                  {blocker.description && (
                    <p className="mt-2 text-xs whitespace-pre-wrap text-slate-700">
                      {blocker.description}
                    </p>
                  )}

                  {blocker.nextAction && (
                    <div className="mt-3 rounded-lg border border-indigo-100 bg-indigo-50/50 p-2.5 text-xs text-indigo-900">
                      <span className="font-semibold">Mentor Next Action:</span>{" "}
                      {blocker.nextAction}
                    </div>
                  )}

                  {/* Updates thread */}
                  <div className="mt-3 space-y-2 border-t border-slate-200/70 pt-3">
                    {blocker.updates.map((u) => (
                      <div
                        key={u.id}
                        className="rounded-lg bg-white p-2.5 text-xs ring-1 ring-slate-200/60"
                      >
                        <div className="flex items-center justify-between text-[11px] text-slate-500">
                          <span className="font-semibold text-slate-700">
                            {u.authorName}
                          </span>
                          <span>
                            {new Date(u.createdAt).toLocaleDateString()}
                          </span>
                        </div>
                        <p className="mt-1 whitespace-pre-wrap text-slate-700">
                          {u.body}
                        </p>
                      </div>
                    ))}

                    {blocker.status !== "closed" && (
                      <div className="flex gap-2 pt-1">
                        <input
                          type="text"
                          value={commentByBlocker[blocker.id] || ""}
                          onChange={(e) =>
                            setCommentByBlocker((prev) => ({
                              ...prev,
                              [blocker.id]: e.target.value,
                            }))
                          }
                          placeholder="Add an update or debugging note..."
                          className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:outline-hidden"
                        />
                        <button
                          type="button"
                          onClick={() => handlePostUpdate(blocker.id)}
                          disabled={loading}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                        >
                          <MessageSquare className="h-3 w-3" />
                          Post
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
