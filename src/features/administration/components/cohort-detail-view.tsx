"use client";

import React, { useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import {
  ArrowLeft,
  Calendar,
  Users,
  Settings,
  AlertTriangle,
  CheckCircle2,
  Save,
  Loader2,
  CalendarDays,
  GraduationCap,
  ClipboardList,
  BookOpen,
  ArrowRightLeft,
  ListChecks,
} from "lucide-react";
import type {
  CohortDetail,
  CohortDayItem,
  CohortTrackStatus,
} from "../types/cohorts";
import type { CohortPlacementDeskData } from "../types/placements";
import { CohortStatusBadge } from "./cohort-status-badge";
import { updateCohortSettings } from "../actions/update-cohort-settings";
import { updateCohortTrackCapacity } from "../actions/update-cohort-track-capacity";
import type { CohortMemberItem } from "../queries/get-cohort-members";
import type { AdmissionsApplicationItem } from "@/features/identity/types/application";
import type {
  StaffDiagnosticItem,
  CohortDiagnosticsSummary,
} from "@/features/identity/types/onboarding";
import type { CohortOnboardingSetupData } from "@/features/identity/queries/get-cohort-onboarding-setup";

const TrackPlacementDesk = dynamic(() =>
  import("./track-placement-desk").then((m) => m.TrackPlacementDesk),
);
const DraftCalendarDialog = dynamic(() =>
  import("./draft-calendar-dialog").then((m) => m.DraftCalendarDialog),
);
const AddPauseDialog = dynamic(() =>
  import("./add-pause-dialog").then((m) => m.AddPauseDialog),
);
const ApproveCalendarDialog = dynamic(() =>
  import("./approve-calendar-dialog").then((m) => m.ApproveCalendarDialog),
);
const PauseCohortDialog = dynamic(() =>
  import("./pause-cohort-dialog").then((m) => m.PauseCohortDialog),
);
const CohortMembersTab = dynamic(() =>
  import("./cohort-members-tab").then((m) => m.CohortMembersTab),
);
const AdmissionsDesk = dynamic(() =>
  import("@/features/identity/components/admissions-desk").then(
    (m) => m.AdmissionsDesk,
  ),
);
const DiagnosticAssessmentDesk = dynamic(() =>
  import("@/features/identity/components/diagnostic-assessment-desk").then(
    (m) => m.DiagnosticAssessmentDesk,
  ),
);
const OnboardingSetupDesk = dynamic(() =>
  import("@/features/identity/components/onboarding-setup-desk").then(
    (m) => m.OnboardingSetupDesk,
  ),
);

interface CohortDetailViewProps {
  cohort: CohortDetail;
  schedule: CohortDayItem[];
  members?: CohortMemberItem[];
  applications?: AdmissionsApplicationItem[];
  diagnostics?: StaffDiagnosticItem[];
  diagnosticsSummary?: CohortDiagnosticsSummary;
  onboardingSetup?: CohortOnboardingSetupData | null;
  placementsDeskData?: CohortPlacementDeskData | null;
  activeTab?:
    | "overview"
    | "calendar"
    | "tracks"
    | "schedule"
    | "members"
    | "admissions"
    | "onboarding"
    | "diagnostics"
    | "placements";
  currentUserId?: string | null;
  canManageGraduation?: boolean;
  canManageAdmissions?: boolean;
  canManageDiagnostics?: boolean;
  canManagePlacements?: boolean;
  isD12Resolved?: boolean;
}

const emptyDiagnosticsSummary: CohortDiagnosticsSummary = {
  total: 0,
  pending: 0,
  assessed: 0,
  draft: 0,
  foundationCount: 0,
  acceleratedCount: 0,
};

export function CohortDetailView({
  cohort,
  schedule,
  members = [],
  applications = [],
  diagnostics = [],
  diagnosticsSummary = emptyDiagnosticsSummary,
  onboardingSetup = null,
  placementsDeskData = null,
  activeTab = "overview",
  currentUserId,
  canManageGraduation = false,
  canManageAdmissions = true,
  canManageDiagnostics = true,
  canManagePlacements = true,
  isD12Resolved = false,
}: CohortDetailViewProps) {
  // State for Settings Form
  const [name, setName] = useState(cohort.name);
  const [summary, setSummary] = useState(cohort.summary ?? "");
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [settingsMessage, setSettingsMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // State for Track Capacities
  const [trackCapacities, setTrackCapacities] = useState<
    Record<string, { capacity: number | null; status: CohortTrackStatus }>
  >(
    Object.fromEntries(
      cohort.tracks.map((t) => [
        t.id,
        { capacity: t.capacity, status: t.status },
      ]),
    ),
  );
  const [savingTrackId, setSavingTrackId] = useState<string | null>(null);
  const [trackCapacityMessage, setTrackCapacityMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Schedule Filter
  const [selectedPhase, setSelectedPhase] = useState<string>("all");

  const isDraft = cohort.status === "draft";
  const { callerCapabilities } = cohort;

  // Handle Cohort Settings Save
  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingSettings(true);
    setSettingsMessage(null);

    const res = await updateCohortSettings({
      cohortId: cohort.id,
      name: name.trim(),
      summary: summary.trim() || null,
    });

    setIsSavingSettings(false);

    if (res.success) {
      setSettingsMessage({
        type: "success",
        text: "Cohort settings saved successfully.",
      });
    } else {
      setSettingsMessage({
        type: "error",
        text: res.error ?? "Failed to save cohort settings.",
      });
    }
  };

  // Handle Track Capacity Save
  const handleSaveTrackCapacity = async (cohortTrackId: string) => {
    setSavingTrackId(cohortTrackId);
    setTrackCapacityMessage(null);
    const trackConfig = trackCapacities[cohortTrackId];

    const res = await updateCohortTrackCapacity({
      cohortTrackId,
      cohortId: cohort.id,
      capacity: trackConfig?.capacity ?? null,
      status: trackConfig?.status ?? "planned",
    });

    setSavingTrackId(null);

    if (res.success) {
      setTrackCapacityMessage({
        type: "success",
        text: "Track capacity and status updated successfully.",
      });
    } else {
      setTrackCapacityMessage({
        type: "error",
        text: res.error ?? "Failed to update track capacity.",
      });
    }
  };

  // Filter Schedule Days
  const filteredSchedule = schedule.filter((day) => {
    if (selectedPhase === "all") return true;
    return day.phaseId === selectedPhase;
  });

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb & Return Link */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Link
              href="/settings/cohorts"
              className="transition-colors hover:text-purple-900"
            >
              Cohorts
            </Link>
            <span>/</span>
            <span className="font-mono font-medium text-foreground">
              {cohort.code}
            </span>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
              {cohort.name}
            </h1>
            <CohortStatusBadge status={cohort.status} />
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2">
          <PauseCohortDialog
            cohortId={cohort.id}
            currentStatus={cohort.status}
            isGovernance={callerCapabilities.isProgrammeDirector}
            hasApprovedCalendar={Boolean(cohort.approvedCalendar)}
            isD03Resolved={cohort.isD03Resolved}
          />

          <Link
            href="/settings/cohorts"
            className="flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>All Cohorts</span>
          </Link>
        </div>
      </div>

      {/* D03 Launch Gate Banner if unresolved */}
      {!cohort.isD03Resolved && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-xs text-amber-900">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div>
              <span className="font-semibold">Launch Gate D03 Note:</span> The
              programme operational timezone decision (D03) remains open. Draft
              calendar versions and track offerings can be configured, but
              calendar approval and cohort activation are gated until D03 is
              ratified by Governance in the Policy Desk.
            </div>
          </div>
        </div>
      )}

      {/* Tabs Navigation */}
      <nav
        aria-label="Cohort sections"
        className="flex overflow-x-auto border-b border-border"
      >
        <Link
          href={`/settings/cohorts/${cohort.id}?tab=overview`}
          aria-current={activeTab === "overview" ? "page" : undefined}
          scroll={false}
          className={`flex shrink-0 items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-semibold transition-colors ${
            activeTab === "overview"
              ? "border-purple-700 text-purple-900"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <Settings className="h-4 w-4" />
          <span>Intake &amp; Settings</span>
        </Link>

        <Link
          href={`/settings/cohorts/${cohort.id}?tab=calendar`}
          aria-current={activeTab === "calendar" ? "page" : undefined}
          scroll={false}
          className={`flex shrink-0 items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-semibold transition-colors ${
            activeTab === "calendar"
              ? "border-purple-700 text-purple-900"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <Calendar className="h-4 w-4" />
          <span>Calendar Versions</span>
          {cohort.approvedCalendar && (
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
          )}
        </Link>

        <Link
          href={`/settings/cohorts/${cohort.id}?tab=tracks`}
          aria-current={activeTab === "tracks" ? "page" : undefined}
          scroll={false}
          className={`flex shrink-0 items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-semibold transition-colors ${
            activeTab === "tracks"
              ? "border-purple-700 text-purple-900"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <Users className="h-4 w-4" />
          <span>Track Capacities</span>
          <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] text-muted-foreground">
            {cohort.tracks.length}
          </span>
        </Link>

        <Link
          href={`/settings/cohorts/${cohort.id}?tab=schedule`}
          aria-current={activeTab === "schedule" ? "page" : undefined}
          scroll={false}
          className={`flex shrink-0 items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-semibold transition-colors ${
            activeTab === "schedule"
              ? "border-purple-700 text-purple-900"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <CalendarDays className="h-4 w-4" />
          <span>Programme Schedule</span>
          <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] text-muted-foreground">
            {cohort.daysCount} / {cohort.plannedDays} Days
          </span>
        </Link>

        <Link
          href={`/settings/cohorts/${cohort.id}?tab=members`}
          aria-current={activeTab === "members" ? "page" : undefined}
          scroll={false}
          className={`flex shrink-0 items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-semibold transition-colors ${
            activeTab === "members"
              ? "border-purple-700 text-purple-900"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <GraduationCap className="h-4 w-4" />
          <span>Members &amp; Graduation</span>
          <span className="rounded-full bg-purple-100 px-2 py-0.5 text-[10px] font-bold text-purple-800">
            {members.length}
          </span>
        </Link>

        <Link
          href={`/settings/cohorts/${cohort.id}?tab=admissions`}
          aria-current={activeTab === "admissions" ? "page" : undefined}
          scroll={false}
          className={`flex shrink-0 items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-semibold transition-colors ${
            activeTab === "admissions"
              ? "border-purple-700 text-purple-900"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <ClipboardList className="h-4 w-4" />
          <span>Admissions</span>
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
              applications.filter((a) =>
                ["submitted", "under_review"].includes(a.status),
              ).length > 0
                ? "bg-amber-100 text-amber-800"
                : "bg-gray-100 text-muted-foreground"
            }`}
          >
            {applications.length}
          </span>
        </Link>

        <Link
          href={`/settings/cohorts/${cohort.id}?tab=diagnostics`}
          aria-current={activeTab === "diagnostics" ? "page" : undefined}
          scroll={false}
          className={`flex shrink-0 items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-semibold transition-colors ${
            activeTab === "diagnostics"
              ? "border-purple-700 text-purple-900"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <BookOpen className="h-4 w-4" />
          <span>Diagnostics (W13)</span>
          {diagnosticsSummary && diagnosticsSummary.pending > 0 ? (
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
              {diagnosticsSummary.pending}
            </span>
          ) : (
            <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] text-muted-foreground">
              {diagnostics.length}
            </span>
          )}
        </Link>

        <Link
          href={`/settings/cohorts/${cohort.id}?tab=onboarding`}
          aria-current={activeTab === "onboarding" ? "page" : undefined}
          scroll={false}
          className={`flex shrink-0 items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-semibold transition-colors ${
            activeTab === "onboarding"
              ? "border-purple-700 text-purple-900"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <ListChecks className="h-4 w-4" />
          <span>Onboarding Steps</span>
          <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] text-muted-foreground">
            {onboardingSetup?.steps.filter((s) => s.is_active).length ?? 0}
          </span>
        </Link>

        {canManagePlacements && (
          <Link
            href={`/settings/cohorts/${cohort.id}?tab=placements`}
            aria-current={activeTab === "placements" ? "page" : undefined}
            scroll={false}
            className={`flex shrink-0 items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-semibold transition-colors ${
              activeTab === "placements"
                ? "border-purple-700 text-purple-900"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <ArrowRightLeft className="h-4 w-4" />
            <span>Track Placements</span>
            {placementsDeskData && (
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  placementsDeskData.summary.awaitingPlacementCount > 0
                    ? "bg-purple-100 text-purple-800"
                    : "bg-gray-100 text-muted-foreground"
                }`}
              >
                {placementsDeskData.summary.placedCount} /{" "}
                {placementsDeskData.summary.totalMembers}
              </span>
            )}
          </Link>
        )}
      </nav>

      {/* TAB 1: INTAKE & SETTINGS */}
      {activeTab === "overview" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Settings Form */}
          <div className="rounded-xl border border-border bg-card p-6 shadow-xs lg:col-span-2">
            <h3 className="text-sm font-bold text-foreground">
              Cohort Settings
            </h3>
            <p className="mt-1 text-xs text-muted-foreground">
              Configure name, descriptive summary, and review intake rules.
            </p>

            {settingsMessage && (
              <div
                className={`mt-4 rounded-lg p-3 text-xs ${
                  settingsMessage.type === "success"
                    ? "border border-emerald-200 bg-emerald-50 text-emerald-800"
                    : "border border-rose-200 bg-rose-50 text-rose-800"
                }`}
              >
                {settingsMessage.text}
              </div>
            )}

            <form onSubmit={handleSaveSettings} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-foreground">
                  Cohort Name
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  disabled={!callerCapabilities.canEditCohort}
                  className="mt-1 w-full rounded-lg border border-border px-3 py-1.5 text-xs text-foreground focus:border-purple-600 focus:outline-hidden disabled:bg-muted disabled:text-muted-foreground"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground">
                  Summary / Operating Cadence Notes
                </label>
                <textarea
                  rows={3}
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  disabled={!callerCapabilities.canEditCohort}
                  className="mt-1 w-full rounded-lg border border-border px-3 py-1.5 text-xs text-foreground focus:border-purple-600 focus:outline-hidden disabled:bg-muted disabled:text-muted-foreground"
                />
              </div>

              {callerCapabilities.canEditCohort && (
                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    disabled={isSavingSettings}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-purple-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-purple-800 disabled:opacity-50"
                  >
                    {isSavingSettings ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Save className="h-3.5 w-3.5" />
                    )}
                    <span>Save Changes</span>
                  </button>
                </div>
              )}
            </form>
          </div>

          {/* Intake Rules & Plan Metadata Sidebar */}
          <div className="space-y-4">
            <div className="rounded-xl border border-border bg-card p-5 shadow-xs">
              <h4 className="text-xs font-bold tracking-wide text-foreground uppercase">
                Intake &amp; Eligibility
              </h4>
              <dl className="mt-3 space-y-3 text-xs">
                <div>
                  <dt className="text-muted-foreground">Cohort Code</dt>
                  <dd className="font-mono font-semibold text-foreground">
                    {cohort.code}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Intake Sequence</dt>
                  <dd className="font-semibold text-foreground">
                    Intake #{cohort.intakeNumber}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">
                    Academic Year Eligibility
                  </dt>
                  <dd className="font-semibold text-foreground">
                    {cohort.eligibleAcademicYears
                      .map((y) => `Year ${y}`)
                      .join(", ")}
                  </dd>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    {cohort.intakeNumber === 1
                      ? "Mixed Year 1 and Year 2 permitted."
                      : "First-year students only per DB constraint."}
                  </p>
                </div>
                <div>
                  <dt className="text-muted-foreground">Programme Plan</dt>
                  <dd className="font-semibold text-foreground">
                    {cohort.plannedDays} Days • {cohort.plannedSessions}{" "}
                    Sessions
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Immutable Plan Rule</dt>
                  <dd className="text-muted-foreground">
                    {isDraft
                      ? "Intake and plan size can be modified while in draft."
                      : "Intake and plan size are permanently locked once out of draft."}
                  </dd>
                </div>
              </dl>
            </div>

            {/* Launch Decision D03 */}
            <div className="rounded-xl border border-border bg-card p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold tracking-wide text-foreground uppercase">
                  Decision D03 Gate
                </h4>
                {cohort.isD03Resolved ? (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Resolved
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Open
                  </span>
                )}
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                Authoritative programme calendar timezone (America/Los_Angeles
                vs Asia/Kolkata).
              </p>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CALENDAR VERSIONS (S02) */}
      {activeTab === "calendar" && (
        <div className="space-y-6">
          {/* Active Calendar Header */}
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <Calendar className="h-5 w-5 text-emerald-700" />
                  <h3 className="text-base font-bold text-foreground">
                    {cohort.approvedCalendar
                      ? `Active Calendar (Version v${cohort.approvedCalendar.versionNumber})`
                      : "No Approved Calendar Active"}
                  </h3>
                </div>
                {cohort.approvedCalendar ? (
                  <p className="mt-1 text-xs text-muted-foreground">
                    Cohort starts on{" "}
                    <strong>{cohort.approvedCalendar.startDate}</strong> in
                    timezone <strong>{cohort.approvedCalendar.timezone}</strong>
                    . Approved at{" "}
                    {new Date(
                      cohort.approvedCalendar.approvedAt!,
                    ).toLocaleDateString("en-IN", {
                      timeZone: "Asia/Kolkata",
                    })}
                    .
                  </p>
                ) : (
                  <p className="mt-1 text-xs text-muted-foreground">
                    This cohort operates on draft calendar versions. Propose and
                    approve a calendar to publish dates.
                  </p>
                )}
              </div>

              <DraftCalendarDialog
                cohortId={cohort.id}
                defaultTimezone={
                  cohort.approvedCalendar?.timezone ?? "Asia/Kolkata"
                }
                canDraft={callerCapabilities.canDraftCalendar}
              />
            </div>
          </div>

          {/* List of Calendar Versions */}
          <div className="space-y-4">
            <h4 className="text-xs font-bold tracking-wide text-foreground uppercase">
              Calendar Version History &amp; Drafts
            </h4>

            {cohort.calendarVersions.length > 0 ? (
              cohort.calendarVersions.map((version) => (
                <div
                  key={version.id}
                  className="rounded-xl border border-border bg-card p-5 shadow-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-bold text-foreground">
                          Version v{version.versionNumber}
                        </span>
                        <span
                          className={`rounded-md px-2 py-0.5 text-xs font-medium ${
                            version.status === "approved"
                              ? "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-600/20 ring-inset"
                              : version.status === "draft"
                                ? "bg-amber-50 text-amber-800 ring-1 ring-amber-600/20 ring-inset"
                                : "bg-gray-100 text-foreground ring-1 ring-gray-600/20 ring-inset"
                          }`}
                        >
                          {version.status}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Start Date: <strong>{version.startDate}</strong> •
                        Timezone: <strong>{version.timezone}</strong>
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      {version.status === "draft" && (
                        <>
                          <AddPauseDialog
                            calendarVersionId={version.id}
                            versionNumber={version.versionNumber}
                            canManage={callerCapabilities.canDraftCalendar}
                          />
                          <ApproveCalendarDialog
                            calendarVersionId={version.id}
                            versionNumber={version.versionNumber}
                            draftedBy={version.draftedBy}
                            currentUserId={currentUserId}
                            isGovernance={callerCapabilities.canApproveCalendar}
                            isD03Resolved={cohort.isD03Resolved}
                            daysCount={cohort.daysCount}
                            plannedDays={cohort.plannedDays}
                          />
                        </>
                      )}
                    </div>
                  </div>

                  <div className="mt-3 rounded-lg bg-muted p-3 text-xs text-foreground">
                    <span className="font-semibold text-foreground">
                      Revision Reason:{" "}
                    </span>
                    {version.changeReason}
                  </div>

                  {/* Pauses List */}
                  {version.pauses.length > 0 && (
                    <div className="mt-4 border-t border-border pt-3">
                      <div className="text-xs font-semibold text-foreground">
                        Scheduled Pauses ({version.pauses.length}):
                      </div>
                      <div className="mt-2 space-y-1.5">
                        {version.pauses.map((pause) => (
                          <div
                            key={pause.id}
                            className="flex items-center justify-between rounded-md bg-amber-50/60 px-3 py-1.5 text-xs text-amber-900"
                          >
                            <span className="font-medium">
                              {pause.startDate} → {pause.endDate}
                            </span>
                            <span className="text-muted-foreground">
                              {pause.reason}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="mt-3 flex items-center justify-between text-[11px] text-muted-foreground">
                    <span>
                      Drafted by: {version.drafterName ?? version.draftedBy}
                    </span>
                    {version.approvedBy && (
                      <span>
                        Approved by:{" "}
                        {version.approverName ?? version.approvedBy}
                      </span>
                    )}
                  </div>
                </div>
              ))
            ) : (
              <div className="rounded-xl border border-dashed border-border p-8 text-center text-xs text-muted-foreground">
                No calendar versions drafted yet. Click &quot;Draft New Calendar
                Version&quot; above.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: TRACK CAPACITIES */}
      {activeTab === "tracks" && (
        <div className="rounded-xl border border-border bg-card p-6 shadow-xs">
          <div className="flex items-center justify-between border-b border-border pb-4">
            <div>
              <h3 className="text-sm font-bold text-foreground">
                Track Seat Allocations &amp; Offerings
              </h3>
              <p className="mt-1 text-xs text-muted-foreground">
                Manage enrollment capacities and status across all 4 tracks.
              </p>
            </div>
            <div className="text-xs font-semibold text-purple-700">
              Total Allocation: {cohort.totalCapacity} Seats
            </div>
          </div>

          {trackCapacityMessage && (
            <div
              className={`mt-4 rounded-xl border p-3 text-xs ${
                trackCapacityMessage.type === "success"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-rose-200 bg-rose-50 text-rose-800"
              }`}
            >
              {trackCapacityMessage.text}
            </div>
          )}

          <div className="mt-4 divide-y divide-gray-100">
            {cohort.tracks.map((track) => {
              const currentConfig = trackCapacities[track.id] ?? {
                capacity: track.capacity,
                status: track.status,
              };

              return (
                <div
                  key={track.id}
                  className="grid grid-cols-1 gap-4 py-4 sm:grid-cols-12 sm:items-center"
                >
                  <div className="sm:col-span-5">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-foreground">
                        {track.name}
                      </span>
                      <span className="font-mono text-xs text-muted-foreground">
                        ({track.code})
                      </span>
                    </div>
                    {track.summary && (
                      <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                        {track.summary}
                      </p>
                    )}
                  </div>

                  {/* Enrolled Count */}
                  <div className="text-xs sm:col-span-2">
                    <span className="text-muted-foreground">Placed: </span>
                    <strong className="text-foreground">
                      {track.enrolledCount} Students
                    </strong>
                  </div>

                  {/* Capacity Input */}
                  <div className="sm:col-span-2">
                    <label className="text-[11px] font-medium text-muted-foreground">
                      Capacity
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={currentConfig.capacity ?? ""}
                      disabled={!callerCapabilities.canManageTracks}
                      onChange={(e) =>
                        setTrackCapacities({
                          ...trackCapacities,
                          [track.id]: {
                            ...currentConfig,
                            capacity: e.target.value
                              ? parseInt(e.target.value, 10)
                              : null,
                          },
                        })
                      }
                      placeholder="e.g. 30"
                      className="mt-0.5 w-full rounded-md border border-border px-2.5 py-1 text-xs text-foreground focus:border-purple-600 focus:outline-hidden disabled:bg-muted"
                    />
                  </div>

                  {/* Status Dropdown */}
                  <div className="sm:col-span-2">
                    <label className="text-[11px] font-medium text-muted-foreground">
                      Status
                    </label>
                    <select
                      value={currentConfig.status}
                      disabled={!callerCapabilities.canManageTracks}
                      onChange={(e) =>
                        setTrackCapacities({
                          ...trackCapacities,
                          [track.id]: {
                            ...currentConfig,
                            status: e.target.value as CohortTrackStatus,
                          },
                        })
                      }
                      className="mt-0.5 w-full rounded-md border border-border bg-card px-2 py-1 text-xs text-foreground focus:border-purple-600 focus:outline-hidden disabled:bg-muted"
                    >
                      <option value="planned">Planned</option>
                      <option value="open">Open</option>
                      <option value="full">Full</option>
                      <option value="closed">Closed</option>
                    </select>
                  </div>

                  {/* Save Button */}
                  <div className="flex justify-end sm:col-span-1">
                    {callerCapabilities.canManageTracks && (
                      <button
                        onClick={() => handleSaveTrackCapacity(track.id)}
                        disabled={savingTrackId === track.id}
                        className="rounded-md border border-border bg-card p-1.5 text-foreground hover:bg-muted disabled:opacity-50"
                        title="Save Track Capacity"
                      >
                        {savingTrackId === track.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Save className="h-4 w-4 text-purple-700" />
                        )}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 4: PROGRAMME SCHEDULE (180 DAYS) */}
      {activeTab === "schedule" && (
        <div className="rounded-xl border border-border bg-card p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
            <div>
              <h3 className="text-sm font-bold text-foreground">
                180-Day Programme Schedule Mapping
              </h3>
              <p className="mt-1 text-xs text-muted-foreground">
                Relative programme days mapped to calendar dates, phases, and
                daily planned minutes.
              </p>
            </div>

            {/* Phase Filter */}
            <div className="flex items-center gap-2 text-xs">
              <span className="text-muted-foreground">Filter Phase:</span>
              <select
                value={selectedPhase}
                onChange={(e) => setSelectedPhase(e.target.value)}
                className="rounded-lg border border-border bg-card px-2.5 py-1 text-xs text-foreground focus:border-purple-600 focus:outline-hidden"
              >
                <option value="all">All Phases</option>
                {cohort.phases.map((p) => (
                  <option key={p.id} value={p.id}>
                    Phase {p.sequence}: {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {filteredSchedule.length > 0 ? (
            <div className="mt-4 max-h-[600px] overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-muted text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                  <tr>
                    <th className="px-3 py-2">Programme Day</th>
                    <th className="px-3 py-2">Calendar Date</th>
                    <th className="px-3 py-2">Phase</th>
                    <th className="px-3 py-2">Title / Topics</th>
                    <th className="px-3 py-2">Minutes</th>
                    <th className="px-3 py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 font-medium text-foreground">
                  {filteredSchedule.map((day) => (
                    <tr
                      key={day.id}
                      className={
                        day.isBreak ? "bg-amber-50/40" : "hover:bg-muted/80"
                      }
                    >
                      <td className="px-3 py-2 font-mono font-bold text-purple-900">
                        Day {day.dayNumber}
                      </td>
                      <td className="px-3 py-2 text-foreground">
                        {day.calendarDate ?? "—"}
                      </td>
                      <td className="px-3 py-2 text-muted-foreground">
                        {day.phaseName ?? "—"}
                      </td>
                      <td className="px-3 py-2 text-foreground">
                        {day.title ?? `Day ${day.dayNumber} Curriculum`}
                      </td>
                      <td className="px-3 py-2 text-muted-foreground">
                        {day.plannedMinutes} min
                      </td>
                      <td className="px-3 py-2">
                        {day.isBreak ? (
                          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                            Recess / Break
                          </span>
                        ) : (
                          <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                            Active Session
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="mt-4 rounded-xl border border-dashed border-border p-8 text-center text-xs text-muted-foreground">
              No programme schedule days found matching the selected filter.
            </div>
          )}
        </div>
      )}

      {/* TAB 5: MEMBERS & GRADUATION (F35) */}
      {activeTab === "members" && (
        <CohortMembersTab
          cohortId={cohort.id}
          cohortCode={cohort.code}
          members={members}
          canManageGraduation={canManageGraduation}
          isD12Resolved={isD12Resolved}
        />
      )}

      {/* TAB 6: ADMISSIONS OPERATOR DESK (F03 / A02) */}
      {activeTab === "admissions" && (
        <AdmissionsDesk
          cohortId={cohort.id}
          cohortCode={cohort.code}
          cohortName={cohort.name}
          eligibleAcademicYears={cohort.eligibleAcademicYears}
          applications={applications}
          canDecide={canManageAdmissions}
          currentUserId={currentUserId}
        />
      )}

      {/* TAB 7: ONBOARDING DIAGNOSTIC DESK (F04 / W13) */}
      {activeTab === "diagnostics" && (
        <DiagnosticAssessmentDesk
          cohortId={cohort.id}
          cohortCode={cohort.code}
          cohortName={cohort.name}
          diagnostics={diagnostics}
          summary={diagnosticsSummary}
          canAssess={canManageDiagnostics}
          currentUserId={currentUserId}
        />
      )}

      {/* TAB 7b: ONBOARDING SETUP STEPS & STUDENT PROGRESS (F04) */}
      {activeTab === "onboarding" && (
        <OnboardingSetupDesk
          cohortId={cohort.id}
          cohortCode={cohort.code}
          cohortName={cohort.name}
          steps={onboardingSetup?.steps ?? []}
          studentProgress={onboardingSetup?.studentProgress ?? []}
          canManageSteps={onboardingSetup?.canManageSteps ?? false}
          canManageGlobalSteps={onboardingSetup?.canManageGlobalSteps ?? false}
        />
      )}

      {/* TAB 8: TRACK PLACEMENT & TRANSFER DESK (F08 / W02) */}
      {activeTab === "placements" &&
        (placementsDeskData ? (
          <TrackPlacementDesk
            deskData={placementsDeskData}
            canDecide={canManagePlacements}
            currentUserId={currentUserId}
          />
        ) : (
          <div className="rounded-xl border border-border bg-card p-8 text-center shadow-xs">
            <h3 className="text-sm font-bold text-foreground">
              Track Placement Desk Unavailable
            </h3>
            <p className="mt-1 text-xs text-muted-foreground">
              Placement records could not be loaded for this cohort. Please
              ensure you have appropriate track or cohort lead authorization.
            </p>
          </div>
        ))}
    </div>
  );
}
