"use client";

import { useActionState, useState } from "react";
import { unstable_rethrow } from "next/navigation";
import { Button } from "@/components/ui/button";
import type { Database } from "@/types/database";
import { saveProjectDraft } from "./save-project-draft";

type Project = Database["public"]["Tables"]["projects"]["Row"];
export type ProjectDraft = Pick<
  Project,
  | "id"
  | "cohort_id"
  | "name"
  | "route"
  | "purpose"
  | "license"
  | "working_example_url"
  | "contributor_docs_url"
  | "updated_at"
> & { repository: { full_name: string } | null };

export type ProjectCohort = { id: string; name: string };

const fieldClass =
  "w-full rounded-md border border-input bg-background px-3 py-2";

export function ProjectDraftForm({
  id,
  draft,
  cohorts,
}: {
  id: string;
  draft?: ProjectDraft;
  cohorts: ProjectCohort[];
}) {
  // A server re-render can supply a fresh candidate ID after a failed save.
  // Keep this editor's ID so a retry replays the original database command.
  const [projectId] = useState(id);
  const [error, save, pending] = useActionState(
    async (previous: string, form: FormData) => {
      try {
        return await saveProjectDraft(previous, form);
      } catch (error) {
        unstable_rethrow(error);
        return "Could not confirm the save. Check your connection and retry this draft.";
      }
    },
    "",
  );
  const [fields, setFields] = useState({
    cohortId: draft?.cohort_id ?? cohorts[0]?.id ?? "",
    name: draft?.name ?? "",
    route: draft?.route ?? "builder",
    purpose: draft?.purpose ?? "",
    repositoryName: draft?.repository?.full_name ?? "",
    license: draft?.license ?? "",
    workingExampleUrl: draft?.working_example_url ?? "",
    contributorDocsUrl: draft?.contributor_docs_url ?? "",
  });

  function update(field: keyof typeof fields, value: string) {
    setFields((current) => ({ ...current, [field]: value }));
  }

  const inputs = [
    { key: "name", label: "Project name", maxLength: 200, type: "text" },
    {
      key: "repositoryName",
      label: "GitHub repository (owner/name)",
      maxLength: 140,
      type: "text",
    },
    { key: "license", label: "License", maxLength: 100, type: "text" },
    {
      key: "workingExampleUrl",
      label: "Working example URL",
      maxLength: 2048,
      type: "url",
    },
    {
      key: "contributorDocsUrl",
      label: "Contributor documentation URL",
      maxLength: 2048,
      type: "url",
    },
  ] as const;

  return (
    <form action={save}>
      <input type="hidden" name="id" value={projectId} />
      <input
        type="hidden"
        name="expectedUpdatedAt"
        value={draft?.updated_at ?? ""}
      />
      <fieldset className="grid gap-4 disabled:opacity-75" disabled={pending}>
        {draft ? (
          <input type="hidden" name="cohortId" value={draft.cohort_id} />
        ) : (
          <label className="grid gap-1 text-sm font-medium">
            Cohort
            <select
              className={fieldClass}
              name="cohortId"
              value={fields.cohortId}
              onChange={(event) => update("cohortId", event.target.value)}
              required
            >
              {cohorts.map((cohort) => (
                <option key={cohort.id} value={cohort.id}>
                  {cohort.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="grid gap-1 text-sm font-medium">
          Project route
          <select
            className={fieldClass}
            name="route"
            value={fields.route}
            onChange={(event) => update("route", event.target.value)}
            required
          >
            <option value="builder">Builder</option>
            <option value="upstream">Upstream</option>
          </select>
        </label>
        {inputs.map(({ key, label, type, maxLength }) => (
          <label className="grid gap-1 text-sm font-medium" key={key}>
            {label}
            <input
              className={fieldClass}
              name={key}
              type={type}
              maxLength={maxLength}
              value={fields[key]}
              onChange={(event) => update(key, event.target.value)}
              required={key === "name"}
            />
          </label>
        ))}
        <label className="grid gap-1 text-sm font-medium">
          Purpose
          <textarea
            className={fieldClass}
            name="purpose"
            rows={4}
            maxLength={4000}
            value={fields.purpose}
            onChange={(event) => update("purpose", event.target.value)}
          />
        </label>
        <Button type="submit" className="justify-self-start">
          {pending ? "Saving…" : "Save draft"}
        </Button>
      </fieldset>
      {error && (
        <p className="mt-3 text-sm text-destructive" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
