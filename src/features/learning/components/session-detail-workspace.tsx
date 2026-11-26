"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  ExternalLink,
  FolderArchive,
  Lock,
  MapPin,
  PlayCircle,
  ShieldAlert,
  ShieldCheck,
  Target,
  User,
  Video,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { StudentSessionDetailData } from "../types/sessions";

interface SessionDetailWorkspaceProps {
  initialData: StudentSessionDetailData;
}

export function SessionDetailWorkspace({
  initialData,
}: SessionDetailWorkspaceProps) {
  const { session, speakers, resources, connectedMission, attendanceStatus } =
    initialData;

  const isDelivered = session.status === "delivered";
  const isCancelled = session.status === "cancelled";

  return (
    <div className="space-y-8">
      {/* Top Breadcrumb & Status */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Button variant="ghost" size="sm" asChild className="gap-2">
          <Link href="/app/sessions">
            <ArrowLeft className="h-4 w-4" />
            Back to Session Calendar
          </Link>
        </Button>

        <div className="flex items-center gap-2">
          {attendanceStatus && (
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold capitalize ring-1 ring-inset",
                attendanceStatus === "present"
                  ? "bg-emerald-50 text-emerald-700 ring-emerald-600/20"
                  : attendanceStatus === "async_completed"
                    ? "bg-indigo-50 text-indigo-700 ring-indigo-600/20"
                    : "bg-slate-100 text-slate-700 ring-slate-200",
              )}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Attendance: {attendanceStatus.replace("_", " ")}
            </span>
          )}

          {isDelivered ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-600/20 ring-inset">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              Delivered
            </span>
          ) : isCancelled ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700 ring-1 ring-rose-600/20 ring-inset">
              <ShieldAlert className="h-3.5 w-3.5 text-rose-600" />
              Cancelled · Backup Practical Active
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700 ring-1 ring-blue-600/20 ring-inset">
              <Clock className="h-3.5 w-3.5 text-blue-600" />
              Scheduled Session
            </span>
          )}
        </div>
      </div>

      {/* Main Brief Card */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs sm:p-8">
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-md bg-indigo-50 px-2.5 py-1 font-semibold text-indigo-700 ring-1 ring-indigo-500/20 ring-inset">
              Day {session.dayNumber} · {session.code}
            </span>
            <span className="rounded-md bg-violet-50 px-2.5 py-1 font-semibold text-violet-700">
              Phase {session.phaseSequence}: {session.phaseName}
            </span>
            {session.trackName && (
              <span className="rounded-md bg-slate-100 px-2.5 py-1 font-medium text-slate-700">
                Track: {session.trackName}
              </span>
            )}
            <span className="flex items-center gap-1 text-slate-500">
              <Clock className="h-3.5 w-3.5" /> ~{session.durationMinutes} mins
              (daily workload allowance)
            </span>
            {session.locationLabel && (
              <span className="flex items-center gap-1 text-slate-500">
                <MapPin className="h-3.5 w-3.5" /> {session.locationLabel}
              </span>
            )}
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            {session.title}
          </h1>

          {session.objectives && (
            <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-4 text-sm leading-relaxed text-slate-700">
              <h4 className="mb-1 font-semibold text-slate-900">
                Session Objectives &amp; Curriculum Scope
              </h4>
              <p>{session.objectives}</p>
            </div>
          )}

          {/* Backup Practical Session Notice if Cancelled */}
          {isCancelled && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-xs leading-relaxed text-amber-900">
              <h4 className="mb-1 flex items-center gap-1.5 font-bold text-amber-950">
                <ShieldAlert className="h-4 w-4 text-amber-600" />
                Internal Backup Practical Activated (SOP F05 / R02)
              </h4>
              <p>
                The scheduled external speaker was cancelled. In accordance with
                curriculum continuity rules, this block transitions to an
                internal supervised practical workshop led by pod mentors. All
                related mission exercises and code reviews proceed normally.
              </p>
            </div>
          )}

          {/* Timing details */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-4 text-xs text-slate-500">
            <div>
              {session.scheduledStart ? (
                <span>
                  <strong>Scheduled Live:</strong>{" "}
                  {new Date(session.scheduledStart).toLocaleString([], {
                    weekday: "long",
                    month: "long",
                    day: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                  {session.scheduledEnd &&
                    ` – ${new Date(session.scheduledEnd).toLocaleTimeString(
                      [],
                      {
                        hour: "2-digit",
                        minute: "2-digit",
                      },
                    )}`}
                </span>
              ) : (
                <span>Standard Delivery on Cohort Day {session.dayNumber}</span>
              )}
            </div>

            {session.locationLabel && (
              <span className="font-semibold text-slate-700">
                Location / Virtual Room: {session.locationLabel}
              </span>
            )}
          </div>
        </div>
      </section>

      {/* Two-Column Grid: Left (Speakers & Asynchronous Recording), Right (Resources & Connected Mission) */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
        {/* Left Column (lg:col-span-2): Speakers & Async Player */}
        <div className="space-y-6 lg:col-span-2">
          {/* Speakers Section */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-7">
            <h2 className="mb-4 flex items-center gap-2 text-base font-bold text-slate-900 sm:text-lg">
              <User className="h-5 w-5 text-indigo-600" />
              Session Speaker &amp; Instructor Profiles
            </h2>

            {speakers.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 p-4 text-xs text-slate-500 italic">
                Facilitated by cohort mentors and technical curriculum leads.
              </p>
            ) : (
              <div className="space-y-4">
                {speakers.map((speaker) => (
                  <div
                    key={speaker.id}
                    className="flex flex-col justify-between space-y-3 rounded-xl border border-slate-100 bg-slate-50/60 p-4 text-xs sm:p-5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-sm font-bold text-slate-900">
                            {speaker.displayName}
                          </h3>
                          {speaker.status === "confirmed" ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
                              <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                              Confirmed
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700 ring-1 ring-amber-200">
                              Proposed
                            </span>
                          )}
                          {speaker.isBackup && (
                            <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] text-slate-700">
                              Backup Speaker
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-slate-500 capitalize">
                          {speaker.kind} Guest Lecturer / Technical Lead
                        </span>
                      </div>
                    </div>

                    {speaker.publicBio && (
                      <p className="text-xs leading-relaxed text-slate-600">
                        {speaker.publicBio}
                      </p>
                    )}

                    <div className="border-t border-slate-200/60 pt-2 text-[11px] text-slate-400">
                      Speaker details follow student privacy standards. Private
                      contact, travel, and compensation data are protected.
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Asynchronous Catch-Up & Recording Player */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-7">
            <h2 className="mb-2 flex items-center gap-2 text-base font-bold text-slate-900 sm:text-lg">
              <Video className="h-5 w-5 text-indigo-600" />
              Asynchronous Recording &amp; Catch-Up
            </h2>
            <p className="mb-4 text-xs text-slate-500">
              Review session recordings and materials if you missed the live
              workshop or need to revisit concepts.
            </p>

            {session.hasRecordingConsent ? (
              <div className="space-y-4">
                <div className="rounded-xl border border-emerald-100 bg-emerald-50/40 p-4 text-xs text-emerald-950">
                  <div className="flex items-center gap-2 font-semibold text-emerald-900">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    Recording Consent Verified
                  </div>
                  <p className="mt-1 leading-relaxed">
                    Speaker recording consent has been formally ratified for
                    this cohort intake. You may access the full session stream
                    below.
                  </p>
                </div>

                {session.asyncAlternativeUrl && (
                  <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                    <div>
                      <h4 className="text-xs font-bold text-slate-900">
                        Workshop Recording Stream
                      </h4>
                      <p className="text-[11px] text-slate-500">
                        Full recording of the live masterclass delivery and
                        Q&amp;A.
                      </p>
                    </div>
                    <a
                      href={session.asyncAlternativeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-2xs hover:bg-indigo-700"
                    >
                      <PlayCircle className="h-4 w-4" />
                      Watch Recording
                    </a>
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-5 text-xs text-slate-600">
                <div className="flex items-start gap-2.5">
                  <Lock className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                  <div className="space-y-1">
                    <strong className="font-semibold text-slate-900">
                      Recording Unavailable (Consent Pending or Protected)
                    </strong>
                    <p className="leading-relaxed">
                      Per Vedam Privacy Rule <strong>F22</strong>, session
                      recordings require explicit speaker recording consent
                      before publication to students. If consent is ratified or
                      alternative practical materials are uploaded, they will
                      appear here.
                    </p>
                  </div>
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Connected Mission & Resources */}
        <div className="space-y-6">
          {/* Connected Follow-Up Mission */}
          <section className="rounded-2xl border border-indigo-100 bg-gradient-to-br from-indigo-50/30 via-white to-purple-50/15 p-5 shadow-xs sm:p-6">
            <div className="mb-3 flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-bold text-indigo-700 uppercase">
                <Target className="h-4 w-4" />
                Follow-Up Mission
              </span>
              <span className="text-[11px] text-slate-400">
                Core Curriculum
              </span>
            </div>

            {connectedMission ? (
              <div className="space-y-3">
                <h3 className="text-sm font-bold text-slate-900">
                  {connectedMission.code}: {connectedMission.title}
                </h3>
                <p className="text-xs text-slate-600">
                  Complete the hands-on daily build connected to this session to
                  solidify concepts and submit your solution for mentor review.
                </p>

                <div className="pt-2">
                  <Button
                    size="sm"
                    asChild
                    className="w-full bg-indigo-600 text-white hover:bg-indigo-700"
                  >
                    <Link href={`/app/missions/${connectedMission.id}`}>
                      Open Mission Brief &amp; Submit →
                    </Link>
                  </Button>
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-500 italic">
                No direct daily mission linked to this session. Check your
                180-Day Roadmap for current phase objectives.
              </p>
            )}
          </section>

          {/* Workshop Resources & Templates */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
            <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900">
              <FolderArchive className="h-4 w-4 text-indigo-600" />
              Session Resources &amp; Artifacts
            </h3>

            {resources.length === 0 ? (
              <p className="text-xs text-slate-400 italic">
                No slide decks or external repositories attached to this session
                yet.
              </p>
            ) : (
              <ul className="space-y-2 text-xs">
                {resources.map((resource) => (
                  <li
                    key={resource.id}
                    className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 p-2.5"
                  >
                    <span className="truncate font-medium text-slate-800">
                      {resource.title}
                    </span>
                    {resource.url && (
                      <a
                        href={resource.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:text-indigo-800"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Open
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* PRD Invariant Notice */}
          <div className="space-y-1.5 rounded-xl border border-slate-200/80 bg-slate-50/50 p-4 text-xs leading-relaxed text-slate-600">
            <div className="flex items-center gap-1.5 font-semibold text-slate-800">
              <ShieldCheck className="h-4 w-4 text-indigo-600" />
              Session Attendance &amp; Privacy (F05 / F22)
            </div>
            <p>
              • Attendance and session participation count toward syllabus
              progress only.
            </p>
            <p>
              • Per core invariant <strong>IA04</strong>, attending workshops or
              watching recordings never writes contribution XP or spendable VC.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
