"use client";

import React, { useState, useId } from "react";
import { useRouter } from "next/navigation";
import {
  Upload,
  Plus,
  AlertCircle,
  Loader2,
  X,
  CheckCircle2,
  FileText,
  AlertTriangle,
} from "lucide-react";
import { createImportJob } from "../actions/create-import-job";
import type { CreateImportJobInput } from "../types/imports";
import {
  parseCSV,
  parseJSON,
  validateAndPreviewImport,
  type ParseImportResult,
} from "../utils/import-parser";

interface CohortOption {
  id: string;
  code: string;
  name: string;
}

interface CreateImportDialogProps {
  cohorts: CohortOption[];
  canCreate: boolean;
  canImportRoster?: boolean;
}

const TEMPLATES: Record<string, { csv: string; json: string }> = {
  admissions_roster: {
    csv: "email,academic_year\nstudent01@example.test,1\nstudent02@example.test,1",
    json: '[{"email":"student01@example.test","academic_year":1}]',
  },
  cohort_days: {
    csv: `day_number,title,planned_minutes,notes
1,"Day 1: Programme Orientation & Cohort Kickoff",120,"Welcome ceremony and pod assignment"
2,"Day 2: Developer Tooling, SSH & Git Foundations",180,"Ensure local environments and terminal tools"
3,"Day 3: Clean Code & TypeScript Conventions",180,"Deep dive into typed domain architectures"`,
    json: `[
  { "day_number": 1, "title": "Day 1: Orientation", "planned_minutes": 120, "notes": "Welcome" },
  { "day_number": 2, "title": "Day 2: Tooling & Git", "planned_minutes": 180, "notes": "Setup" }
]`,
  },
  phases: {
    csv: `sequence,name,start_day,end_day,summary
1,"Phase 1: Foundations & Architecture",1,30,"Core software engineering principles and web architecture"
2,"Phase 2: Fullstack Systems & Data Layers",31,75,"Database schema design, security policies, and server actions"
3,"Phase 3: Production Delivery & Capstone",76,180,"Production-grade capstone and open-source contributions"`,
    json: `[
  { "sequence": 1, "name": "Foundations", "start_day": 1, "end_day": 30, "summary": "Core setup" },
  { "sequence": 2, "name": "Fullstack", "start_day": 31, "end_day": 75, "summary": "Fullstack build" }
]`,
  },
  sessions: {
    csv: `code,sequence,day_number,title,audience,status,objectives
"S01",1,1,"Opening Cohort Keynote","cohort","draft","Align on 180-day expectations and graduation criteria"
"S02",2,2,"Git Rebase and Branching Patterns","cohort","draft","Master collaborative branch workflows"
"S03",3,3,"PostgreSQL RLS & Zero-Trust Security","cohort","draft","Enforce row-level security and command RPCs"`,
    json: `[
  { "code": "S01", "sequence": 1, "day_number": 1, "title": "Opening Keynote", "audience": "cohort", "status": "draft" },
  { "code": "S02", "sequence": 2, "day_number": 2, "title": "Git Workflows", "audience": "cohort", "status": "draft" }
]`,
  },
  missions: {
    csv: `code,day_number,kind,title,difficulty,estimated_minutes,objective,evidence_requirements
"M01",1,"required","Set up local Git and SSH","foundation",45,"Verify local git identity and SSH commit signing","Commit hash and terminal output"
"M02",2,"required","Create your first feature branch","standard",60,"Practice branching, PR review, and conflict resolution","Pull request URL"`,
    json: `[
  { "code": "M01", "day_number": 1, "kind": "required", "title": "Set up local Git and SSH", "difficulty": "foundation", "estimated_minutes": 45, "objective": "Verify local git setup", "evidence_requirements": "Commit hash" }
]`,
  },
  speakers: {
    csv: `session_code,display_name,kind,status,is_backup,public_bio
"S01","Ada Lovelace","external","proposed",false,"Systems engineer and open-source maintainer"
"S02","Grace Hopper","internal","proposed",true,"Faculty lead for tooling and compilers"`,
    json: `[
  { "session_code": "S01", "display_name": "Ada Lovelace", "kind": "external", "status": "proposed", "is_backup": false, "public_bio": "Systems engineer" }
]`,
  },
  inventory_plan: {
    csv: `sku,proposed_quantity,proposed_unit_cost,notes
"BAG-PRO-99",50,25.50,"Cohort welcome backpack proposal"
"HOODIE-VEDAM-01",120,35.00,"Winter milestone gift proposal"`,
    json: `[
  { "sku": "BAG-PRO-99", "proposed_quantity": 50, "proposed_unit_cost": 25.50, "notes": "Welcome gift" },
  { "sku": "HOODIE-VEDAM-01", "proposed_quantity": 120, "proposed_unit_cost": 35.00, "notes": "Milestone hoodie" }
]`,
  },
  budget: {
    csv: `line_key,category,description,currency,proposed_amount,planned_quantity,notes
"SPK-DAY01","speakers","Opening keynote speaker travel and honorarium estimate","INR","25000.00",1,"Synthetic planning estimate only"
"MERCH-TEE","merchandise","Cohort t-shirt planning batch (not received stock)","INR","45000.50",100,"Matches F20 inventory plan draft"`,
    json: `[
  { "line_key": "SPK-DAY01", "category": "speakers", "description": "Opening keynote speaker estimate", "currency": "INR", "proposed_amount": "25000.00", "planned_quantity": 1, "notes": "Planning estimate only" },
  { "line_key": "MERCH-TEE", "category": "merchandise", "description": "Cohort t-shirt planning batch", "currency": "INR", "proposed_amount": "45000.50", "planned_quantity": 100, "notes": "Matches F20 inventory plan draft" }
]`,
  },
};

export function CreateImportDialog({
  cohorts,
  canCreate,
  canImportRoster = false,
}: CreateImportDialogProps) {
  const router = useRouter();
  const fieldId = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [cohortId, setCohortId] = useState(cohorts[0]?.id ?? "");
  const [importType, setImportType] = useState<
    CreateImportJobInput["importType"]
  >(canImportRoster ? "admissions_roster" : "cohort_days");
  const [sourceReference, setSourceReference] = useState("");
  const [format, setFormat] = useState<"csv" | "json">("csv");
  const [rawContent, setRawContent] = useState("");

  const [previewResult, setPreviewResult] = useState<ParseImportResult | null>(
    null,
  );

  const handleInsertTemplate = () => {
    const t = TEMPLATES[importType];
    if (t) {
      setRawContent(format === "json" ? t.json : t.csv);
      setPreviewResult(null);
      if (
        !sourceReference ||
        sourceReference.endsWith("_plan_template.csv") ||
        sourceReference.endsWith("_plan_template.json")
      ) {
        setSourceReference(`${importType}_plan_template.${format}`);
      }
    }
  };

  const handleDryRunPreview = () => {
    setError(null);
    if (!rawContent.trim()) {
      setError("Please paste or load CSV/JSON content first");
      setPreviewResult(null);
      return;
    }

    try {
      let rows: Array<Record<string, unknown>> = [];
      if (format === "json") {
        rows = parseJSON(rawContent);
      } else {
        rows = parseCSV(rawContent) as Array<Record<string, unknown>>;
      }

      if (rows.length === 0) {
        setError("File content contains no valid data rows");
        setPreviewResult(null);
        return;
      }

      const res = validateAndPreviewImport({
        importType,
        rawRows: rows,
        existingKeys: new Set(), // Client-side quick preview
        contentChecksum: "", // Authoritative checksum is computed on the server.
        cohortCode: cohorts.find((c) => c.id === cohortId)?.code,
      });

      setPreviewResult(res);
      if (!sourceReference) {
        setSourceReference(`${importType}_batch.${format}`);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to parse content");
      setPreviewResult(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cohortId) {
      setError("Please select a target cohort");
      return;
    }
    if (!sourceReference.trim()) {
      setError("Please provide a source reference name or URL");
      return;
    }
    if (!rawContent.trim()) {
      setError("Content cannot be empty");
      return;
    }

    setIsSubmitting(true);
    setError(null);

    const res = await createImportJob({
      cohortId,
      importType,
      sourceReference: sourceReference.trim(),
      rawContent: rawContent.trim(),
      format,
    });

    setIsSubmitting(false);

    if (!res.success) {
      setError(res.error || "Failed to create import job");
      return;
    }

    setIsOpen(false);
    setRawContent("");
    setSourceReference("");
    setPreviewResult(null);
    router.refresh();
    if (res.jobId) {
      router.push(`/settings/imports/${res.jobId}`);
    }
  };

  if (!canCreate) {
    return null;
  }

  return (
    <>
      <button
        onClick={() => setIsOpen(true)}
        className="inline-flex items-center gap-1.5 rounded-lg bg-purple-700 px-3.5 py-2 text-sm font-medium text-white shadow-xs transition-colors hover:bg-purple-800"
      >
        <Plus className="h-4 w-4" />
        <span>New Import (A06)</span>
      </button>

      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={`${fieldId}-title`}
            className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-border bg-card p-6 shadow-xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-zinc-100 pb-4">
              <div>
                <h2
                  id={`${fieldId}-title`}
                  className="text-lg font-semibold text-foreground"
                >
                  New Programme & Cohort Import
                </h2>
                <p className="text-xs text-muted-foreground">
                  Desk A06: Staged imports create drafts and preview diffs
                  before two-person approval.
                </p>
              </div>
              <button
                aria-label="Close import dialog"
                onClick={() => setIsOpen(false)}
                className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-muted-foreground"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {error && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              {/* Target Cohort & Import Type */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor={`${fieldId}-cohort`}
                    className="block text-xs font-semibold text-zinc-700 uppercase"
                  >
                    Target Cohort *
                  </label>
                  <select
                    id={`${fieldId}-cohort`}
                    value={cohortId}
                    onChange={(e) => setCohortId(e.target.value)}
                    className="mt-1 block w-full rounded-lg border border-border px-3 py-2 text-sm text-foreground focus:border-purple-600 focus:outline-hidden"
                  >
                    {cohorts.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} — {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor={`${fieldId}-type`}
                    className="block text-xs font-semibold text-zinc-700 uppercase"
                  >
                    Import Type *
                  </label>
                  <select
                    id={`${fieldId}-type`}
                    value={importType}
                    onChange={(e) => {
                      const nextType = e.target
                        .value as CreateImportJobInput["importType"];
                      const prevTemplate = TEMPLATES[importType];
                      const nextTemplate = TEMPLATES[nextType];
                      const isUsingTemplate =
                        prevTemplate &&
                        (rawContent === prevTemplate.csv ||
                          rawContent === prevTemplate.json);
                      setImportType(nextType);
                      setPreviewResult(null);
                      if (isUsingTemplate && nextTemplate) {
                        setRawContent(
                          format === "json"
                            ? nextTemplate.json
                            : nextTemplate.csv,
                        );
                        if (
                          sourceReference.endsWith("_plan_template.csv") ||
                          sourceReference.endsWith("_plan_template.json")
                        ) {
                          setSourceReference(
                            `${nextType}_plan_template.${format}`,
                          );
                        }
                      }
                    }}
                    className="mt-1 block w-full rounded-lg border border-border px-3 py-2 text-sm text-foreground focus:border-purple-600 focus:outline-hidden"
                  >
                    {canImportRoster && (
                      <option value="admissions_roster">
                        Approved Student Roster
                      </option>
                    )}
                    <option value="cohort_days">Cohort 180-Day Plan</option>
                    <option value="phases">Curriculum Phases</option>
                    <option value="sessions">
                      Session Schedule (S01, S02...)
                    </option>
                    <option value="missions">
                      Missions (Draft Curriculum Tasks)
                    </option>
                    <option value="speakers">
                      Session Speakers (Proposed Only)
                    </option>
                    <option value="inventory_plan">
                      Gift & Merchandise Proposals (inventory_plan)
                    </option>
                    <option value="budget">
                      Budget Proposals (Draft Only)
                    </option>
                  </select>
                </div>
              </div>

              {/* Source Reference & Format */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label
                    htmlFor={`${fieldId}-source`}
                    className="block text-xs font-semibold text-zinc-700 uppercase"
                  >
                    Source Reference (Filename / Google Sheet URL) *
                  </label>
                  <input
                    id={`${fieldId}-source`}
                    type="text"
                    value={sourceReference}
                    onChange={(e) => setSourceReference(e.target.value)}
                    placeholder="e.g., C01_Curriculum_Master_v2.csv"
                    className="mt-1 block w-full rounded-lg border border-border px-3 py-2 text-sm text-foreground focus:border-purple-600 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-700 uppercase">
                    Format *
                  </label>
                  <div className="mt-1 flex rounded-lg border border-border p-0.5">
                    <button
                      type="button"
                      onClick={() => setFormat("csv")}
                      className={`flex-1 rounded-md py-1.5 text-xs font-medium transition-colors ${
                        format === "csv"
                          ? "bg-purple-700 text-white"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      CSV
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormat("json")}
                      className={`flex-1 rounded-md py-1.5 text-xs font-medium transition-colors ${
                        format === "json"
                          ? "bg-purple-700 text-white"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      JSON
                    </button>
                  </div>
                </div>
              </div>

              {/* Raw Data Input & Template Action */}
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label
                    htmlFor={`${fieldId}-content`}
                    className="block text-xs font-semibold text-zinc-700 uppercase"
                  >
                    Content ({format.toUpperCase()}) *
                  </label>
                  <button
                    type="button"
                    onClick={handleInsertTemplate}
                    className="inline-flex items-center gap-1 text-xs font-medium text-purple-700 hover:text-purple-900"
                  >
                    <FileText className="h-3 w-3" />
                    <span>Insert sample template</span>
                  </button>
                </div>
                <label className="mb-2 block text-xs text-muted-foreground">
                  Upload a CSV exported from Google Sheets or Excel
                  <input
                    type="file"
                    accept=".csv,.json,text/csv,application/json"
                    className="mt-1 block w-full text-xs"
                    onChange={async (event) => {
                      const file = event.target.files?.[0];
                      if (!file) return;
                      if (file.size > 2_000_000) {
                        setError("Import exceeds the file size limit");
                        return;
                      }
                      try {
                        setRawContent(await file.text());
                        setSourceReference(file.name);
                        setFormat(
                          file.name.toLowerCase().endsWith(".json")
                            ? "json"
                            : "csv",
                        );
                        setPreviewResult(null);
                        setError(null);
                      } catch {
                        setError("Unable to read file.");
                      }
                    }}
                  />
                </label>
                <textarea
                  id={`${fieldId}-content`}
                  rows={8}
                  value={rawContent}
                  onChange={(e) => {
                    setRawContent(e.target.value);
                    setPreviewResult(null);
                  }}
                  placeholder={
                    TEMPLATES[importType]?.[format] ??
                    (format === "csv"
                      ? "day_number,title,planned_minutes,notes\n1,Orientation,120,Welcome"
                      : '[{ "day_number": 1, "title": "Orientation", "planned_minutes": 120 }]')
                  }
                  className="block w-full rounded-lg border border-border p-3 font-mono text-xs text-foreground focus:border-purple-600 focus:outline-hidden"
                />
              </div>

              {/* Dry-run action and preview summary */}
              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={handleDryRunPreview}
                  className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-muted"
                >
                  Run Dry-Run Preview
                </button>

                {previewResult && (
                  <div className="flex items-center gap-2 text-xs">
                    {previewResult.success ? (
                      <span className="flex items-center gap-1 font-medium text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                        {previewResult.preview.totalRows} valid rows ( +
                        {previewResult.preview.additions} new, ~
                        {previewResult.preview.updates} updates)
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 font-medium text-rose-700">
                        <AlertTriangle className="h-3.5 w-3.5 text-rose-600" />
                        {previewResult.preview.conflicts} conflict(s)
                      </span>
                    )}
                  </div>
                )}
              </div>

              {previewResult &&
                !previewResult.success &&
                previewResult.errors.length > 0 && (
                  <div className="max-h-36 overflow-y-auto rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                    <p className="mb-1.5 font-semibold text-rose-900">
                      Validation Conflicts:
                    </p>
                    <ul className="list-disc space-y-1 pl-4">
                      {previewResult.errors.map((errMsg, idx) => (
                        <li key={idx}>{errMsg}</li>
                      ))}
                    </ul>
                  </div>
                )}

              {/* Form Footer */}
              <div className="flex items-center justify-end gap-3 border-t border-zinc-100 pt-4">
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  disabled={isSubmitting}
                  className="rounded-lg border border-border px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-muted"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    isSubmitting ||
                    (previewResult !== null && !previewResult.success)
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-purple-700 px-4 py-2 text-xs font-medium text-white hover:bg-purple-800 disabled:opacity-50"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Staging & Validating...</span>
                    </>
                  ) : (
                    <>
                      <Upload className="h-3.5 w-3.5" />
                      <span>Stage & Validate Draft</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
