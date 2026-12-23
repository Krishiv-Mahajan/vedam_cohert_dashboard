"use client";

import React, { useState, useTransition } from "react";
import Link from "next/link";
import {
  GraduationCap,
  Award,
  Coins,
  CheckCircle2,
  Users,
  Clock,
  Sparkles,
  BookOpen,
  ArrowRight,
  ShieldAlert,
  Loader2,
  ExternalLink,
} from "lucide-react";
import type { AlumniStatusResponse } from "../types/alumni";
import { updateDirectoryOptIn } from "../actions/update-directory-opt-in";

interface AlumniDashboardProps {
  initialData: AlumniStatusResponse;
  userEmail: string;
}

export function AlumniDashboard({
  initialData,
  userEmail,
}: AlumniDashboardProps) {
  const [data, setData] = useState<AlumniStatusResponse>(initialData);
  const [isPending, startTransition] = useTransition();
  const [optInSuccess, setOptInSuccess] = useState(false);
  const [optInError, setOptInError] = useState<string | null>(null);

  const {
    isGraduated,
    graduationRecord,
    alumniMembership,
    balances,
    publishedTerms,
    cohortEnrollment,
    hasMentorRole,
  } = data;

  const isEnrolled = cohortEnrollment
    ? cohortEnrollment.status === "active" ||
      cohortEnrollment.status === "paused"
    : false;

  const handleToggleDirectory = (checked: boolean) => {
    if (!alumniMembership) return;
    setOptInError(null);
    setOptInSuccess(false);

    startTransition(async () => {
      const res = await updateDirectoryOptIn(alumniMembership.id, checked);
      if (res.success) {
        setData((prev) => ({
          ...prev,
          alumniMembership: prev.alumniMembership
            ? { ...prev.alumniMembership, directoryOptIn: checked }
            : null,
        }));
        setOptInSuccess(true);
        setTimeout(() => setOptInSuccess(false), 3000);
      } else {
        setOptInError(res.error || "Failed to update directory preference");
      }
    });
  };

  return (
    <div className="space-y-8">
      {/* Hero Banner */}
      <div className="relative overflow-hidden rounded-3xl border border-purple-200 bg-gradient-to-br from-purple-900 via-indigo-950 to-slate-900 p-8 text-white shadow-xl">
        <div className="relative z-10 max-w-3xl space-y-4">
          <div className="inline-flex items-center gap-2 rounded-full border border-purple-300/30 bg-purple-500/20 px-3.5 py-1 text-xs font-semibold text-purple-200 backdrop-blur-md">
            <GraduationCap className="h-3.5 w-3.5 text-purple-300" />
            <span>Alumni &amp; Continuing Community (F35 / S16)</span>
            {userEmail && (
              <span className="text-2xs font-mono text-purple-300/80">
                · {userEmail}
              </span>
            )}
          </div>

          <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
            {isGraduated
              ? "Welcome to the Vedam Alumni Network"
              : isEnrolled
                ? "Continuing Academic Progression"
                : "Alumni & Continuing Community"}
          </h1>

          <p className="text-sm leading-relaxed text-purple-100/90 sm:text-base">
            {isGraduated
              ? `You successfully graduated from ${cohortEnrollment?.cohortName || "your cohort"} on ${
                  graduationRecord?.graduatedAt
                    ? new Date(graduationRecord.graduatedAt).toLocaleDateString(
                        "en-US",
                        {
                          year: "numeric",
                          month: "long",
                          day: "numeric",
                        },
                      )
                    : "record completion"
                }. Your lifetime XP, contribution history, and wallet balances are 100% preserved.`
              : isEnrolled
                ? `You are currently enrolled in ${cohortEnrollment?.cohortName || "your cohort"} (Year ${
                    cohortEnrollment?.academicYear || 1
                  }). Review your graduation trajectory and published alumni continuity terms below.`
                : "Review published graduation policies, continuity benefits, and lifetime alumni community terms below."}
          </p>
        </div>

        {/* Decorative background glow */}
        <div className="pointer-events-none absolute -top-16 -right-16 h-80 w-80 rounded-full bg-purple-500/10 blur-3xl" />
        <div className="pointer-events-none absolute right-1/3 -bottom-16 h-64 w-64 rounded-full bg-indigo-500/15 blur-2xl" />
      </div>

      {/* Metrics Row: Lifetime XP & Balances Preservation */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* Metric 1: Lifetime XP */}
        <div className="rounded-2xl border border-purple-100 bg-card p-5 shadow-card">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">
              Lifetime Earned XP
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-purple-50 text-purple-700">
              <Sparkles className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-black text-foreground">
              {balances.lifetimeXp.toLocaleString()}
            </span>
            <span className="text-xs font-semibold text-purple-600">XP</span>
          </div>
          <p className="text-2xs mt-1 text-muted-foreground">
            Persistent &amp; non-spendable; never resets across cohorts
          </p>
        </div>

        {/* Metric 2: Available VC */}
        <div className="rounded-2xl border border-purple-100 bg-card p-5 shadow-card">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">
              Available Vedam Credits (VC)
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
              <Coins className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-black text-emerald-700">
              {balances.availableVc.toLocaleString()}
            </span>
            <span className="text-xs font-semibold text-emerald-600">VC</span>
          </div>
          <p className="text-2xs mt-1 text-muted-foreground">
            Posted: {balances.postedVc} VC · Active Holds:{" "}
            {balances.activeHoldsVc} VC
          </p>
        </div>

        {/* Metric 3: Alumni Status */}
        <div className="rounded-2xl border border-purple-100 bg-card p-5 shadow-card">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">
              Community Status
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-700">
              <Users className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold tracking-wider uppercase ${
                isGraduated
                  ? "border border-purple-200 bg-purple-100 text-purple-900"
                  : isEnrolled
                    ? "border border-emerald-200 bg-emerald-50 text-emerald-700"
                    : "border border-border bg-zinc-100 text-zinc-700"
              }`}
            >
              {isGraduated ? (
                <>
                  <GraduationCap className="h-3.5 w-3.5" />
                  <span>Alumni Active</span>
                </>
              ) : isEnrolled ? (
                <>
                  <Clock className="h-3.5 w-3.5" />
                  <span>Enrolled Student</span>
                </>
              ) : (
                <>
                  <Users className="h-3.5 w-3.5" />
                  <span>Community Member</span>
                </>
              )}
            </span>
          </div>
          <p className="text-2xs mt-1 text-muted-foreground">
            {cohortEnrollment?.cohortCode || "Cohort"} · Year{" "}
            {cohortEnrollment?.academicYear || 1}
          </p>
        </div>

        {/* Metric 4: Redemption Window */}
        <div className="rounded-2xl border border-purple-100 bg-card p-5 shadow-card">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">
              VC Redemption Window
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
              <Clock className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            {publishedTerms?.redemptionWindowDays !== null &&
            publishedTerms?.redemptionWindowDays !== undefined ? (
              <>
                <span className="text-2xl font-black text-foreground">
                  {publishedTerms.redemptionWindowDays}
                </span>
                <span className="text-xs font-semibold text-amber-600">
                  Days
                </span>
              </>
            ) : (
              <span className="text-sm font-bold text-amber-800">
                {publishedTerms ? "Not published" : "Terms pending"}
              </span>
            )}
          </div>
          <p className="text-2xs mt-1 text-muted-foreground">
            {publishedTerms?.redemptionWindowDays !== null &&
            publishedTerms?.redemptionWindowDays !== undefined
              ? "Published term under approved graduate policy"
              : publishedTerms
                ? "Redemption window not specified in active graduate_terms version"
                : "Awaiting approved graduate_terms policy version"}
          </p>
        </div>
      </div>

      {/* Section 1: Academic Graduation Credential (if graduated) */}
      {isGraduated && graduationRecord && (
        <div className="rounded-3xl border border-purple-100 bg-card p-6 shadow-xs sm:p-8">
          <div className="flex items-center gap-3 border-b border-border pb-5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-50 text-purple-700">
              <Award className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-foreground sm:text-lg">
                Official Graduation Credential &amp; Transcript Summary
              </h2>
              <p className="text-xs text-muted-foreground">
                Authoritative record signed by curriculum lead and stored
                immutably.
              </p>
            </div>
          </div>

          <div className="mt-6 space-y-5 text-xs">
            <div>
              <span className="text-2xs font-semibold tracking-wider text-muted-foreground uppercase">
                Verified Learning Outcome
              </span>
              <div className="mt-1.5 rounded-2xl border border-purple-100 bg-purple-50/40 p-4 text-sm leading-relaxed font-medium text-purple-950">
                &ldquo;{graduationRecord.learningOutcome}&rdquo;
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-xl border border-border bg-muted/70 p-3.5">
                <span className="text-2xs font-medium text-muted-foreground uppercase">
                  Handover Completed
                </span>
                <p className="mt-1 text-xs font-bold text-foreground">
                  {new Date(
                    graduationRecord.handoverCompletedAt,
                  ).toLocaleDateString("en-US", {
                    year: "numeric",
                    month: "long",
                    day: "numeric",
                  })}
                </p>
              </div>

              <div className="rounded-xl border border-border bg-muted/70 p-3.5">
                <span className="text-2xs font-medium text-muted-foreground uppercase">
                  Signed By
                </span>
                <p className="mt-1 text-xs font-bold text-foreground">
                  {graduationRecord.signedByName || "Programme Director"}
                </p>
              </div>

              <div className="rounded-xl border border-border bg-muted/70 p-3.5">
                <span className="text-2xs font-medium text-muted-foreground uppercase">
                  Policy Version
                </span>
                <p className="mt-1 text-xs font-bold text-foreground">
                  Version {graduationRecord.policyVersionNumber ?? 1}{" "}
                  (graduate_terms)
                </p>
              </div>
            </div>

            {graduationRecord.transcriptSummary && (
              <div>
                <span className="text-2xs font-semibold tracking-wider text-muted-foreground uppercase">
                  Transcript Commendations
                </span>
                <p className="mt-1 text-xs leading-relaxed text-foreground">
                  {graduationRecord.transcriptSummary}
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Section 2: Published Alumni Benefits & College-Exit Terms */}
      <div className="rounded-3xl border border-purple-100 bg-card p-6 shadow-xs sm:p-8">
        <div className="flex items-center gap-3 border-b border-border pb-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
            <BookOpen className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-foreground sm:text-lg">
              Published Alumni Terms &amp; Advance Disclosures
            </h2>
            <p className="text-xs text-muted-foreground">
              Governed by policy key{" "}
              <code className="font-mono text-purple-700">graduate_terms</code>{" "}
              (Launch Decision D12).
            </p>
          </div>
        </div>

        <div className="mt-6 space-y-6 text-xs">
          {/* Policy Invariant Explanation */}
          <div className="rounded-2xl border border-indigo-100 bg-indigo-50/50 p-5">
            <h3 className="text-xs font-bold text-indigo-950">
              Balance Protection &amp; Catalogue Redemption Terms
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-indigo-900">
              {publishedTerms?.vcRetention ??
                "Balance retention terms are not specified in an active approved graduate_terms policy version."}
            </p>
          </div>

          {/* Benefits Grid */}
          <div>
            <h3 className="text-xs font-bold text-foreground">
              Continuing Community Privileges
            </h3>
            {publishedTerms && publishedTerms.benefits.length > 0 ? (
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                {publishedTerms.benefits.map((benefit) => (
                  <div
                    key={benefit}
                    className="flex items-center gap-2.5 rounded-xl border border-border bg-muted/70 p-3 text-xs"
                  >
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                    <span className="font-semibold text-foreground capitalize">
                      {benefit.replace(/_/g, " ")}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-2 rounded-xl border border-amber-200 bg-amber-50/50 p-3 text-xs text-amber-900">
                {publishedTerms
                  ? "No continuing community benefits are listed in the active graduate_terms policy version. Unconfirmed sponsored benefits remain disabled."
                  : "Graduate and early-exit benefit terms are awaiting an approved graduate_terms policy version (D12). Unconfirmed sponsored benefits remain disabled."}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Section 3: Alumni Directory Opt-In Settings (Only if graduated) */}
      {isGraduated && alumniMembership && (
        <div className="rounded-3xl border border-purple-100 bg-card p-6 shadow-xs sm:p-8">
          <div className="flex items-center justify-between border-b border-border pb-5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                <Users className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-foreground sm:text-lg">
                  Alumni Community Directory Visibility
                </h2>
                <p className="text-xs text-muted-foreground">
                  Control whether your profile is discoverable by fellow
                  verified alumni.
                </p>
              </div>
            </div>
          </div>

          <div className="mt-6 space-y-4">
            <div className="flex items-center justify-between rounded-2xl border border-border bg-muted/50 p-5">
              <div className="space-y-1">
                <p className="text-xs font-bold text-foreground">
                  Opt in to Verified Alumni Directory
                </p>
                <p className="text-2xs max-w-lg text-muted-foreground">
                  When enabled, fellow active graduates who have also opted in
                  can discover your public profile, primary track, and verified
                  contribution achievements.
                </p>
              </div>

              <div className="flex items-center gap-3">
                {isPending && (
                  <Loader2 className="h-4 w-4 animate-spin text-purple-600" />
                )}
                <label className="relative inline-flex cursor-pointer items-center">
                  <input
                    type="checkbox"
                    checked={alumniMembership.directoryOptIn}
                    disabled={isPending}
                    onChange={(e) => handleToggleDirectory(e.target.checked)}
                    className="peer sr-only"
                  />
                  <div className="peer h-6 w-11 rounded-full bg-gray-200 peer-checked:bg-purple-600 peer-focus:outline-none after:absolute after:top-[2px] after:left-[2px] after:h-5 after:w-5 after:rounded-full after:border after:border-border after:bg-card after:transition-all after:content-[''] peer-checked:after:translate-x-full peer-checked:after:border-white" />
                </label>
              </div>
            </div>

            {optInSuccess && (
              <div className="text-2xs rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-emerald-800">
                Directory preference updated successfully.
              </div>
            )}

            {optInError && (
              <div className="text-2xs rounded-xl border border-rose-200 bg-rose-50 p-3 text-rose-800">
                {optInError}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Section 4: Mentorship Privilege Separation Notice */}
      <div className="rounded-3xl border border-amber-200 bg-amber-50/50 p-6 sm:p-8">
        <div className="flex items-start gap-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <div className="space-y-2">
            <h3 className="text-sm font-bold text-amber-950 sm:text-base">
              Mentor Powers Require an Independent Assessed Role Grant
            </h3>
            <p className="text-xs leading-relaxed text-amber-900">
              In accordance with Feature Book <strong>F35</strong> rules and
              boundaries:{" "}
              <em>
                &ldquo;Graduation never automatically creates a mentor
                account.&rdquo;
              </em>{" "}
              Alumni who wish to supervise pods, host office hours, or evaluate
              milestone submissions must be independently recommended and
              assessed under the F31 role grant framework with two-person
              separation of duties.
            </p>
            <div className="pt-2">
              {hasMentorRole ? (
                <span className="text-2xs inline-flex items-center gap-1.5 rounded-lg bg-emerald-100 px-3 py-1 font-bold text-emerald-900">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>
                    You possess an active, assessed Pod Mentor role grant
                  </span>
                </span>
              ) : (
                <span className="text-2xs inline-flex items-center gap-1.5 font-medium text-amber-800">
                  <span>
                    Current Mentor Authorization: None (Standard Graduate
                    Access)
                  </span>
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Section 5: Cross-Module Records, Portfolio & Ledger Links */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Link
          href="/app/portfolio"
          className="group flex items-center justify-between rounded-2xl border border-border bg-card p-5 shadow-card transition-all hover:border-purple-300 hover:shadow-xs"
        >
          <div>
            <h4 className="text-xs font-bold text-foreground group-hover:text-purple-900">
              Historic Portfolio &amp; Consent
            </h4>
            <p className="text-2xs mt-0.5 text-muted-foreground">
              Manage preserved evidence and item-level publication consent.
            </p>
          </div>
          <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-1 group-hover:text-purple-600" />
        </Link>

        <Link
          href="/app/assessments"
          className="group flex items-center justify-between rounded-2xl border border-border bg-card p-5 shadow-card transition-all hover:border-purple-300 hover:shadow-xs"
        >
          <div>
            <h4 className="text-xs font-bold text-foreground group-hover:text-purple-900">
              Assessments &amp; Graduation Record
            </h4>
            <p className="text-2xs mt-0.5 text-muted-foreground">
              Review milestone history and signed graduation outcomes.
            </p>
          </div>
          <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-1 group-hover:text-purple-600" />
        </Link>

        <Link
          href="/rewards/wallet"
          className="group flex items-center justify-between rounded-2xl border border-border bg-card p-5 shadow-card transition-all hover:border-purple-300 hover:shadow-xs"
        >
          <div>
            <h4 className="text-xs font-bold text-foreground group-hover:text-purple-900">
              Wallet, Lifetime XP &amp; VC Holds
            </h4>
            <p className="text-2xs mt-0.5 text-muted-foreground">
              Inspect your append-only XP/VC ledger and active holds.
            </p>
          </div>
          <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-1 group-hover:text-purple-600" />
        </Link>

        <Link
          href="/rewards/reservations"
          className="group flex items-center justify-between rounded-2xl border border-border bg-card p-5 shadow-card transition-all hover:border-purple-300 hover:shadow-xs"
        >
          <div>
            <h4 className="text-xs font-bold text-foreground group-hover:text-purple-900">
              Redemption &amp; Fulfillment History
            </h4>
            <p className="text-2xs mt-0.5 text-muted-foreground">
              Track preserved reward reservations and benefit redemptions.
            </p>
          </div>
          <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-1 group-hover:text-purple-600" />
        </Link>

        <Link
          href="/rewards/catalogue"
          className="group flex items-center justify-between rounded-2xl border border-border bg-card p-5 shadow-card transition-all hover:border-purple-300 hover:shadow-xs"
        >
          <div>
            <h4 className="text-xs font-bold text-foreground group-hover:text-purple-900">
              Confirmed Rewards &amp; Benefits
            </h4>
            <p className="text-2xs mt-0.5 text-muted-foreground">
              Browse confirmed catalogue items and approved benefits.
            </p>
          </div>
          <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-1 group-hover:text-purple-600" />
        </Link>

        <Link
          href="/settings/profile"
          className="group flex items-center justify-between rounded-2xl border border-border bg-card p-5 shadow-card transition-all hover:border-purple-300 hover:shadow-xs"
        >
          <div>
            <h4 className="text-xs font-bold text-foreground group-hover:text-purple-900">
              Member Profile &amp; Linked Identities
            </h4>
            <p className="text-2xs mt-0.5 text-muted-foreground">
              Review your linked GitHub handle and verified institutional
              affiliation.
            </p>
          </div>
          <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-1 group-hover:text-purple-600" />
        </Link>

        <Link
          href="/showcase"
          className="group flex items-center justify-between rounded-2xl border border-border bg-card p-5 shadow-card transition-all hover:border-purple-300 hover:shadow-xs"
        >
          <div>
            <h4 className="text-xs font-bold text-foreground group-hover:text-purple-900">
              Public Showcase &amp; Hall of Fame
            </h4>
            <p className="text-2xs mt-0.5 text-muted-foreground">
              Browse public project showcases and historical cohort recognition
              boards.
            </p>
          </div>
          <ExternalLink className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-1 group-hover:text-purple-600" />
        </Link>
      </div>
    </div>
  );
}
