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
  Download,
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

interface FieldDoc {
  name: string;
  required: boolean;
  type: string;
  allowed?: string;
  example: string;
}

const IMPORT_TYPE_LABELS: Record<string, string> = {
  admissions_roster: "Approved student roster",
  cohort_days: "180-day cohort schedule",
  phases: "Curriculum phases",
  sessions: "Session schedule",
  missions: "Daily missions",
  speakers: "Session speakers",
  inventory_plan: "Gift and merchandise plan",
  budget: "Budget plan",
};

const FIELD_REFERENCE: Record<string, FieldDoc[]> = {
  admissions_roster: [
    {
      name: "email",
      required: true,
      type: "email",
      example: "student01@example.test",
    },
    {
      name: "academic_year",
      required: true,
      type: "number",
      allowed: "1, 2, 3, 4",
      example: "1",
    },
  ],
  cohort_days: [
    {
      name: "day_number",
      required: true,
      type: "number",
      allowed: "1–180",
      example: "1",
    },
    {
      name: "title",
      required: true,
      type: "text",
      example: "Day 1: Orientation",
    },
    {
      name: "planned_minutes",
      required: false,
      type: "number",
      allowed: "0–1440 (default 120)",
      example: "120",
    },
    { name: "phase_sequence", required: false, type: "number", example: "1" },
    {
      name: "notes",
      required: false,
      type: "text",
      example: "Welcome ceremony",
    },
  ],
  phases: [
    {
      name: "sequence",
      required: true,
      type: "number",
      allowed: "1+",
      example: "1",
    },
    { name: "name", required: true, type: "text", example: "Foundations" },
    {
      name: "start_day",
      required: true,
      type: "number",
      allowed: "1–180",
      example: "1",
    },
    {
      name: "end_day",
      required: true,
      type: "number",
      allowed: "start_day–180",
      example: "30",
    },
    { name: "summary", required: false, type: "text", example: "Core setup" },
  ],
  sessions: [
    {
      name: "code",
      required: true,
      type: "text",
      allowed: "S01–S999",
      example: "S01",
    },
    {
      name: "sequence",
      required: true,
      type: "number",
      allowed: "1+",
      example: "1",
    },
    {
      name: "day_number",
      required: true,
      type: "number",
      allowed: "1–180",
      example: "1",
    },
    { name: "title", required: true, type: "text", example: "Opening Keynote" },
    {
      name: "audience",
      required: false,
      type: "choice",
      allowed: "cohort, public, track",
      example: "cohort",
    },
    {
      name: "status",
      required: false,
      type: "choice",
      allowed: "draft",
      example: "draft",
    },
    {
      name: "objectives",
      required: false,
      type: "text",
      example: "Align on expectations",
    },
  ],
  missions: [
    {
      name: "code",
      required: true,
      type: "text",
      allowed: "letters, numbers, - or _",
      example: "M01",
    },
    {
      name: "day_number",
      required: true,
      type: "number",
      allowed: "1–180",
      example: "1",
    },
    {
      name: "title",
      required: true,
      type: "text",
      example: "Set up local Git and SSH",
    },
    {
      name: "kind",
      required: false,
      type: "choice",
      allowed: "required, elective, catch_up",
      example: "required",
    },
    {
      name: "difficulty",
      required: false,
      type: "choice",
      allowed: "foundation, standard, stretch",
      example: "foundation",
    },
    {
      name: "estimated_minutes",
      required: false,
      type: "number",
      allowed: "0–1440",
      example: "45",
    },
    {
      name: "objective",
      required: false,
      type: "text",
      example: "Verify local git setup",
    },
    {
      name: "evidence_requirements",
      required: false,
      type: "text",
      example: "Commit hash and screenshot",
    },
  ],
  speakers: [
    {
      name: "session_code",
      required: true,
      type: "text",
      allowed: "S01–S999",
      example: "S01",
    },
    {
      name: "display_name",
      required: true,
      type: "text",
      example: "Ada Lovelace",
    },
    {
      name: "kind",
      required: true,
      type: "choice",
      allowed: "internal, external",
      example: "external",
    },
    {
      name: "status",
      required: false,
      type: "choice",
      allowed: "proposed",
      example: "proposed",
    },
    {
      name: "is_backup",
      required: false,
      type: "boolean",
      allowed: "true, false",
      example: "false",
    },
    {
      name: "public_bio",
      required: false,
      type: "text",
      example: "Systems engineer",
    },
  ],
  inventory_plan: [
    { name: "sku", required: true, type: "text", example: "BAG-PRO-99" },
    {
      name: "proposed_quantity",
      required: true,
      type: "number",
      allowed: "0+",
      example: "50",
    },
    {
      name: "proposed_unit_cost",
      required: false,
      type: "number",
      allowed: "0+",
      example: "25.50",
    },
    {
      name: "notes",
      required: false,
      type: "text",
      example: "Welcome gift proposal",
    },
  ],
  budget: [
    { name: "line_key", required: true, type: "text", example: "SPK-DAY01" },
    {
      name: "category",
      required: true,
      type: "choice",
      allowed: "speakers, merchandise, events, tooling, other",
      example: "speakers",
    },
    {
      name: "description",
      required: true,
      type: "text",
      example: "Opening keynote travel estimate",
    },
    {
      name: "currency",
      required: true,
      type: "text",
      allowed: "3-letter code",
      example: "INR",
    },
    {
      name: "proposed_amount",
      required: true,
      type: "text/number",
      example: "25000.00",
    },
    { name: "planned_quantity", required: false, type: "number", example: "1" },
    {
      name: "notes",
      required: false,
      type: "text",
      example: "Planning estimate only",
    },
  ],
};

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

  const handleDownloadTemplate = (targetFormat: "csv" | "json") => {
    const t = TEMPLATES[importType];
    if (!t) return;
    const content = targetFormat === "json" ? t.json : t.csv;
    const mime =
      targetFormat === "json"
        ? "application/json;charset=utf-8"
        : "text/csv;charset=utf-8";
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${importType}_template.${targetFormat}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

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
                        {IMPORT_TYPE_LABELS.admissions_roster}
                      </option>
                    )}
                    <option value="cohort_days">
                      {IMPORT_TYPE_LABELS.cohort_days}
                    </option>
                    <option value="phases">{IMPORT_TYPE_LABELS.phases}</option>
                    <option value="sessions">
                      {IMPORT_TYPE_LABELS.sessions}
                    </option>
                    <option value="missions">
                      {IMPORT_TYPE_LABELS.missions}
                    </option>
                    <option value="speakers">
                      {IMPORT_TYPE_LABELS.speakers}
                    </option>
                    <option value="inventory_plan">
                      {IMPORT_TYPE_LABELS.inventory_plan}
                    </option>
                    <option value="budget">{IMPORT_TYPE_LABELS.budget}</option>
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
                    What this import is (for the audit trail) *
                  </label>
                  <input
                    id={`${fieldId}-source`}
                    type="text"
                    value={sourceReference}
                    onChange={(e) => setSourceReference(e.target.value)}
                    placeholder={`e.g., C01_${importType}.${format}`}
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
                      onClick={() => {
                        setFormat("csv");
                        setPreviewResult(null);
                        if (sourceReference.endsWith(".json")) {
                          setSourceReference(
                            sourceReference.replace(/\.json$/, ".csv"),
                          );
                        }
                      }}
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
                      onClick={() => {
                        setFormat("json");
                        setPreviewResult(null);
                        if (sourceReference.endsWith(".csv")) {
                          setSourceReference(
                            sourceReference.replace(/\.csv$/, ".json"),
                          );
                        }
                      }}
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
                <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor={`${fieldId}-content`}
                    className="block text-xs font-semibold text-zinc-700 uppercase"
                  >
                    Content ({format.toUpperCase()}) *
                  </label>
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => handleDownloadTemplate("csv")}
                      className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
                    >
                      <Download className="h-3 w-3" />
                      <span>Download CSV</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadTemplate("json")}
                      className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
                    >
                      <Download className="h-3 w-3" />
                      <span>Download JSON</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleInsertTemplate}
                      className="inline-flex items-center gap-1 text-xs font-medium text-purple-700 hover:text-purple-900"
                    >
                      <FileText className="h-3 w-3" />
                      <span>Insert sample</span>
                    </button>
                  </div>
                </div>
                <label className="mb-2 block text-xs text-muted-foreground">
                  {format === "json"
                    ? "Upload a .json file"
                    : "Upload a .csv file exported from Google Sheets or Excel"}
                  <input
                    type="file"
                    accept={
                      format === "json"
                        ? ".json,application/json"
                        : ".csv,text/csv"
                    }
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
                  rows={7}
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

              {/* Field Reference for Selected Type */}
              {FIELD_REFERENCE[importType] && (
                <div className="rounded-lg border border-border bg-muted/40 p-3">
                  <p className="mb-2 text-xs font-semibold text-foreground">
                    Fields for {IMPORT_TYPE_LABELS[importType]}
                  </p>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-[11px]">
                      <thead>
                        <tr className="border-b border-border text-muted-foreground">
                          <th className="pr-3 pb-1 font-semibold">Field</th>
                          <th className="pr-3 pb-1 font-semibold">Required</th>
                          <th className="pr-3 pb-1 font-semibold">Type</th>
                          <th className="pr-3 pb-1 font-semibold">Allowed</th>
                          <th className="pb-1 font-semibold">Example</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/60">
                        {FIELD_REFERENCE[importType].map((field) => (
                          <tr key={field.name}>
                            <td className="py-1 pr-3 font-mono font-semibold text-foreground">
                              {field.name}
                            </td>
                            <td className="py-1 pr-3">
                              {field.required ? (
                                <span className="font-semibold text-rose-700">
                                  Required
                                </span>
                              ) : (
                                <span className="text-muted-foreground">
                                  Optional
                                </span>
                              )}
                            </td>
                            <td className="py-1 pr-3 text-muted-foreground">
                              {field.type}
                            </td>
                            <td className="py-1 pr-3 text-muted-foreground">
                              {field.allowed ?? "Any text"}
                            </td>
                            <td className="py-1 font-mono text-muted-foreground">
                              {field.example}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Dry-run action and preview summary */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleDryRunPreview}
                  className={
                    previewResult?.success
                      ? "rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-muted"
                      : "rounded-lg bg-purple-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-purple-800"
                  }
                >
                  Run Dry-Run Preview
                </button>

                {previewResult && (
                  <div className="flex items-center gap-2 text-xs">
                    {previewResult.success ? (
                      <span className="flex items-center gap-1 font-medium text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                        {previewResult.preview.totalRows} valid rows (+
                        {previewResult.preview.additions} new, ~
                        {previewResult.preview.updates} updates)
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 font-medium text-rose-700">
                        <AlertTriangle className="h-3.5 w-3.5 text-rose-600" />
                        {previewResult.preview.conflicts} issue(s) found
                      </span>
                    )}
                  </div>
                )}
              </div>

              {previewResult &&
                previewResult.success &&
                previewResult.rows.length > 0 && (
                  <div className="max-h-52 overflow-auto rounded-lg border border-emerald-200 bg-emerald-50/40 p-3">
                    <p className="mb-2 text-xs font-semibold text-emerald-900">
                      Preview of rows that will be staged (showing{" "}
                      {Math.min(previewResult.rows.length, 20)} of{" "}
                      {previewResult.rows.length})
                    </p>
                    <table className="w-full text-left text-[11px]">
                      <thead>
                        <tr className="border-b border-emerald-200 text-emerald-900">
                          <th className="pr-3 pb-1 font-semibold">Row</th>
                          <th className="pr-3 pb-1 font-semibold">Action</th>
                          <th className="pr-3 pb-1 font-semibold">Key</th>
                          <th className="pb-1 font-semibold">Fields</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-emerald-100">
                        {previewResult.rows.slice(0, 20).map((row) => (
                          <tr key={row.rowNumber}>
                            <td className="py-1 pr-3 font-mono">
                              {row.rowNumber}
                            </td>
                            <td className="py-1 pr-3 capitalize">
                              {row.action}
                            </td>
                            <td className="py-1 pr-3 font-mono font-semibold">
                              {row.sourceKey}
                            </td>
                            <td className="py-1 text-muted-foreground">
                              {Object.entries(row.payload)
                                .filter(
                                  ([, v]) => v !== undefined && v !== null,
                                )
                                .slice(0, 4)
                                .map(([k, v]) => `${k}: ${String(v)}`)
                                .join(" · ")}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

              {previewResult &&
                !previewResult.success &&
                previewResult.errors.length > 0 && (
                  <div className="max-h-36 overflow-y-auto rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                    <p className="mb-1.5 font-semibold text-rose-900">
                      Please fix these issues before submitting:
                    </p>
                    <ul className="list-disc space-y-1 pl-4">
                      {previewResult.errors.map((errMsg, idx) => (
                        <li key={idx}>{errMsg}</li>
                      ))}
                    </ul>
                  </div>
                )}

              {/* Form Footer */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-100 pt-4">
                <p className="text-[11px] text-muted-foreground">
                  {previewResult?.success
                    ? "Reviewed by Governance or Curriculum Lead (usually within 1–2 working days)."
                    : "Run a dry-run preview first to check your rows."}
                </p>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setIsOpen(false)}
                    disabled={isSubmitting}
                    className="rounded-lg border border-border px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-muted"
                  >
                    Cancel
                  </button>
                  {previewResult?.success && (
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-purple-700 px-4 py-2 text-xs font-medium text-white hover:bg-purple-800 disabled:opacity-50"
                    >
                      {isSubmitting ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          <span>Submitting...</span>
                        </>
                      ) : (
                        <>
                          <Upload className="h-3.5 w-3.5" />
                          <span>Submit for approval</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
