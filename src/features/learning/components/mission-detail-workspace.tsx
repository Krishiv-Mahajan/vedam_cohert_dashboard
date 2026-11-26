"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  Flame,
  History,
  Link as LinkIcon,
  Plus,
  Send,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type {
  StudentMissionDetail,
  SubmissionLink,
} from "../types/submissions";
import {
  saveMissionDraft,
  submitMissionVersion,
} from "../actions/submission-actions";

interface MissionDetailWorkspaceProps {
  initialData: StudentMissionDetail;
}

export function MissionDetailWorkspace({
  initialData,
}: MissionDetailWorkspaceProps) {
  const { mission, deadline, submission } = initialData;
  const activeDraft = submission?.activeDraft;
  const latestVersion = submission?.versions[0];

  const [explanation, setExplanation] = useState(
    activeDraft?.explanation || "",
  );
  const [testEvidence, setTestEvidence] = useState(
    activeDraft?.testEvidence || "",
  );
  const [includesPrivateRepository, setIncludesPrivateRepository] = useState(
    activeDraft?.includesPrivateRepository ?? false,
  );
  const [links, setLinks] = useState<SubmissionLink[]>(
    activeDraft?.links && activeDraft.links.length > 0
      ? activeDraft.links
      : [{ label: "Repository URL", url: "", kind: "repository" }],
  );

  const [isSaving, setIsSaving] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const isAccepted = submission?.status === "accepted";
  const isUnderReview = submission?.status === "submitted";
  const canEdit = !isAccepted && !isUnderReview;

  const handleAddLink = () => {
    setLinks([
      ...links,
      { label: "Artifact Link", url: "", kind: "pull_request" },
    ]);
  };

  const handleRemoveLink = (index: number) => {
    setLinks(links.filter((_, i) => i !== index));
  };

  const handleLinkChange = (
    index: number,
    field: keyof SubmissionLink,
    value: string,
  ) => {
    const updated = [...links];
    updated[index] = { ...updated[index], [field]: value };
    setLinks(updated);
  };

  const handleSaveDraft = async () => {
    setIsSaving(true);
    setFeedbackMessage(null);
    try {
      const res = await saveMissionDraft({
        missionId: mission.id,
        explanation,
        links: links.filter((l) => l.url.trim().length > 0),
        testEvidence,
        includesPrivateRepository,
      });

      if (res.success) {
        setFeedbackMessage({
          type: "success",
          text: "Draft autosaved successfully.",
        });
      } else {
        setFeedbackMessage({
          type: "error",
          text: res.error || "Failed to save draft.",
        });
      }
    } catch {
      setFeedbackMessage({
        type: "error",
        text: "Network error saving draft.",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validLinks = links.filter((l) => l.url.trim().length > 0);
    if (validLinks.length === 0) {
      setFeedbackMessage({
        type: "error",
        text: "Please provide at least one valid repository or artifact URL.",
      });
      return;
    }

    if (!explanation.trim()) {
      setFeedbackMessage({
        type: "error",
        text: "Please provide a technical explanation of your solution.",
      });
      return;
    }

    setIsSubmitting(true);
    setFeedbackMessage(null);
    try {
      const res = await submitMissionVersion({
        missionId: mission.id,
        explanation,
        links: validLinks,
        testEvidence,
        includesPrivateRepository,
      });

      if (res.success) {
        setFeedbackMessage({
          type: "success",
          text: `Version ${res.versionNumber || ""} submitted for mentor review.`,
        });
      } else {
        setFeedbackMessage({
          type: "error",
          text: res.error || "Failed to submit version.",
        });
      }
    } catch {
      setFeedbackMessage({
        type: "error",
        text: "Network error submitting version.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Top Breadcrumb & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Button variant="ghost" size="sm" asChild className="gap-2">
          <Link href="/app/roadmap">
            <ArrowLeft className="h-4 w-4" />
            Back to Curriculum Roadmap
          </Link>
        </Button>

        <div className="flex items-center gap-2">
          {submission?.status === "accepted" ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-600/20 ring-inset">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              Accepted · Completed
            </span>
          ) : submission?.status === "submitted" ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700 ring-1 ring-blue-600/20 ring-inset">
              <Clock className="h-4 w-4 text-blue-600" />
              Under Mentor Review (v{submission.currentVersionNumber})
            </span>
          ) : submission?.status === "changes_requested" ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700 ring-1 ring-amber-600/20 ring-inset">
              <ShieldAlert className="h-4 w-4 text-amber-600" />
              Changes Requested · Resubmission Open
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
              Draft / Ready for Submission
            </span>
          )}
        </div>
      </div>

      {/* Mission Brief Header Card */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs sm:p-8">
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-md bg-indigo-50 px-2.5 py-1 font-semibold text-indigo-700 ring-1 ring-indigo-500/20 ring-inset">
              Day {mission.dayNumber} · {mission.code}
            </span>
            {mission.trackName && (
              <span className="rounded-md bg-slate-100 px-2.5 py-1 font-medium text-slate-700">
                Track: {mission.trackName}
              </span>
            )}
            {mission.estimatedMinutes && (
              <span className="flex items-center gap-1 text-slate-500">
                <Clock className="h-3.5 w-3.5" /> ~{mission.estimatedMinutes}{" "}
                mins
              </span>
            )}
            {mission.difficulty === "stretch" && (
              <span className="flex items-center gap-1 font-medium text-rose-600">
                <Flame className="h-3.5 w-3.5" /> Stretch Objective
              </span>
            )}
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            {mission.title}
          </h1>

          {mission.objective && (
            <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-4 text-sm leading-relaxed text-slate-700">
              <h4 className="mb-1 font-semibold text-slate-900">
                Mission Objective
              </h4>
              <p>{mission.objective}</p>
            </div>
          )}

          {/* Evidence Criteria & Deliberate Failure Case */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {mission.evidenceRequirements && (
              <div className="rounded-xl border border-emerald-100 bg-emerald-50/40 p-4 text-xs leading-relaxed text-emerald-950">
                <h4 className="mb-1 flex items-center gap-1.5 font-semibold text-emerald-900">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  Completion & Evidence Criteria
                </h4>
                <p className="whitespace-pre-wrap">
                  {mission.evidenceRequirements}
                </p>
              </div>
            )}

            {mission.deliberateFailureCase && (
              <div className="rounded-xl border border-rose-100 bg-rose-50/40 p-4 text-xs leading-relaxed text-rose-950">
                <h4 className="mb-1 flex items-center gap-1.5 font-semibold text-rose-900">
                  <ShieldAlert className="h-4 w-4 text-rose-600" />
                  Deliberate Failure Case / Common Pitfall
                </h4>
                <p className="whitespace-pre-wrap">
                  {mission.deliberateFailureCase}
                </p>
              </div>
            )}
          </div>

          {/* Starter Resources & Deadlines */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-4 text-xs">
            <div className="flex items-center gap-4">
              {mission.starterUrl && (
                <a
                  href={mission.starterUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-semibold text-indigo-600 hover:text-indigo-800"
                >
                  <ExternalLink className="h-4 w-4" />
                  Starter Repository / Template
                </a>
              )}
            </div>

            {deadline.isExtended && deadline.extendedDueAt && (
              <div className="flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-amber-700 ring-1 ring-amber-500/20">
                <Calendar className="h-3.5 w-3.5" />
                Extended Due Date:{" "}
                {new Date(deadline.extendedDueAt).toLocaleDateString()}
                {deadline.visibleReason && ` (${deadline.visibleReason})`}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Submission & Version History Section */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
        {/* Main Submission Column */}
        <div className="space-y-6 lg:col-span-2">
          {/* Prerequisites & Starter Resources Card */}
          <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs sm:p-6">
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <BookOpen className="h-4 w-4 text-indigo-600" />
                Prerequisites &amp; Starter Resources
              </h3>
              <span className="text-xs text-slate-400">
                Preparation &amp; Baseline
              </span>
            </div>

            <div className="space-y-4">
              {/* Prerequisite Missions List */}
              <div>
                <h4 className="mb-2 text-xs font-semibold text-slate-700">
                  Prerequisite Curriculum Missions
                </h4>
                {mission.prerequisites && mission.prerequisites.length > 0 ? (
                  <div className="space-y-2">
                    {mission.prerequisites.map((prereq) => (
                      <div
                        key={prereq.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 p-3 text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-900">
                            Day {prereq.dayNumber} · {prereq.code}:
                          </span>
                          <span className="text-slate-700">{prereq.title}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          {prereq.isAccepted ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
                              <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                              Completed
                            </span>
                          ) : (
                            <span className="inline-flex items-center rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700 ring-1 ring-amber-200">
                              Pending Completion
                            </span>
                          )}
                          <Button
                            variant="ghost"
                            size="sm"
                            asChild
                            className="h-7 text-xs"
                          >
                            <Link href={`/app/missions/${prereq.id}`}>
                              Open Mission →
                            </Link>
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 p-3.5 text-xs text-slate-500 italic">
                    No prior mission completion is strictly required for this
                    build. You can begin directly.
                  </p>
                )}
              </div>

              {/* Starter Template & Documentation Links */}
              <div>
                <h4 className="mb-2 text-xs font-semibold text-slate-700">
                  Starter Template &amp; Reference Material
                </h4>
                {mission.starterUrl ? (
                  <div className="flex items-center justify-between rounded-xl border border-indigo-100 bg-indigo-50/30 p-3.5 text-xs">
                    <div>
                      <span className="font-semibold text-slate-900">
                        Official Starter Repository
                      </span>
                      <p className="text-[11px] text-slate-500">
                        Clone this template repository to set up the
                        boilerplate, test runner, and scaffolding.
                      </p>
                    </div>
                    <a
                      href={mission.starterUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 font-semibold text-white shadow-2xs hover:bg-indigo-700"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Clone / Open Template
                    </a>
                  </div>
                ) : (
                  <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 p-3.5 text-xs text-slate-500 italic">
                    No external template URL attached. Create your repository
                    from scratch following the mission objective.
                  </p>
                )}
              </div>
            </div>
          </section>

          {/* Main Submission Form */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-7">
            <div className="mb-5 flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Evidence Submission Form
                </h2>
                <p className="text-xs text-slate-500">
                  Submit code links, test output, and explanations for mentor
                  evaluation.
                </p>
              </div>
              <span className="text-xs text-slate-400">
                Version{" "}
                {submission
                  ? (submission.currentVersionNumber || 0) + (canEdit ? 1 : 0)
                  : 1}
              </span>
            </div>

            {feedbackMessage && (
              <div
                className={cn(
                  "mb-5 rounded-xl border p-4 text-xs leading-relaxed",
                  feedbackMessage.type === "success"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                    : "border-rose-200 bg-rose-50 text-rose-800",
                )}
              >
                {feedbackMessage.text}
              </div>
            )}

            {!canEdit ? (
              <div className="space-y-2 rounded-xl border border-slate-100 bg-slate-50/70 p-6 text-center text-sm text-slate-600">
                <p className="font-semibold text-slate-800">
                  {isAccepted
                    ? "Evidence Accepted! This mission is complete."
                    : "Version Submitted and Under Mentor Review"}
                </p>
                <p className="mx-auto max-w-md text-xs text-slate-500">
                  {isAccepted
                    ? "You can view your submitted artifacts and mentor comments in the version history."
                    : "Your pod mentor is reviewing this version. Once reviewed, you can view feedback or submit a revision if changes are requested."}
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5">
                {/* Repository / Evidence URLs */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-700">
                      Artifact & Repository Links{" "}
                      <span className="text-rose-500">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={handleAddLink}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-800"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add Link
                    </button>
                  </div>

                  <div className="space-y-2">
                    {links.map((link, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <input
                          type="text"
                          placeholder="Label (e.g. GitHub PR, Demo)"
                          value={link.label}
                          onChange={(e) =>
                            handleLinkChange(idx, "label", e.target.value)
                          }
                          className="w-1/3 rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-hidden"
                        />
                        <div className="relative flex-1">
                          <LinkIcon className="absolute top-2.5 left-2.5 h-3.5 w-3.5 text-slate-400" />
                          <input
                            type="url"
                            placeholder="https://github.com/..."
                            value={link.url}
                            onChange={(e) =>
                              handleLinkChange(idx, "url", e.target.value)
                            }
                            required={idx === 0}
                            className="w-full rounded-lg border border-slate-200 py-1.5 pr-3 pl-8 text-xs text-slate-900 focus:border-indigo-500 focus:outline-hidden"
                          />
                        </div>
                        {links.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveLink(idx)}
                            className="p-1.5 text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Technical Explanation */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Technical Approach & Explanation{" "}
                    <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    rows={5}
                    value={explanation}
                    onChange={(e) => setExplanation(e.target.value)}
                    placeholder="Describe how your code satisfies the mission requirements, architectural decisions made, and how edge cases were handled..."
                    required
                    className="w-full rounded-xl border border-slate-200 p-3 text-xs leading-relaxed text-slate-900 focus:border-indigo-500 focus:outline-hidden"
                  />
                </div>

                {/* Test Output & Verification Proof */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Test Execution Output / Verification Proof (Optional)
                  </label>
                  <textarea
                    rows={4}
                    value={testEvidence}
                    onChange={(e) => setTestEvidence(e.target.value)}
                    placeholder="Paste terminal test output, benchmark traces, or assertion logs..."
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/50 p-3 font-mono text-xs leading-relaxed text-slate-900 focus:border-indigo-500 focus:outline-hidden"
                  />
                </div>

                {/* Private Repository Flag Notice */}
                <div className="flex items-start gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/40 p-3 text-xs text-slate-600">
                  <input
                    type="checkbox"
                    id="privateRepo"
                    checked={includesPrivateRepository}
                    onChange={(e) =>
                      setIncludesPrivateRepository(e.target.checked)
                    }
                    className="mt-0.5 rounded-sm border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <label htmlFor="privateRepo" className="cursor-pointer">
                    <span className="font-semibold text-slate-800">
                      Private Repository Artifact
                    </span>
                    : Check this if your repository contains proprietary or
                    confidential institutional code. Private artifacts are
                    restricted to pod mentors and will never be published to
                    public showcases.
                  </label>
                </div>

                {/* Form Action Buttons */}
                <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleSaveDraft}
                    disabled={isSaving || isSubmitting}
                  >
                    {isSaving ? "Saving..." : "Save Draft"}
                  </Button>
                  <Button
                    type="submit"
                    disabled={isSaving || isSubmitting}
                    className="gap-1.5 bg-indigo-600 text-white hover:bg-indigo-700"
                  >
                    <Send className="h-3.5 w-3.5" />
                    {isSubmitting
                      ? "Submitting..."
                      : "Submit Version for Review"}
                  </Button>
                </div>
              </form>
            )}
          </section>
        </div>

        {/* Version & Review Feedback Sidebar */}
        <div className="space-y-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
            <h3 className="mb-4 flex items-center gap-2 text-sm font-bold tracking-tight text-slate-900">
              <History className="h-4 w-4 text-indigo-600" />
              Submission History & Mentor Feedback
            </h3>

            {!submission || submission.versions.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-400 italic">
                No versions submitted yet.
              </p>
            ) : (
              <div className="space-y-4">
                {submission.versions.map((ver) => (
                  <div
                    key={ver.id}
                    className={cn(
                      "space-y-3 rounded-xl border p-4 text-xs",
                      ver.versionNumber === latestVersion?.versionNumber
                        ? "border-indigo-200 bg-indigo-50/20 ring-1 ring-indigo-200"
                        : "border-slate-200 bg-white",
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900">
                        Version {ver.versionNumber}
                      </span>
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[11px] font-semibold",
                          ver.status === "submitted"
                            ? "bg-blue-50 text-blue-700"
                            : "bg-slate-100 text-slate-700",
                        )}
                      >
                        {ver.status}
                      </span>
                    </div>

                    {ver.submittedAt && (
                      <p className="text-[11px] text-slate-500">
                        Submitted: {new Date(ver.submittedAt).toLocaleString()}
                      </p>
                    )}

                    {ver.links.length > 0 && (
                      <div className="space-y-1">
                        <span className="font-semibold text-slate-700">
                          Links:
                        </span>
                        <ul className="space-y-0.5">
                          {ver.links.map((link, i) => (
                            <li key={i} className="truncate">
                              <a
                                href={link.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-indigo-600 hover:underline"
                              >
                                <ExternalLink className="h-3 w-3" />
                                {link.label || link.url}
                              </a>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Mentor Reviews for this version */}
                    {ver.reviews.length > 0 && (
                      <div className="space-y-2 border-t border-slate-100 pt-3">
                        <span className="font-semibold text-slate-800">
                          Mentor Review:
                        </span>
                        {ver.reviews.map((rev) => (
                          <div
                            key={rev.id}
                            className={cn(
                              "space-y-1 rounded-lg p-2.5 text-xs",
                              rev.decision === "accepted"
                                ? "border border-emerald-100 bg-emerald-50 text-emerald-950"
                                : "border border-amber-100 bg-amber-50 text-amber-950",
                            )}
                          >
                            <div className="flex items-center justify-between font-semibold">
                              <span>{rev.reviewerName}</span>
                              <span
                                className={cn(
                                  "text-[10px] font-bold tracking-wider uppercase",
                                  rev.decision === "accepted"
                                    ? "text-emerald-700"
                                    : "text-amber-700",
                                )}
                              >
                                {rev.decision === "accepted"
                                  ? "Accepted"
                                  : "Changes Requested"}
                              </span>
                            </div>
                            <p className="leading-relaxed whitespace-pre-wrap">
                              {rev.feedback}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* PRD Invariant Banner */}
          <div className="space-y-1.5 rounded-xl border border-slate-200/80 bg-slate-50/50 p-4 text-xs leading-relaxed text-slate-600">
            <div className="flex items-center gap-1.5 font-semibold text-slate-800">
              <ShieldCheck className="h-4 w-4 text-indigo-600" />
              Evaluation Integrity (F07 / IA04)
            </div>
            <p>
              • Mission acceptance reflects learning progression and syllabus
              completion only.
            </p>
            <p>
              • In accordance with core invariant <strong>IA04</strong>,
              learning mission approval never writes contribution XP or
              redeemable VC to your wallet.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
