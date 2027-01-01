"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Circle,
  Edit3,
  ListChecks,
  Plus,
  RotateCcw,
  Search,
  Archive,
  Users,
} from "lucide-react";
import type {
  OnboardingStepCategory,
  OnboardingStepRecord,
  StudentSetupProgressSummary,
} from "../types/onboarding";
import { saveOnboardingStep } from "../actions/manage-onboarding-steps";

interface OnboardingSetupDeskProps {
  cohortId: string;
  cohortCode: string;
  cohortName: string;
  steps: OnboardingStepRecord[];
  studentProgress: StudentSetupProgressSummary[];
  canManageSteps: boolean;
  canManageGlobalSteps: boolean;
}

const CATEGORIES: Array<{ value: OnboardingStepCategory; label: string }> = [
  { value: "environment", label: "Environment" },
  { value: "git", label: "Git" },
  { value: "runtime", label: "Runtime" },
  { value: "verification", label: "Verification" },
];

export function OnboardingSetupDesk({
  cohortId,
  cohortCode,
  cohortName,
  steps,
  studentProgress,
  canManageSteps,
  canManageGlobalSteps,
}: OnboardingSetupDeskProps) {
  const router = useRouter();

  const [showArchived, setShowArchived] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedMembershipId, setExpandedMembershipId] = useState<
    string | null
  >(null);

  // Add / Edit step form state
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingStep, setEditingStep] = useState<OnboardingStepRecord | null>(
    null,
  );
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] =
    useState<OnboardingStepCategory>("environment");
  const [commandSnippet, setCommandSnippet] = useState("");
  const [required, setRequired] = useState(true);
  const [sortOrder, setSortOrder] = useState("100");
  const [scope, setScope] = useState<"cohort" | "global">("cohort");
  const [reason, setReason] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [actionBanner, setActionBanner] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const visibleSteps = useMemo(() => {
    return steps.filter((s) => (showArchived ? true : s.is_active));
  }, [steps, showArchived]);

  const activeSteps = useMemo(() => steps.filter((s) => s.is_active), [steps]);

  const filteredProgress = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return studentProgress;
    return studentProgress.filter(
      (p) =>
        p.displayName.toLowerCase().includes(q) ||
        p.membershipStatus.toLowerCase().includes(q),
    );
  }, [studentProgress, searchQuery]);

  const openCreateForm = () => {
    setEditingStep(null);
    setTitle("");
    setDescription("");
    setCategory("environment");
    setCommandSnippet("");
    setRequired(true);
    setSortOrder(String((activeSteps.length + 1) * 10));
    setScope("cohort");
    setReason("");
    setFormError(null);
    setIsFormOpen(true);
  };

  const openEditForm = (step: OnboardingStepRecord) => {
    setEditingStep(step);
    setTitle(step.title);
    setDescription(step.description);
    setCategory(step.category);
    setCommandSnippet(step.command_snippet ?? "");
    setRequired(step.required);
    setSortOrder(String(step.sort_order));
    setScope(step.cohort_id ? "cohort" : "global");
    setReason("");
    setFormError(null);
    setIsFormOpen(true);
  };

  const handleSaveStep = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setActionBanner(null);
    setIsSaving(true);

    const parsedSortOrder = Number.parseInt(sortOrder, 10);
    const res = await saveOnboardingStep({
      step_id: editingStep?.id ?? null,
      cohort_id: editingStep
        ? editingStep.cohort_id
        : scope === "global" && canManageGlobalSteps
          ? null
          : cohortId,
      title,
      description,
      category,
      command_snippet: commandSnippet || null,
      required,
      sort_order: Number.isNaN(parsedSortOrder) ? 100 : parsedSortOrder,
      is_active: editingStep ? editingStep.is_active : true,
      reason: reason || null,
    });

    setIsSaving(false);

    if (!res.success) {
      setFormError(res.error || "Failed to save onboarding step.");
      return;
    }

    setIsFormOpen(false);
    setEditingStep(null);
    setActionBanner({
      type: "success",
      text: editingStep ? "Onboarding step updated." : "Onboarding step added.",
    });
    router.refresh();
  };

  const handleToggleActive = async (step: OnboardingStepRecord) => {
    setActionBanner(null);
    const nextActive = !step.is_active;
    const res = await saveOnboardingStep({
      step_id: step.id,
      cohort_id: step.cohort_id,
      title: step.title,
      description: step.description,
      category: step.category,
      command_snippet: step.command_snippet,
      required: step.required,
      sort_order: step.sort_order,
      is_active: nextActive,
      reason: nextActive
        ? "Restored onboarding step"
        : "Archived onboarding step",
    });

    if (!res.success) {
      setActionBanner({
        type: "error",
        text: res.error || "Failed to update step status.",
      });
      return;
    }

    setActionBanner({
      type: "success",
      text: nextActive
        ? `Restored "${step.title}".`
        : `Archived "${step.title}".`,
    });
    router.refresh();
  };

  const studentsCompletedRequired = studentProgress.filter(
    (s) => s.requiredCount > 0 && s.completedRequiredCount >= s.requiredCount,
  ).length;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-6 shadow-card sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h2 className="text-lg font-bold text-foreground">
            Onboarding Checklist Steps &amp; Student Setup Progress
          </h2>
          <p className="text-xs text-muted-foreground">
            Configure developer setup steps for{" "}
            <strong>
              {cohortCode} ({cohortName})
            </strong>{" "}
            and monitor each student&apos;s account-saved checklist completion.
          </p>
        </div>

        {canManageSteps && (
          <button
            type="button"
            onClick={openCreateForm}
            className="inline-flex items-center gap-1.5 rounded-lg bg-purple-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-purple-800"
          >
            <Plus className="h-4 w-4" />
            Add Onboarding Step
          </button>
        )}
      </div>

      {actionBanner && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-xs font-medium ${
            actionBanner.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-700"
          }`}
        >
          {actionBanner.text}
        </div>
      )}

      {/* Add / Edit Step Form */}
      {isFormOpen && canManageSteps && (
        <form
          onSubmit={handleSaveStep}
          className="space-y-4 rounded-2xl border border-purple-200 bg-purple-50/40 p-6 shadow-xs"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-foreground">
              {editingStep ? "Edit Onboarding Step" : "New Onboarding Step"}
            </h3>
            <button
              type="button"
              onClick={() => setIsFormOpen(false)}
              className="text-xs font-medium text-muted-foreground hover:text-foreground"
            >
              Cancel
            </button>
          </div>

          {formError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {formError}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="step-title"
                className="block text-xs font-semibold text-foreground"
              >
                Step Title *
              </label>
              <input
                id="step-title"
                type="text"
                required
                minLength={3}
                maxLength={160}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Install pnpm and verify workspace"
                className="w-full rounded-lg border border-border bg-card px-3 py-2 text-xs text-foreground focus:border-purple-500 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label
                  htmlFor="step-category"
                  className="block text-xs font-semibold text-foreground"
                >
                  Category *
                </label>
                <select
                  id="step-category"
                  value={category}
                  onChange={(e) =>
                    setCategory(e.target.value as OnboardingStepCategory)
                  }
                  className="w-full rounded-lg border border-border bg-card px-3 py-2 text-xs text-foreground focus:border-purple-500 focus:outline-none"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="step-sort-order"
                  className="block text-xs font-semibold text-foreground"
                >
                  Sort Order
                </label>
                <input
                  id="step-sort-order"
                  type="number"
                  min={0}
                  max={10000}
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value)}
                  className="w-full rounded-lg border border-border bg-card px-3 py-2 text-xs text-foreground focus:border-purple-500 focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="step-description"
              className="block text-xs font-semibold text-foreground"
            >
              Description *
            </label>
            <textarea
              id="step-description"
              required
              minLength={5}
              maxLength={2000}
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Explain what the student needs to set up and verify."
              className="w-full rounded-lg border border-border bg-card px-3 py-2 text-xs text-foreground focus:border-purple-500 focus:outline-none"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="step-command"
                className="block text-xs font-semibold text-foreground"
              >
                Command Snippet (optional)
              </label>
              <input
                id="step-command"
                type="text"
                maxLength={1000}
                value={commandSnippet}
                onChange={(e) => setCommandSnippet(e.target.value)}
                placeholder="e.g., node -v && npm -v"
                className="w-full rounded-lg border border-border bg-card px-3 py-2 font-mono text-xs text-foreground focus:border-purple-500 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="step-reason"
                className="block text-xs font-semibold text-foreground"
              >
                Audit Note (optional)
              </label>
              <input
                id="step-reason"
                type="text"
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Why this step was added or updated"
                className="w-full rounded-lg border border-border bg-card px-3 py-2 text-xs text-foreground focus:border-purple-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-foreground">
                <input
                  type="checkbox"
                  checked={required}
                  onChange={(e) => setRequired(e.target.checked)}
                  className="h-4 w-4 rounded border-border text-purple-600 focus:ring-purple-500"
                />
                Required step
              </label>

              {!editingStep && canManageGlobalSteps && (
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-medium text-muted-foreground">
                    Scope:
                  </span>
                  <select
                    aria-label="Step scope"
                    value={scope}
                    onChange={(e) =>
                      setScope(e.target.value as "cohort" | "global")
                    }
                    className="rounded-md border border-border bg-card px-2 py-1 text-xs text-foreground"
                  >
                    <option value="cohort">
                      This cohort only ({cohortCode})
                    </option>
                    <option value="global">All cohorts (global default)</option>
                  </select>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={isSaving}
              className="rounded-lg bg-purple-700 px-4 py-2 text-xs font-semibold text-white hover:bg-purple-800 disabled:opacity-60"
            >
              {isSaving
                ? "Saving..."
                : editingStep
                  ? "Save Changes"
                  : "Create Step"}
            </button>
          </div>
        </form>
      )}

      {/* Configured Steps List */}
      <div className="rounded-2xl border border-border bg-card p-6 shadow-card">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ListChecks className="h-4 w-4 text-purple-700" />
            <h3 className="text-sm font-bold text-foreground">
              Configured Checklist Steps ({activeSteps.length} active)
            </h3>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-border text-purple-600"
            />
            Show archived
          </label>
        </div>

        <div className="divide-y divide-border rounded-xl border border-border">
          {visibleSteps.length === 0 ? (
            <div className="p-6 text-center text-xs text-muted-foreground">
              No onboarding steps found.
            </div>
          ) : (
            visibleSteps.map((step) => {
              const canEditThisStep =
                canManageSteps &&
                (step.cohort_id !== null || canManageGlobalSteps);

              return (
                <div
                  key={step.id}
                  className={`flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between ${
                    step.is_active ? "" : "bg-muted/30 opacity-70"
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] text-muted-foreground">
                        #{step.sort_order}
                      </span>
                      <span className="text-xs font-semibold text-foreground">
                        {step.title}
                      </span>
                      <span className="rounded-sm bg-gray-100 px-2 py-0.5 text-[10px] font-medium text-muted-foreground uppercase">
                        {step.category}
                      </span>
                      <span
                        className={`rounded-sm px-2 py-0.5 text-[10px] font-medium uppercase ${
                          step.required
                            ? "bg-purple-50 text-purple-700"
                            : "bg-gray-100 text-muted-foreground"
                        }`}
                      >
                        {step.required ? "Required" : "Optional"}
                      </span>
                      <span className="rounded-sm bg-blue-50 px-2 py-0.5 text-[10px] font-medium text-blue-700">
                        {step.cohort_id ? cohortCode : "Global"}
                      </span>
                      {!step.is_active && (
                        <span className="rounded-sm bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-800">
                          Archived
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {step.description}
                    </p>
                    {step.command_snippet && (
                      <code className="inline-block rounded bg-gray-900 px-2 py-0.5 font-mono text-[11px] text-purple-200">
                        $ {step.command_snippet}
                      </code>
                    )}
                  </div>

                  {canEditThisStep && (
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEditForm(step)}
                        className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-medium text-foreground hover:bg-muted/50"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleActive(step)}
                        className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                      >
                        {step.is_active ? (
                          <>
                            <Archive className="h-3.5 w-3.5" />
                            Archive
                          </>
                        ) : (
                          <>
                            <RotateCcw className="h-3.5 w-3.5" />
                            Restore
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Student Setup Progress */}
      <div className="rounded-2xl border border-border bg-card p-6 shadow-card">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-purple-700" />
            <div>
              <h3 className="text-sm font-bold text-foreground">
                Student Setup Progress ({studentsCompletedRequired} /{" "}
                {studentProgress.length} required complete)
              </h3>
              <p className="text-[11px] text-muted-foreground">
                Synced directly from student accounts. Click a student to
                inspect individual steps.
              </p>
            </div>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-muted-foreground" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search student..."
              className="w-full rounded-lg border border-border bg-card py-1.5 pr-3 pl-8 text-xs text-foreground focus:border-purple-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="divide-y divide-border rounded-xl border border-border">
          {filteredProgress.length === 0 ? (
            <div className="p-6 text-center text-xs text-muted-foreground">
              No matching cohort members found.
            </div>
          ) : (
            filteredProgress.map((student) => {
              const isExpanded = expandedMembershipId === student.membershipId;
              const percent =
                student.totalActiveSteps > 0
                  ? Math.round(
                      (student.completedCount / student.totalActiveSteps) * 100,
                    )
                  : 0;
              const completedSet = new Set(student.completedStepIds);

              return (
                <div key={student.membershipId} className="p-4">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedMembershipId(
                        isExpanded ? null : student.membershipId,
                      )
                    }
                    className="flex w-full flex-col gap-2 text-left sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-foreground">
                        {student.displayName}
                      </span>
                      <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-medium text-muted-foreground capitalize">
                        {student.membershipStatus}
                      </span>
                    </div>

                    <div className="flex items-center gap-4 text-xs">
                      <span className="text-muted-foreground">
                        Required:{" "}
                        <strong className="text-foreground">
                          {student.completedRequiredCount}/
                          {student.requiredCount}
                        </strong>
                      </span>
                      <span className="font-semibold text-purple-700">
                        {student.completedCount}/{student.totalActiveSteps} (
                        {percent}%)
                      </span>
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="mt-3 grid gap-2 rounded-lg bg-muted/30 p-3 sm:grid-cols-2">
                      {activeSteps.map((step) => {
                        const done = completedSet.has(step.id);
                        return (
                          <div
                            key={step.id}
                            className="flex items-center gap-2 text-xs"
                          >
                            {done ? (
                              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                            ) : (
                              <Circle className="h-4 w-4 shrink-0 text-muted-foreground/50" />
                            )}
                            <span
                              className={
                                done
                                  ? "font-medium text-emerald-900"
                                  : "text-muted-foreground"
                              }
                            >
                              {step.title}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
