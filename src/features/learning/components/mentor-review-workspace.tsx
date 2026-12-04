"use client";

import React, { useState } from "react";
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  HelpCircle,
  Lock,
  MessageSquare,
  Search,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { MentorReviewQueueItem } from "../types/submissions";
import { submitMentorReview } from "../actions/review-actions";

interface MentorReviewWorkspaceProps {
  initialQueue: MentorReviewQueueItem[];
}

export function MentorReviewWorkspace({
  initialQueue,
}: MentorReviewWorkspaceProps) {
  const [queue, setQueue] = useState<MentorReviewQueueItem[]>(initialQueue);
  const [selectedItem, setSelectedItem] =
    useState<MentorReviewQueueItem | null>(
      initialQueue.length > 0 ? initialQueue[0] : null,
    );
  const [feedback, setFeedback] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  const filteredQueue = queue.filter((item) => {
    const q = searchQuery.toLowerCase();
    return (
      item.student.fullName.toLowerCase().includes(q) ||
      item.mission.title.toLowerCase().includes(q) ||
      item.mission.code.toLowerCase().includes(q) ||
      (item.student.podName && item.student.podName.toLowerCase().includes(q))
    );
  });

  const handleDecision = async (decision: "accepted" | "changes_requested") => {
    if (!selectedItem) return;

    if (!feedback.trim()) {
      setActionError(
        "Actionable feedback comments are required before submitting a review.",
      );
      return;
    }

    setIsSubmitting(true);
    setActionError(null);

    try {
      const res = await submitMentorReview({
        submissionVersionId: selectedItem.submissionVersionId,
        expectedVersionNumber: selectedItem.versionNumber,
        decision,
        feedback,
      });

      if (!res.success) {
        setActionError(res.error || "Review submission failed.");
      } else {
        // Remove reviewed item from local queue
        const updatedQueue = queue.filter(
          (q) => q.submissionVersionId !== selectedItem.submissionVersionId,
        );
        setQueue(updatedQueue);
        setSelectedItem(updatedQueue.length > 0 ? updatedQueue[0] : null);
        setFeedback("");
      }
    } catch {
      setActionError("Network error recording review decision.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Sub-Nav Summary */}
      <div className="flex flex-col gap-2 border-b border-slate-200 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Mentor Learning Review Workspace (W03)
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Evaluate mission submissions from your assigned pod members.
            Enforces pod-level RLS and stale-version concurrency checks.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 ring-1 ring-indigo-500/20 ring-inset">
            <Clock className="h-3.5 w-3.5 text-indigo-600" />
            {queue.length} Awaiting Review
          </span>
        </div>
      </div>

      {/* Guardrail Banner */}
      <div className="flex items-start gap-2.5 rounded-xl border border-slate-200/90 bg-slate-50/60 p-4 text-xs leading-relaxed text-slate-600">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
        <div className="space-y-1">
          <p className="font-semibold text-slate-800">
            PRD Invariant IA04 (Learning & Rewards Separation):
          </p>
          <p>
            Accepting learning evidence confirms milestone syllabus completion
            only. It does <strong>not</strong> write contribution XP or
            redeemable VC to the learner&apos;s wallet. Contribution awards must
            be submitted independently to the Contribution Verification Desk.
          </p>
        </div>
      </div>

      {/* Main Review Layout */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Queue Listing */}
        <div className="space-y-3 lg:col-span-5">
          <div className="relative">
            <Search className="absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search by learner, pod, or mission..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-xl border border-slate-200 py-2 pr-3 pl-9 text-xs text-slate-900 focus:border-indigo-500 focus:outline-hidden"
            />
          </div>

          <div className="max-h-[640px] space-y-2 overflow-y-auto pr-1">
            {filteredQueue.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-500">
                {searchQuery
                  ? "No submissions match your search."
                  : "All caught up! Zero pending reviews in your pod queue."}
              </div>
            ) : (
              filteredQueue.map((item) => {
                const isSelected =
                  selectedItem?.submissionVersionId ===
                  item.submissionVersionId;
                return (
                  <button
                    key={item.submissionVersionId}
                    type="button"
                    onClick={() => {
                      setSelectedItem(item);
                      setActionError(null);
                    }}
                    className={cn(
                      "w-full space-y-2 rounded-xl border p-4 text-left transition-all duration-150",
                      isSelected
                        ? "border-indigo-600 bg-indigo-50/30 shadow-2xs ring-1 ring-indigo-600"
                        : "border-slate-200 bg-white hover:border-slate-300",
                    )}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-900">
                        {item.student.fullName}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                        v{item.versionNumber}
                      </span>
                    </div>

                    <div className="text-xs text-slate-600">
                      Day {item.mission.dayNumber} · {item.mission.title} (
                      {item.mission.code})
                    </div>

                    <div className="flex items-center justify-between border-t border-slate-100 pt-1 text-[11px] text-slate-400">
                      <span>
                        {item.student.podName
                          ? `Pod: ${item.student.podName}`
                          : "Unassigned Pod"}
                      </span>
                      <span>
                        {new Date(item.submittedAt).toLocaleDateString()}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Inspection & Decision Panel */}
        <div className="lg:col-span-7">
          {!selectedItem ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
              Select a submission from the queue to inspect evidence and submit
              your review.
            </div>
          ) : (
            <div className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-7">
              {/* Header Details */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-bold text-indigo-700">
                      Day {selectedItem.mission.dayNumber} ·{" "}
                      {selectedItem.mission.code}
                    </span>
                    <span className="text-slate-400">|</span>
                    <span className="font-semibold text-slate-700">
                      Version {selectedItem.versionNumber}
                    </span>
                  </div>
                  <h3 className="mt-1 text-lg font-bold text-slate-900">
                    {selectedItem.mission.title}
                  </h3>
                </div>

                <div className="text-right text-xs text-slate-500">
                  <p className="font-medium text-slate-800">
                    {selectedItem.student.fullName}
                  </p>
                  <p>{selectedItem.student.podName || "Assigned Pod"}</p>
                </div>
              </div>

              {actionError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800">
                  {actionError}
                </div>
              )}

              {/* Private Repository Warning if applicable */}
              {selectedItem.includesPrivateRepository && (
                <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  <Lock className="h-4 w-4 shrink-0 text-amber-700" />
                  <span>
                    <strong>Private Repository Evidence</strong>: This
                    submission references private or institutional code. Treat
                    links and code snippets confidentially.
                  </span>
                </div>
              )}

              {/* Submitted Links */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-slate-700">
                  Submitted Artifacts & Links
                </label>
                <div className="space-y-1.5">
                  {selectedItem.links.map((link, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs"
                    >
                      <span className="font-semibold text-slate-800">
                        {link.label || "Artifact Link"}
                      </span>
                      <a
                        href={link.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:text-indigo-800"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        {link.url}
                      </a>
                    </div>
                  ))}
                </div>
              </div>

              {/* Technical Explanation */}
              {selectedItem.explanation && (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Learner Explanation
                  </label>
                  <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-4 text-xs leading-relaxed whitespace-pre-wrap text-slate-800">
                    {selectedItem.explanation}
                  </div>
                </div>
              )}

              {/* Test Output Evidence */}
              {selectedItem.testEvidence && (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Test Execution & Verification Proof
                  </label>
                  <pre className="overflow-x-auto rounded-xl border border-slate-200 bg-slate-900 p-4 font-mono text-xs leading-relaxed text-emerald-400">
                    {selectedItem.testEvidence}
                  </pre>
                </div>
              )}

              {/* Decision & Actionable Feedback */}
              <div className="space-y-4 border-t border-slate-100 pt-5">
                <div className="space-y-1.5">
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                    <MessageSquare className="h-3.5 w-3.5 text-indigo-600" />
                    Mentor Review Feedback{" "}
                    <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    rows={4}
                    value={feedback}
                    onChange={(e) => setFeedback(e.target.value)}
                    placeholder="Provide constructive, actionable feedback. If requesting changes, clearly specify what requirements or edge cases need addressing..."
                    required
                    className="w-full rounded-xl border border-slate-200 p-3 text-xs leading-relaxed text-slate-900 focus:border-indigo-500 focus:outline-hidden"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <div className="text-[11px] text-slate-400">
                    Concurrency protected: version {selectedItem.versionNumber}
                  </div>

                  <div className="flex items-center gap-3">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={isSubmitting}
                      onClick={() => handleDecision("changes_requested")}
                      className="gap-1.5 border-amber-300 text-xs text-amber-800 hover:bg-amber-50"
                    >
                      <HelpCircle className="h-3.5 w-3.5" />
                      Request Changes
                    </Button>
                    <Button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => handleDecision("accepted")}
                      className="gap-1.5 bg-emerald-600 text-xs text-white hover:bg-emerald-700"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Accept Evidence
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
