"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  ClipboardCheck,
  Sparkles,
  Target,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type {
  LearningMissionDiagnosticsData,
  MissionDiagnosticHandoffStatus,
} from "../types/diagnostics";

interface MissionDiagnosticsCardProps {
  diagnostics: LearningMissionDiagnosticsData;
}

const STATUS_META: Record<
  MissionDiagnosticHandoffStatus,
  {
    label: string;
    badgeClass: string;
    description: string;
    ctaLabel: string;
    ctaHref: string;
  }
> = {
  not_started: {
    label: "Initial Diagnostic Pending",
    badgeClass: "bg-amber-50 text-amber-800 ring-amber-600/20",
    description:
      "Complete your initial Git, code, and debugging diagnostic in Onboarding so your mentor can confirm your starting readiness pathway.",
    ctaLabel: "Open Onboarding Diagnostic",
    ctaHref: "/onboarding",
  },
  draft_in_progress: {
    label: "Draft In Progress",
    badgeClass: "bg-sky-50 text-sky-800 ring-sky-600/20",
    description:
      "You have an unsubmitted diagnostic draft. Finish and submit it in Onboarding to receive your readiness pathway review.",
    ctaLabel: "Resume Diagnostic Draft",
    ctaHref: "/onboarding",
  },
  awaiting_review: {
    label: "Submitted · Under Review",
    badgeClass: "bg-indigo-50 text-indigo-800 ring-indigo-600/20",
    description:
      "Your diagnostic practical has been submitted and is waiting for mentor assessment. Continue with your daily missions while it is reviewed.",
    ctaLabel: "View Diagnostic Status",
    ctaHref: "/onboarding",
  },
  assessed_foundation: {
    label: "Foundation Readiness Route",
    badgeClass: "bg-violet-50 text-violet-800 ring-violet-600/20",
    description:
      "You are on the Foundation readiness pathway. Lower initial readiness triggers guided mentor support and targeted practice — never exclusion.",
    ctaLabel: "View Onboarding & Reattempt",
    ctaHref: "/onboarding",
  },
  assessed_accelerated: {
    label: "Accelerated Readiness Route",
    badgeClass: "bg-emerald-50 text-emerald-800 ring-emerald-600/20",
    description:
      "You are on the Accelerated readiness pathway. Keep progressing through your roadmap missions and session checkpoints.",
    ctaLabel: "Go to Missions",
    ctaHref: "/app/missions",
  },
};

export function MissionDiagnosticsCard({
  diagnostics,
}: MissionDiagnosticsCardProps) {
  const {
    handoffStatus,
    activePathway,
    latestAttempt,
    attemptsCount,
    hasReattemptPlan,
  } = diagnostics;
  const meta = STATUS_META[handoffStatus];

  const isAssessed =
    handoffStatus === "assessed_foundation" ||
    handoffStatus === "assessed_accelerated";

  return (
    <section
      aria-labelledby="mission-diagnostics-heading"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs sm:p-6"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wider text-indigo-700 uppercase">
              <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
              Readiness &amp; Mission Diagnostics (F04)
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${meta.badgeClass}`}
            >
              {isAssessed ? (
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              ) : handoffStatus === "awaiting_review" ? (
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {meta.label}
            </span>
          </div>

          <h2
            id="mission-diagnostics-heading"
            className="text-lg font-bold tracking-tight text-slate-900"
          >
            {activePathway
              ? `${activePathway.pathway === "accelerated" ? "Accelerated" : "Foundation"} Pathway Active`
              : "Diagnostic Handoff to Daily Missions"}
          </h2>

          <p className="max-w-2xl text-sm leading-relaxed text-slate-600">
            {meta.description}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap gap-2">
          <Button
            asChild
            size="sm"
            variant={isAssessed ? "outline" : "default"}
          >
            <Link href={meta.ctaHref}>
              {meta.ctaLabel}
              <ArrowRight className="ml-1.5 h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </Button>
          {meta.ctaHref !== "/app/missions" && (
            <Button asChild size="sm" variant="outline">
              <Link href="/app/missions">
                <Target
                  className="mr-1.5 h-3.5 w-3.5 text-slate-500"
                  aria-hidden="true"
                />
                Missions
              </Link>
            </Button>
          )}
        </div>
      </div>

      {(latestAttempt || activePathway) && (
        <div className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2 lg:grid-cols-3">
          {latestAttempt && (
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                Latest Attempt
              </p>
              <p className="mt-1 text-sm font-semibold text-slate-900">
                Attempt #{latestAttempt.attemptNumber} ·{" "}
                <span className="capitalize">{latestAttempt.status}</span>
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                {attemptsCount} total attempt{attemptsCount === 1 ? "" : "s"}
              </p>
            </div>
          )}

          {latestAttempt?.feedback && (
            <div className="rounded-xl bg-slate-50 p-3 sm:col-span-2">
              <p className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                Reviewer Feedback
              </p>
              <p className="mt-1 text-sm leading-relaxed text-slate-700">
                {latestAttempt.feedback}
              </p>
            </div>
          )}

          {hasReattemptPlan && latestAttempt?.reattemptPlan && (
            <div className="rounded-xl border border-violet-100 bg-violet-50/60 p-3 sm:col-span-2 lg:col-span-3">
              <p className="text-[11px] font-semibold tracking-wider text-violet-700 uppercase">
                Guided Reattempt Plan
              </p>
              <p className="mt-1 text-sm leading-relaxed text-violet-950">
                {latestAttempt.reattemptPlan}
              </p>
            </div>
          )}
        </div>
      )}

      <p className="mt-4 text-xs text-slate-500">
        Initial skill diagnostics are submitted and assessed in{" "}
        <Link
          href="/onboarding"
          className="font-medium text-indigo-700 hover:underline"
        >
          Onboarding
        </Link>
        . Learning diagnostics guide readiness support and never generate XP or
        VC awards.
      </p>
    </section>
  );
}
