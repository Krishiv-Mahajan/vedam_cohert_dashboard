"use client";

import * as React from "react";

import {
  Clock,
  AlertCircle,
  CheckCircle2,
  AlertTriangle,
  Plus,
  Send,
  Eye,
  FileEdit,
  History,
  Target,
  FileCode,
  Layers,
  ShieldCheck,
  Search,
  ExternalLink,
  X,
  Link2,
  Upload,
} from "lucide-react";
import { useRouter } from "next/navigation";
import type {
  CurriculumEditorData,
  CurriculumMissionItem,
  SaveCurriculumMissionInput,
} from "../types/curriculum-editor";
import {
  calculateWeekWorkloadBudget,
  getWeekNumberFromDay,
  validateMissionPublication,
} from "../utils/curriculum-budget";
import {
  saveMissionDraftAction,
  publishMissionVersionAction,
} from "../actions/curriculum-actions";

interface CurriculumEditorWorkspaceProps {
  initialData: CurriculumEditorData;
}

export function CurriculumEditorWorkspace({
  initialData,
}: CurriculumEditorWorkspaceProps) {
  const { cohort, tracks, sessions, isGlobalOrCohortLead, userTracks } =
    initialData;

  const missions = initialData.missions;

  const [selectedTrackFilter, setSelectedTrackFilter] = React.useState<
    string | null
  >(null);
  const [phaseFilter, setPhaseFilter] = React.useState<
    "all" | "foundation" | "specialization" | "capstone"
  >("all");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [selectedMissionId, setSelectedMissionId] = React.useState<
    string | null
  >(null);

  // Editor mode: editing existing vs creating new
  const [isEditing, setIsEditing] = React.useState(false);
  const [isCreatingNew, setIsCreatingNew] = React.useState(false);
  const [activeTab, setActiveTab] = React.useState<"editor" | "history">(
    "editor",
  );

  // Student View Preview modal state for Explorer section
  const [previewModalMission, setPreviewModalMission] =
    React.useState<CurriculumMissionItem | null>(null);

  // Feedback states
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = React.useState<string | null>(null);
  const [formFieldErrors, setFormFieldErrors] = React.useState<
    Record<string, string>
  >({});
  const [isPending, startTransition] = React.useTransition();

  // Form input state
  const [formCohortDay, setFormCohortDay] = React.useState<number>(1);
  const [formCode, setFormCode] = React.useState<string>("");
  const [formTrackId, setFormTrackId] = React.useState<string>(""); // "" = Common Readiness
  const [formKind, setFormKind] = React.useState<
    "required" | "elective" | "catch_up"
  >("required");
  const [formSessionId, setFormSessionId] = React.useState<string>("");

  const [formTitle, setFormTitle] = React.useState<string>("");
  const [formObjective, setFormObjective] = React.useState<string>("");
  const [formBuildTarget, setFormBuildTarget] = React.useState<string>("");
  const [formFailureCase, setFormFailureCase] = React.useState<string>("");
  const [formEvidenceRequirements, setFormEvidenceRequirements] =
    React.useState<string>("");
  const [formStarterUrl, setFormStarterUrl] = React.useState<string>("");
  const [formDifficulty, setFormDifficulty] = React.useState<
    "foundation" | "standard" | "stretch"
  >("standard");
  const [formEstimatedMinutes, setFormEstimatedMinutes] =
    React.useState<number>(90);
  const [formChangeReason, setFormChangeReason] = React.useState<string>("");
  const [formPrereqs, setFormPrereqs] = React.useState<string[]>([]);

  // Selected mission object
  const currentMission = React.useMemo(() => {
    if (isCreatingNew || !selectedMissionId) return null;
    return missions.find((m) => m.id === selectedMissionId) || null;
  }, [missions, selectedMissionId, isCreatingNew]);

  // Active or draft version for current mission
  const currentVersion = React.useMemo(() => {
    if (!currentMission) return null;
    const draft = currentMission.versions.find((v) => v.status === "draft");
    return (
      draft ||
      currentMission.publishedVersion ||
      currentMission.versions[0] ||
      null
    );
  }, [currentMission]);

  const loadMissionIntoForm = React.useCallback((m: CurriculumMissionItem) => {
    const v =
      m.versions.find((ver) => ver.status === "draft") ||
      m.publishedVersion ||
      m.versions[0] ||
      null;

    setFormCohortDay(m.day_number);
    setFormCode(m.code);
    setFormTrackId(m.track_id || "");
    setFormKind(m.kind);
    setFormSessionId(m.session_id || "");
    setFormTitle(v?.title || "");
    setFormObjective(v?.objective || "");
    setFormBuildTarget(v?.build_target || "");
    setFormFailureCase(v?.failure_case || "");
    setFormEvidenceRequirements(v?.evidence_requirements || "");
    setFormStarterUrl(v?.starter_url || "");
    setFormDifficulty(v?.difficulty || "standard");
    setFormEstimatedMinutes(v?.estimated_minutes ?? 90);
    setFormChangeReason(v?.change_reason || "");
    setFormPrereqs(m.prerequisiteIds || []);
    setFormFieldErrors({});
    setActionError(null);
    setActionSuccess(null);
  }, []);

  const resetFormForNew = React.useCallback(() => {
    setFormCohortDay(1);
    setFormCode("");
    setFormTrackId("");
    setFormKind("required");
    setFormSessionId("");
    setFormTitle("");
    setFormObjective("");
    setFormBuildTarget("");
    setFormFailureCase("");
    setFormEvidenceRequirements("");
    setFormStarterUrl("");
    setFormDifficulty("standard");
    setFormEstimatedMinutes(90);
    setFormChangeReason("");
    setFormPrereqs([]);
    setActionError(null);
    setActionSuccess(null);
  }, []);

  // Compute selected week and workload budget
  const targetCohortDay = formCohortDay || 1;
  const currentWeekNumber = getWeekNumberFromDay(targetCohortDay);
  const weekBudget = React.useMemo(() => {
    return calculateWeekWorkloadBudget(
      currentWeekNumber,
      missions,
      sessions,
      formTrackId || null,
    );
  }, [currentWeekNumber, missions, sessions, formTrackId]);

  // Filtered mission list for explorer rail
  const filteredMissions = React.useMemo(() => {
    return missions.filter((m) => {
      // Track filter
      if (selectedTrackFilter !== null) {
        if (selectedTrackFilter === "common" && m.track_id !== null)
          return false;
        if (
          selectedTrackFilter !== "common" &&
          m.track_id !== selectedTrackFilter
        )
          return false;
      }
      // Phase filter
      if (phaseFilter === "foundation" && m.day_number > 28) return false;
      if (
        phaseFilter === "specialization" &&
        (m.day_number <= 28 || m.day_number > 150)
      ) {
        return false;
      }
      if (phaseFilter === "capstone" && m.day_number <= 150) return false;

      // Search query
      if (searchQuery.trim().length > 0) {
        const q = searchQuery.toLowerCase();
        const activeV = m.publishedVersion || m.activeVersion;
        const matchesCode = m.code.toLowerCase().includes(q);
        const matchesTitle = activeV?.title.toLowerCase().includes(q);
        const matchesDay = `day ${m.day_number}`.includes(q);
        if (!matchesCode && !matchesTitle && !matchesDay) return false;
      }

      return true;
    });
  }, [missions, selectedTrackFilter, phaseFilter, searchQuery]);

  // Track Lead authorization check for currently selected/editing track
  const canEditSelectedTrack = React.useMemo(() => {
    if (isGlobalOrCohortLead) return true;
    if (!formTrackId) return false; // Track leads cannot edit common readiness
    return userTracks.includes(formTrackId);
  }, [isGlobalOrCohortLead, formTrackId, userTracks]);

  const router = useRouter();

  // Handlers
  const handleSaveDraft = () => {
    setActionError(null);
    setActionSuccess(null);

    const errors: Record<string, string> = {};
    if (!formCode.trim()) {
      errors.code = "Mission code is required (e.g. DAY-04-GIT).";
    }
    if (!formTitle.trim()) {
      errors.title = "Mission title is required.";
    }
    if (!formObjective.trim()) {
      errors.objective = "Pedagogical objective is required.";
    }
    if (!formEvidenceRequirements.trim()) {
      errors.evidenceRequirements = "Evidence requirements are required.";
    }
    if (
      !Number.isFinite(formEstimatedMinutes) ||
      formEstimatedMinutes < 10 ||
      formEstimatedMinutes > 720
    ) {
      errors.estimatedMinutes =
        "Estimated workload must be between 10 and 720 minutes.";
    }
    if (formStarterUrl.trim()) {
      try {
        const parsed = new URL(formStarterUrl.trim());
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
          errors.starterUrl = "Starter URL must use http or https.";
        }
      } catch {
        errors.starterUrl = "Starter URL must be a valid URL.";
      }
    }

    if (Object.keys(errors).length > 0) {
      setFormFieldErrors(errors);
      setActionError(
        "Please fill in all required mission fields before saving.",
      );
      return;
    }

    setFormFieldErrors({});

    const payload: SaveCurriculumMissionInput = {
      missionId: isCreatingNew ? undefined : currentMission?.id,
      cohortId: cohort.id,
      code: formCode,
      dayNumber: formCohortDay,
      trackId: formTrackId || null,
      kind: formKind,
      sessionId: formSessionId || null,
      title: formTitle,
      objective: formObjective,
      buildTarget: formBuildTarget,
      deliberateFailureCase: formFailureCase,
      evidenceRequirements: formEvidenceRequirements,
      starterUrl: formStarterUrl,
      difficulty: formDifficulty,
      estimatedMinutes: formEstimatedMinutes,
      changeReason: formChangeReason,
      prerequisiteMissionIds: formPrereqs,
    };

    startTransition(async () => {
      const res = await saveMissionDraftAction(payload);
      if (!res.success) {
        setActionError(res.error || "Failed to save draft.");
      } else {
        setActionSuccess(
          "Mission draft saved successfully! The mission has been updated in the explorer.",
        );
        setIsEditing(false);
        setIsCreatingNew(false);
        router.refresh();
      }
    });
  };

  const handlePublishVersion = (versionId: string) => {
    setActionError(null);
    setActionSuccess(null);

    const validation = validateMissionPublication({
      title: formTitle,
      objective: formObjective,
      evidenceRequirements: formEvidenceRequirements,
      estimatedMinutes: formEstimatedMinutes,
    });

    if (!validation.valid) {
      setActionError(validation.errors.join(" "));
      return;
    }

    startTransition(async () => {
      const res = await publishMissionVersionAction(versionId);
      if (!res.success) {
        setActionError(res.error || "Failed to publish version.");
      } else {
        setActionSuccess(
          "Mission version published successfully! Students can now see this mission on /app/missions.",
        );
        router.refresh();
      }
    });
  };

  const handleDirectPublishVersion = (version: {
    id: string;
    version_number: number;
    title: string;
    objective: string | null;
    evidence_requirements: string | null;
    estimated_minutes: number | null;
  }) => {
    setActionError(null);
    setActionSuccess(null);

    const validation = validateMissionPublication({
      title: version.title,
      objective: version.objective,
      evidenceRequirements: version.evidence_requirements,
      estimatedMinutes: version.estimated_minutes,
    });

    if (!validation.valid) {
      setActionError(
        `Cannot publish v${version.version_number}: ${validation.errors.join(" ")}`,
      );
      return;
    }

    startTransition(async () => {
      const res = await publishMissionVersionAction(version.id);
      if (!res.success) {
        setActionError(res.error || "Failed to publish version.");
      } else {
        setActionSuccess(
          `Version v${version.version_number} published successfully and is now Live for students!`,
        );
        router.refresh();
      }
    });
  };

  return (
    <div className="space-y-6">
      {/* 1. Header Bar with Cohort Context & New Mission CTA */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs md:flex-row md:items-center">
        <div>
          <div className="mb-1 flex items-center gap-2">
            <span className="inline-flex items-center rounded-full border border-indigo-200/60 bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
              Curriculum Desk
            </span>
            <span className="text-xs font-medium text-slate-500">
              Cohort: {cohort.name} ({cohort.code})
            </span>
          </div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            180-Day Curriculum & Workload Editor
          </h1>
          <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
            Design daily missions, calibrate weekly workload caps, and publish
            non-destructive version releases.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              setIsCreatingNew(true);
              setSelectedMissionId(null);
              resetFormForNew();
            }}
            disabled={!isGlobalOrCohortLead && userTracks.length === 0}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700 active:bg-indigo-800 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            <span>Create New Mission</span>
          </button>
        </div>
      </div>

      {/* 2. Top-Level Workload Budget Warning/Notification Bar */}
      <div
        className={`rounded-xl border p-4 transition-all ${
          weekBudget.isOverBudget
            ? "border-amber-300 bg-amber-50/70 text-amber-950"
            : weekBudget.budgetStatus === "at_capacity"
              ? "border-blue-200 bg-blue-50/70 text-blue-950"
              : "border-emerald-200 bg-emerald-50/70 text-emerald-950"
        }`}
      >
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="flex items-start gap-3">
            {weekBudget.isOverBudget ? (
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            ) : weekBudget.budgetStatus === "at_capacity" ? (
              <Clock className="mt-0.5 h-5 w-5 shrink-0 text-blue-600" />
            ) : (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
            )}
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold">
                  Week {weekBudget.weekNumber} Planning Budget (Days{" "}
                  {weekBudget.startDay}–{weekBudget.endDay})
                </span>
                <span className="rounded-md border border-current bg-white/80 px-2 py-0.5 font-mono text-xs font-medium">
                  {weekBudget.totalPlannedMinutes} /{" "}
                  {weekBudget.maxBudgetMinutes} mins planned
                </span>
              </div>
              <p className="mt-0.5 text-xs opacity-90">
                {weekBudget.isOverBudget ? (
                  <span>
                    <strong>Workload Cap Exceeded:</strong> Total planned
                    duration exceeds the {weekBudget.maxBudgetMinutes}-minute
                    limit by{" "}
                    <strong>
                      {Math.abs(weekBudget.remainingMinutes)} minutes
                    </strong>
                    . Reduce estimated minutes or reschedule sessions.
                  </span>
                ) : (
                  <span>
                    Standard budget balance:{" "}
                    <strong>{weekBudget.remainingMinutes} minutes</strong>{" "}
                    remaining in Week {weekBudget.weekNumber}. (Missions:{" "}
                    {weekBudget.missionMinutes}m | Workshops:{" "}
                    {weekBudget.sessionMinutes}m)
                  </span>
                )}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2 font-mono text-xs">
            <span className="text-slate-500">Weekly Cap:</span>
            <span className="rounded-md border border-slate-200 bg-white px-2 py-1 font-semibold text-slate-800">
              {weekBudget.weekNumber === 26
                ? "360 min (Final Cap)"
                : "390 min (Full Week)"}
            </span>
          </div>
        </div>
      </div>

      {/* 3. Action Feedback Alerts */}
      {actionError && (
        <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
          <span>{actionError}</span>
        </div>
      )}
      {actionSuccess && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{actionSuccess}</span>
        </div>
      )}

      {/* 4. Main Layout (Mission Explorer & Conditional Editor Box) */}
      <div className="flex flex-col space-y-6">
        {/* Mission Explorer Section */}
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold tracking-wider text-slate-700 uppercase">
                    Mission Explorer
                  </span>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">
                    {filteredMissions.length} of {missions.length}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  Select any mission to edit its content, preview student view,
                  or publish draft revisions.
                </p>
              </div>
            </div>

            {/* Filter Controls */}
            <div className="mb-4 space-y-2">
              <div className="relative">
                <Search className="absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search code, title, or day..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-9 text-xs focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-hidden"
                />
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <select
                  value={selectedTrackFilter ?? "all"}
                  onChange={(e) =>
                    setSelectedTrackFilter(
                      e.target.value === "all" ? null : e.target.value,
                    )
                  }
                  className="w-full rounded-md border border-slate-200 bg-slate-50 px-2 py-1.5 font-medium text-slate-700 focus:ring-1 focus:ring-indigo-500 focus:outline-hidden"
                >
                  <option value="all">All Tracks</option>
                  <option value="common">Common Readiness (Days 1–28)</option>
                  {tracks.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>

                <select
                  value={phaseFilter}
                  onChange={(e) =>
                    setPhaseFilter(
                      e.target.value as
                        "all" | "foundation" | "specialization" | "capstone",
                    )
                  }
                  className="w-full rounded-md border border-slate-200 bg-slate-50 px-2 py-1.5 font-medium text-slate-700 focus:ring-1 focus:ring-indigo-500 focus:outline-hidden"
                >
                  <option value="all">All 180 Days</option>
                  <option value="foundation">Days 1–28 (Foundation)</option>
                  <option value="specialization">
                    Days 29–150 (Specialization)
                  </option>
                  <option value="capstone">Days 151–180 (Capstone)</option>
                </select>
              </div>
            </div>

            {/* Missions Grid/List */}
            <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200">
              {filteredMissions.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-500">
                  No missions match the selected criteria.
                </div>
              ) : (
                filteredMissions.map((m) => {
                  const isBeingEdited = isEditing && m.id === selectedMissionId;
                  const activeV = m.publishedVersion || m.activeVersion;
                  const hasDraft = m.versions.some((v) => v.status === "draft");

                  return (
                    <div
                      key={m.id}
                      className={`flex flex-col justify-between gap-3 p-4 transition-colors sm:flex-row sm:items-center ${
                        isBeingEdited
                          ? "bg-indigo-50/70"
                          : "bg-white hover:bg-slate-50/80"
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="mb-1 flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-slate-800">
                            Day {m.day_number}
                          </span>
                          <span className="text-slate-300">·</span>
                          <span className="font-mono text-[11px] font-semibold text-slate-500">
                            {m.code}
                          </span>

                          {hasDraft && (
                            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                              Draft v
                              {m.versions.find((v) => v.status === "draft")
                                ?.version_number ??
                                m.versions[0]?.version_number}
                            </span>
                          )}

                          {m.publishedVersion ? (
                            <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                              v{m.publishedVersion.version_number} Live
                            </span>
                          ) : (
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                              Unpublished
                            </span>
                          )}
                        </div>

                        <div className="text-sm font-semibold text-slate-900">
                          {activeV?.title || "Untitled Mission"}
                        </div>

                        <div className="mt-1 flex flex-wrap items-center gap-4 text-xs text-slate-500">
                          <span className="flex items-center gap-1">
                            <Layers className="h-3.5 w-3.5 text-slate-400" />
                            {m.track?.name || "Common Readiness"}
                          </span>
                          <span className="flex items-center gap-1 font-mono">
                            <Clock className="h-3.5 w-3.5 text-slate-400" />
                            {activeV?.estimated_minutes ?? 0}m
                          </span>
                          <span className="text-slate-400 capitalize">
                            {m.kind}
                          </span>
                        </div>
                      </div>

                      {/* Action buttons & Publish Draft Toggle for mission row */}
                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        {hasDraft && (
                          <div className="relative inline-block">
                            <button
                              type="button"
                              onClick={() => {
                                const draftVer = m.versions.find(
                                  (v) => v.status === "draft",
                                );
                                if (draftVer) {
                                  handleDirectPublishVersion(draftVer);
                                }
                              }}
                              disabled={isPending}
                              title="Publish this draft version as Live for students"
                              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 shadow-2xs transition-colors hover:bg-emerald-100 hover:text-emerald-800 disabled:opacity-50"
                            >
                              <Upload className="h-3.5 w-3.5" />
                              <span>Publish Draft</span>
                            </button>
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() => setPreviewModalMission(m)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:bg-slate-50"
                        >
                          <Eye className="h-3.5 w-3.5 text-indigo-600" />
                          <span>Student Preview</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setIsCreatingNew(false);
                            setSelectedMissionId(m.id);
                            loadMissionIntoForm(m);
                            setIsEditing(true);
                            setActiveTab("editor");
                          }}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold shadow-2xs transition-colors ${
                            isBeingEdited
                              ? "bg-indigo-600 text-white"
                              : "border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
                          }`}
                        >
                          <FileEdit className="h-3.5 w-3.5" />
                          <span>
                            {isBeingEdited ? "Editing..." : "Edit Mission"}
                          </span>
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Modal: Student View Preview (S03) - Positioned with Explorer, not inside Edit Box */}
        {previewModalMission && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
            <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-xl">
              <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/80 px-6 py-4">
                <div className="flex items-center gap-2">
                  <span className="rounded border border-indigo-200 bg-indigo-50 px-2 py-0.5 font-mono text-xs font-bold text-indigo-700">
                    Day {previewModalMission.day_number} ·{" "}
                    {previewModalMission.code}
                  </span>
                  <span className="text-xs font-semibold text-slate-500">
                    Student View Preview
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewModalMission(null)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {(() => {
                const pv =
                  previewModalMission.publishedVersion ||
                  previewModalMission.activeVersion ||
                  previewModalMission.versions[0];
                return (
                  <div className="space-y-5 p-6">
                    <div>
                      <h2 className="text-lg font-bold text-slate-900">
                        {pv?.title || "Untitled Mission"}
                      </h2>
                      <div className="mt-1 flex items-center gap-3 text-xs text-slate-500">
                        <span>
                          Track:{" "}
                          {previewModalMission.track?.name ||
                            "Common Readiness"}
                        </span>
                        <span>·</span>
                        <span>Est: {pv?.estimated_minutes ?? 0} mins</span>
                        <span>·</span>
                        <span className="capitalize">
                          {pv?.difficulty || "standard"}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-4">
                      <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4">
                        <h3 className="mb-1 flex items-center gap-1.5 text-xs font-bold tracking-wider text-slate-500 uppercase">
                          <Target className="h-3.5 w-3.5 text-indigo-600" />
                          Learning Objective
                        </h3>
                        <p className="text-xs text-slate-700 sm:text-sm">
                          {pv?.objective || "No learning objective specified."}
                        </p>
                      </div>

                      <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4">
                        <h3 className="mb-1 flex items-center gap-1.5 text-xs font-bold tracking-wider text-slate-500 uppercase">
                          <FileCode className="h-3.5 w-3.5 text-amber-600" />
                          Completion Evidence Requirements
                        </h3>
                        <p className="font-mono text-xs whitespace-pre-line text-slate-700">
                          {pv?.evidence_requirements ||
                            "No completion evidence requirements specified."}
                        </p>
                      </div>

                      {pv?.failure_case && (
                        <div className="rounded-xl border border-amber-200/70 bg-amber-50/70 p-4 text-xs text-amber-950">
                          <span className="mb-0.5 block font-semibold">
                            Deliberate Failure Case:
                          </span>
                          {pv.failure_case}
                        </div>
                      )}

                      {pv?.starter_url && (
                        <div className="flex items-center gap-2 rounded-xl border border-indigo-100 bg-indigo-50/50 p-4 text-xs font-medium text-indigo-700">
                          <ExternalLink className="h-4 w-4 shrink-0 text-indigo-600" />
                          <div>
                            <span className="block font-semibold text-slate-800">
                              Starter / Template Repository:
                            </span>
                            <a
                              href={pv.starter_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-mono text-[11px] break-all text-indigo-600 underline hover:text-indigo-800"
                            >
                              {pv.starter_url}
                            </a>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="flex justify-end border-t border-slate-200 pt-4">
                      <button
                        type="button"
                        onClick={() => setPreviewModalMission(null)}
                        className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                      >
                        Close Preview
                      </button>
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        )}

        {/* Conditional Editor Box - Vanishes when not editing or creating */}
        {(isEditing || isCreatingNew) && (
          <div className="space-y-4">
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-md ring-1 ring-slate-900/5">
              {/* Tab & Header */}
              <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/80 px-6 py-4">
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => setActiveTab("editor")}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                        activeTab === "editor"
                          ? "border border-slate-200 bg-white text-indigo-700 shadow-2xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      <span className="flex items-center gap-1.5">
                        <FileEdit className="h-3.5 w-3.5" />
                        {isCreatingNew
                          ? "New Mission Editor"
                          : `Editing: ${formCode || "Mission"}`}
                      </span>
                    </button>
                    {!isCreatingNew && currentMission && (
                      <button
                        onClick={() => setActiveTab("history")}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                          activeTab === "history"
                            ? "border border-slate-200 bg-white text-indigo-700 shadow-2xs"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        <span className="flex items-center gap-1.5">
                          <History className="h-3.5 w-3.5" />
                          Version History ({currentMission.versions.length})
                        </span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  {!isCreatingNew && currentMission?.submissionCount ? (
                    <div className="rounded-md border border-amber-200/60 bg-amber-50 px-2 py-1 text-[11px] font-medium text-amber-700">
                      {currentMission.submissionCount} student submissions
                      recorded
                    </div>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => {
                      setIsEditing(false);
                      setIsCreatingNew(false);
                      setSelectedMissionId(null);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>Close</span>
                  </button>
                </div>
              </div>

              {/* TAB 1: MISSION EDITOR */}
              {activeTab === "editor" && (
                <div className="space-y-5 p-6">
                  {!canEditSelectedTrack && (
                    <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                      <ShieldCheck className="h-4 w-4 shrink-0 text-rose-600" />
                      <span>
                        Track Lead Access Restriction: You are not authorized to
                        edit this track or Common Readiness missions. Contact
                        Curriculum Lead for cohort-wide updates.
                      </span>
                    </div>
                  )}

                  {/* Form Metadata Section */}
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Cohort Day (1–180) *
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={180}
                        value={formCohortDay}
                        disabled={!canEditSelectedTrack}
                        onChange={(e) =>
                          setFormCohortDay(parseInt(e.target.value) || 1)
                        }
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-hidden disabled:opacity-50"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Mission Code *
                      </label>
                      <input
                        type="text"
                        required
                        aria-invalid={Boolean(formFieldErrors.code)}
                        placeholder="e.g. DAY-04-GIT"
                        value={formCode}
                        disabled={!canEditSelectedTrack}
                        onChange={(e) => {
                          setFormCode(e.target.value.toUpperCase());
                          if (formFieldErrors.code) {
                            setFormFieldErrors((prev) => ({
                              ...prev,
                              code: "",
                            }));
                          }
                        }}
                        className={`w-full rounded-lg border bg-white px-3 py-2 font-mono text-xs focus:ring-2 focus:outline-hidden disabled:opacity-50 ${
                          formFieldErrors.code
                            ? "border-rose-400 focus:border-rose-500 focus:ring-rose-500/20"
                            : "border-slate-200 focus:border-indigo-500 focus:ring-indigo-500/20"
                        }`}
                      />
                      {formFieldErrors.code && (
                        <p className="mt-1 text-[11px] font-medium text-rose-600">
                          {formFieldErrors.code}
                        </p>
                      )}
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Track Assignment
                      </label>
                      <select
                        value={formTrackId}
                        disabled={!canEditSelectedTrack}
                        onChange={(e) => setFormTrackId(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-hidden disabled:opacity-50"
                      >
                        <option value="">
                          Common Readiness (All Students)
                        </option>
                        {tracks.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Mission Kind
                      </label>
                      <select
                        value={formKind}
                        disabled={!canEditSelectedTrack}
                        onChange={(e) =>
                          setFormKind(
                            e.target.value as
                              "required" | "elective" | "catch_up",
                          )
                        }
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-hidden disabled:opacity-50"
                      >
                        <option value="required">
                          Required (Core Syllabus)
                        </option>
                        <option value="elective">
                          Elective (Replaces standard)
                        </option>
                        <option value="catch_up">Catch-Up (Remediation)</option>
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Difficulty Level
                      </label>
                      <select
                        value={formDifficulty}
                        disabled={!canEditSelectedTrack}
                        onChange={(e) =>
                          setFormDifficulty(
                            e.target.value as
                              "foundation" | "standard" | "stretch",
                          )
                        }
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-hidden disabled:opacity-50"
                      >
                        <option value="foundation">Foundation</option>
                        <option value="standard">Standard</option>
                        <option value="stretch">Stretch Challenge</option>
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Estimated Workload (Mins) *
                      </label>
                      <input
                        type="number"
                        required
                        aria-invalid={Boolean(formFieldErrors.estimatedMinutes)}
                        min={10}
                        max={720}
                        value={formEstimatedMinutes}
                        disabled={!canEditSelectedTrack}
                        onChange={(e) => {
                          setFormEstimatedMinutes(
                            parseInt(e.target.value) || 0,
                          );
                          if (formFieldErrors.estimatedMinutes) {
                            setFormFieldErrors((prev) => ({
                              ...prev,
                              estimatedMinutes: "",
                            }));
                          }
                        }}
                        className={`w-full rounded-lg border bg-white px-3 py-2 text-xs focus:ring-2 focus:outline-hidden disabled:opacity-50 ${
                          formFieldErrors.estimatedMinutes
                            ? "border-rose-400 focus:border-rose-500 focus:ring-rose-500/20"
                            : "border-slate-200 focus:border-indigo-500 focus:ring-indigo-500/20"
                        }`}
                      />
                      {formFieldErrors.estimatedMinutes && (
                        <p className="mt-1 text-[11px] font-medium text-rose-600">
                          {formFieldErrors.estimatedMinutes}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Title & Objective */}
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Mission Title *
                    </label>
                    <input
                      type="text"
                      required
                      aria-invalid={Boolean(formFieldErrors.title)}
                      placeholder="Clear, student-facing action title"
                      value={formTitle}
                      disabled={!canEditSelectedTrack}
                      onChange={(e) => {
                        setFormTitle(e.target.value);
                        if (formFieldErrors.title) {
                          setFormFieldErrors((prev) => ({
                            ...prev,
                            title: "",
                          }));
                        }
                      }}
                      className={`w-full rounded-lg border bg-white px-3 py-2 text-xs focus:ring-2 focus:outline-hidden disabled:opacity-50 ${
                        formFieldErrors.title
                          ? "border-rose-400 focus:border-rose-500 focus:ring-rose-500/20"
                          : "border-slate-200 focus:border-indigo-500 focus:ring-indigo-500/20"
                      }`}
                    />
                    {formFieldErrors.title && (
                      <p className="mt-1 text-[11px] font-medium text-rose-600">
                        {formFieldErrors.title}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Pedagogical Objective * (What will student demonstrate?)
                    </label>
                    <textarea
                      rows={2}
                      required
                      aria-invalid={Boolean(formFieldErrors.objective)}
                      placeholder="Clear statement of core skill mastery or conceptual deliverable..."
                      value={formObjective}
                      disabled={!canEditSelectedTrack}
                      onChange={(e) => {
                        setFormObjective(e.target.value);
                        if (formFieldErrors.objective) {
                          setFormFieldErrors((prev) => ({
                            ...prev,
                            objective: "",
                          }));
                        }
                      }}
                      className={`w-full rounded-lg border bg-white px-3 py-2 text-xs focus:ring-2 focus:outline-hidden disabled:opacity-50 ${
                        formFieldErrors.objective
                          ? "border-rose-400 focus:border-rose-500 focus:ring-rose-500/20"
                          : "border-slate-200 focus:border-indigo-500 focus:ring-indigo-500/20"
                      }`}
                    />
                    {formFieldErrors.objective && (
                      <p className="mt-1 text-[11px] font-medium text-rose-600">
                        {formFieldErrors.objective}
                      </p>
                    )}
                  </div>

                  {/* Evidence Requirements */}
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Evidence Requirements * (Evaluation criteria for mentor
                      approval)
                    </label>
                    <textarea
                      rows={3}
                      required
                      aria-invalid={Boolean(
                        formFieldErrors.evidenceRequirements,
                      )}
                      placeholder="Specify repo link, commit hash, screen recording, or diagnostic checks required..."
                      value={formEvidenceRequirements}
                      disabled={!canEditSelectedTrack}
                      onChange={(e) => {
                        setFormEvidenceRequirements(e.target.value);
                        if (formFieldErrors.evidenceRequirements) {
                          setFormFieldErrors((prev) => ({
                            ...prev,
                            evidenceRequirements: "",
                          }));
                        }
                      }}
                      className={`w-full rounded-lg border bg-white px-3 py-2 text-xs focus:ring-2 focus:outline-hidden disabled:opacity-50 ${
                        formFieldErrors.evidenceRequirements
                          ? "border-rose-400 focus:border-rose-500 focus:ring-rose-500/20"
                          : "border-slate-200 focus:border-indigo-500 focus:ring-indigo-500/20"
                      }`}
                    />
                    {formFieldErrors.evidenceRequirements && (
                      <p className="mt-1 text-[11px] font-medium text-rose-600">
                        {formFieldErrors.evidenceRequirements}
                      </p>
                    )}
                  </div>

                  {/* Deliberate Failure Case & Build Target */}
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Deliberate Failure Case (Learning edge)
                      </label>
                      <textarea
                        rows={2}
                        placeholder="Common debugging trap or subtle error students must solve..."
                        value={formFailureCase}
                        disabled={!canEditSelectedTrack}
                        onChange={(e) => setFormFailureCase(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-hidden disabled:opacity-50"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Build Target (Deliverable Description)
                      </label>
                      <textarea
                        rows={2}
                        placeholder="Target deliverable description (e.g. CLI binary, API endpoint, Dockerized service)..."
                        value={formBuildTarget}
                        disabled={!canEditSelectedTrack}
                        onChange={(e) => setFormBuildTarget(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-hidden disabled:opacity-50"
                      />
                    </div>
                  </div>

                  {/* Dedicated Separate Section: Starter or Template Repository Link */}
                  <div className="rounded-xl border border-indigo-100 bg-indigo-50/40 p-4">
                    <div className="mb-2 flex items-center gap-2">
                      <Link2 className="h-4 w-4 text-indigo-600" />
                      <label className="text-xs font-bold text-slate-800">
                        Starter or Template Link (Optional)
                      </label>
                    </div>
                    <p className="mb-2 text-[11px] text-slate-500">
                      Provide a URL to the starter code, boilerplate repository,
                      or project template only. This will be provided directly
                      to students to bootstrap their work.
                    </p>
                    <div className="relative">
                      <input
                        type="url"
                        placeholder="https://github.com/org/starter-repo or template URL"
                        value={formStarterUrl}
                        disabled={!canEditSelectedTrack}
                        onChange={(e) => setFormStarterUrl(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-800 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-hidden disabled:opacity-50"
                      />
                    </div>
                  </div>

                  {/* Version Change Reason */}
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Audit Change Reason
                    </label>
                    <input
                      type="text"
                      placeholder="Reason for this revision (recorded in immutable audit trail)..."
                      value={formChangeReason}
                      disabled={!canEditSelectedTrack}
                      onChange={(e) => setFormChangeReason(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-hidden disabled:opacity-50"
                    />
                  </div>

                  {/* Action Buttons */}
                  {Object.values(formFieldErrors).some(Boolean) && (
                    <div
                      role="alert"
                      className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
                    >
                      Please complete all required fields highlighted above.
                    </div>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
                    <div className="flex items-center gap-2">
                      <button
                        onClick={handleSaveDraft}
                        disabled={isPending || !canEditSelectedTrack}
                        className="rounded-lg bg-slate-800 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-slate-900 disabled:opacity-50"
                      >
                        {isPending
                          ? "Saving..."
                          : isCreatingNew
                            ? "Create Draft Mission"
                            : "Save Draft Revision"}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setIsEditing(false);
                          setIsCreatingNew(false);
                          setSelectedMissionId(null);
                        }}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
                      >
                        Cancel
                      </button>
                    </div>

                    {!isCreatingNew && currentVersion && (
                      <div className="flex items-center gap-2">
                        {currentVersion.status === "draft" ? (
                          <button
                            onClick={() =>
                              handlePublishVersion(currentVersion.id)
                            }
                            disabled={isPending || !canEditSelectedTrack}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-emerald-700 disabled:opacity-50"
                          >
                            <Send className="h-3.5 w-3.5" />
                            <span>
                              Publish Version {currentVersion.version_number}
                            </span>
                          </button>
                        ) : (
                          <span className="rounded-lg border border-emerald-200/60 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-700">
                            v{currentVersion.version_number} is Currently
                            Published & Live
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 2: VERSION HISTORY */}
              {activeTab === "history" && currentMission && (
                <div className="space-y-4 p-6">
                  <div className="mb-2 text-xs text-slate-500">
                    Non-destructive version history for mission{" "}
                    <strong>{currentMission.code}</strong>. Historical student
                    submissions submitted against older versions remain
                    permanently bound to that version.
                  </div>

                  <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200">
                    {currentMission.versions.map((ver) => (
                      <div
                        key={ver.id}
                        className="flex items-center justify-between gap-4 bg-white p-4 hover:bg-slate-50/50"
                      >
                        <div>
                          <div className="mb-1 flex items-center gap-2">
                            <span className="font-mono text-xs font-bold text-slate-800">
                              v{ver.version_number}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                ver.status === "published"
                                  ? "bg-emerald-100 text-emerald-800"
                                  : ver.status === "draft"
                                    ? "bg-amber-100 text-amber-800"
                                    : "bg-slate-100 text-slate-600"
                              }`}
                            >
                              {ver.status}
                            </span>
                          </div>
                          <div className="text-xs font-medium text-slate-900">
                            {ver.title}
                          </div>
                          {ver.change_reason && (
                            <div className="mt-0.5 text-[11px] text-slate-500 italic">
                              Reason: {ver.change_reason}
                            </div>
                          )}
                        </div>

                        <div className="shrink-0 text-right font-mono text-xs text-slate-500">
                          {ver.published_at ? (
                            <div>
                              Pub:{" "}
                              {new Date(ver.published_at).toLocaleDateString()}
                            </div>
                          ) : (
                            <div>
                              Created:{" "}
                              {new Date(ver.created_at).toLocaleDateString()}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
