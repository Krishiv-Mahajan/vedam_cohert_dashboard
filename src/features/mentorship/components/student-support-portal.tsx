"use client";

import React, { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Lock, Plus, Send, CheckCircle2 } from "lucide-react";
import {
  submitSupportCase,
  postStudentSupportNote,
  closeOwnSupportCase,
} from "../actions/manage-support";
import type {
  StudentSupportPortalData,
  SupportCaseKind,
  SupportCaseStatus,
} from "../types/support";

interface StudentSupportPortalProps {
  data: StudentSupportPortalData;
}

const STATUS_LABEL: Record<SupportCaseStatus, string> = {
  open: "Submitted",
  assigned: "In Review",
  in_progress: "In Review",
  awaiting_requester: "Awaiting Your Reply",
  resolved: "Accommodation Approved / Resolved",
  closed: "Closed",
};

const STATUS_STYLE: Record<SupportCaseStatus, string> = {
  open: "bg-amber-50 text-amber-800 ring-1 ring-amber-200/80 ring-inset",
  assigned: "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200/80 ring-inset",
  in_progress:
    "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200/80 ring-inset",
  awaiting_requester:
    "bg-purple-50 text-purple-700 ring-1 ring-purple-200/80 ring-inset",
  resolved:
    "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80 ring-inset",
  closed: "bg-slate-100 text-slate-600 ring-1 ring-slate-200/80 ring-inset",
};

export function StudentSupportPortal({ data }: StudentSupportPortalProps) {
  const router = useRouter();
  const [showForm, setShowForm] = useState(false);

  // Submission form state
  const [kind, setKind] = useState<SupportCaseKind>("confidential_support");
  const [urgency, setUrgency] = useState<"Standard" | "Urgent" | "Critical">(
    "Standard",
  );
  const [summary, setSummary] = useState("");
  const [description, setDescription] = useState("");
  const [contactPreference, setContactPreference] = useState("");
  const [missionId, setMissionId] = useState("");
  const [requestedExtensionDate, setRequestedExtensionDate] = useState("");

  // Follow-up note state
  const [replyByCase, setReplyByCase] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const submittingRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    submittingRef.current = true;
    setError(null);
    setSuccess(null);
    setLoading(true);

    try {
      const res = await submitSupportCase({
        kind,
        urgency,
        summary,
        description,
        contactPreference,
        missionId:
          kind === "accommodation" ? missionId || undefined : undefined,
        requestedExtensionDate:
          kind === "accommodation"
            ? requestedExtensionDate || undefined
            : undefined,
        cohortId: data.cohortId,
        membershipId: data.membershipId,
      });

      if (!res.success) {
        setError(res.error || "Failed to submit support request.");
        return;
      }

      setSummary("");
      setDescription("");
      setContactPreference("");
      setMissionId("");
      setRequestedExtensionDate("");
      setShowForm(false);
      setSuccess(res.message || "Support request submitted.");
      router.refresh();
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  };

  const handleReply = async (caseId: string) => {
    const body = replyByCase[caseId]?.trim() || "";
    if (!body) return;
    setError(null);
    setSuccess(null);
    setLoading(true);

    const res = await postStudentSupportNote(caseId, body);
    setLoading(false);

    if (!res.success) {
      setError(res.error || "Failed to send message.");
      return;
    }

    setReplyByCase((prev) => ({ ...prev, [caseId]: "" }));
    setSuccess("Message sent to your support officer.");
    router.refresh();
  };

  const handleClose = async (caseId: string) => {
    setError(null);
    setSuccess(null);
    setLoading(true);
    const res = await closeOwnSupportCase(caseId);
    setLoading(false);

    if (!res.success) {
      setError(res.error || "Failed to close case.");
      return;
    }

    setSuccess("Case closed.");
    router.refresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Confidential Support &amp; Accommodations
            </h1>
            <span className="rounded-md bg-purple-50 px-2 py-0.5 text-xs font-semibold text-purple-700">
              X03
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Request confidential welfare support or a mission deadline
            accommodation. Your details are strictly isolated from peers,
            mentors, and track leads.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowForm((prev) => !prev)}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" />
          New Support Request
        </button>
      </div>

      {/* Privacy Firewall Notice */}
      <div className="flex items-start gap-3 rounded-2xl border border-indigo-200/70 bg-indigo-50/40 p-4 text-xs text-indigo-950">
        <Lock className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
        <div>
          <p className="font-semibold">Welfare &amp; Privacy Firewall Active</p>
          <p className="mt-0.5 text-indigo-900/80">
            Confidential requests and accommodation reasons are readable only by
            you and authorized Welfare/Governance officers. If a deadline
            extension is approved, only the adjusted due date and a clean
            visible label appear on your mission page.
          </p>
        </div>
      </div>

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

      {/* New Support Request Form */}
      {showForm && (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
          <h2 className="text-base font-bold text-slate-900">
            Submit Confidential Request
          </h2>

          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Category <span className="text-rose-500">*</span>
                </label>
                <select
                  value={kind}
                  onChange={(e) => setKind(e.target.value as SupportCaseKind)}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-hidden"
                >
                  <option value="confidential_support">
                    Confidential Welfare / Personal Support
                  </option>
                  <option value="accommodation">
                    Deadline Accommodation Request
                  </option>
                  <option value="technical_help">
                    Technical / Platform Access Help
                  </option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Urgency
                </label>
                <select
                  value={urgency}
                  onChange={(e) =>
                    setUrgency(
                      e.target.value as "Standard" | "Urgent" | "Critical",
                    )
                  }
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-hidden"
                >
                  <option value="Standard">Standard</option>
                  <option value="Urgent">Urgent</option>
                  <option value="Critical">Critical (Immediate Welfare)</option>
                </select>
              </div>

              {kind === "accommodation" && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Mission (Optional)
                    </label>
                    <select
                      value={missionId}
                      onChange={(e) => setMissionId(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-hidden"
                    >
                      <option value="">-- Select a mission --</option>
                      {data.missions.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.code} — {m.title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Requested Extension Date (Optional)
                    </label>
                    <input
                      type="date"
                      value={requestedExtensionDate}
                      onChange={(e) =>
                        setRequestedExtensionDate(e.target.value)
                      }
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-hidden"
                    />
                  </div>
                </>
              )}

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Subject / Short Summary{" "}
                  <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="Brief title for your request"
                  maxLength={300}
                  required
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-hidden"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Confidential Details <span className="text-rose-500">*</span>
                </label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={4}
                  required
                  placeholder="Share only what you are comfortable sharing. This is visible only to assigned welfare officers."
                  className="mt-1 w-full rounded-xl border border-slate-200 p-2.5 text-sm text-slate-900 focus:outline-hidden"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Preferred Contact Method (Optional)
                </label>
                <input
                  type="text"
                  value={contactPreference}
                  onChange={(e) => setContactPreference(e.target.value)}
                  placeholder="e.g. In-app messages only, or email during afternoons"
                  maxLength={500}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-hidden"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="cursor-pointer rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading}
                className="cursor-pointer rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {loading ? "Submitting..." : "Submit Confidentially"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* My Cases List */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
        <h2 className="border-b border-slate-100 pb-4 text-base font-bold text-slate-900">
          My Support Cases ({data.cases.length})
        </h2>

        <div className="mt-4 space-y-4">
          {data.cases.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-500">
              You have not submitted any support or accommodation requests yet.
            </div>
          ) : (
            data.cases.map((c) => (
              <div
                key={c.id}
                className="rounded-xl border border-slate-200/80 bg-slate-50/40 p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-bold text-slate-900">
                        {c.details?.summary || "Confidential Support Case"}
                      </h3>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${STATUS_STYLE[c.status]}`}
                      >
                        {STATUS_LABEL[c.status]}
                      </span>
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                        {c.kind.replace("_", " ")}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      Opened {new Date(c.createdAt).toLocaleDateString()}
                    </p>
                  </div>

                  {c.status !== "closed" && (
                    <button
                      type="button"
                      onClick={() => handleClose(c.id)}
                      disabled={loading}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Close Case
                    </button>
                  )}
                </div>

                {c.outcome && (
                  <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50/70 p-2.5 text-xs text-emerald-900">
                    <span className="font-semibold">Outcome:</span> {c.outcome}
                  </div>
                )}

                {/* Safe Requester-Visible Updates */}
                <div className="mt-3 space-y-2 border-t border-slate-200/70 pt-3">
                  {c.notes.map((n) => (
                    <div
                      key={n.id}
                      className="rounded-lg bg-white p-2.5 text-xs ring-1 ring-slate-200/60"
                    >
                      <div className="flex items-center justify-between text-[11px] text-slate-500">
                        <span className="font-semibold text-slate-700">
                          {n.authorId === data.userId ? "You" : n.authorName}
                        </span>
                        <span>
                          {new Date(n.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                      <p className="mt-1 whitespace-pre-wrap text-slate-700">
                        {n.body}
                      </p>
                    </div>
                  ))}

                  {c.status !== "closed" && (
                    <div className="flex gap-2 pt-1">
                      <input
                        type="text"
                        value={replyByCase[c.id] || ""}
                        onChange={(e) =>
                          setReplyByCase((prev) => ({
                            ...prev,
                            [c.id]: e.target.value,
                          }))
                        }
                        placeholder="Send a follow-up message..."
                        className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:outline-hidden"
                      />
                      <button
                        type="button"
                        onClick={() => handleReply(c.id)}
                        disabled={loading}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                      >
                        <Send className="h-3 w-3" />
                        Send
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
