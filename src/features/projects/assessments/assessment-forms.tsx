"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { saveEvidence, saveRubric } from "./actions";
import {
  fieldClass,
  rubricSections,
  textList,
  type AssessmentCohort,
  type Evidence,
  type Rubric,
} from "./assessment-fields";

export function EvidenceForm({
  definitionId,
  membershipId,
  attempt,
}: {
  definitionId: string;
  membershipId: string;
  attempt?: Evidence;
}) {
  const [error, save, pending] = useActionState(saveEvidence, "");
  const [notes, setNotes] = useState(attempt?.evidence ?? "");
  const [links, setLinks] = useState(textList(attempt?.links).join("\n"));
  const editable = !attempt || attempt.status === "draft";

  return (
    <form action={save}>
      <input type="hidden" name="definitionId" value={definitionId} />
      <input type="hidden" name="membershipId" value={membershipId} />
      {attempt && (
        <input type="hidden" name="version" value={attempt.updated_at} />
      )}
      <fieldset className="grid gap-4" disabled={pending}>
        {editable && (
          <>
            <label className="grid gap-1 text-sm font-medium">
              Evidence notes
              <textarea
                className={fieldClass}
                name="evidence"
                rows={5}
                maxLength={50000}
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
              />
            </label>
            <label className="grid gap-1 text-sm font-medium">
              Evidence links, one HTTPS URL per line
              <textarea
                className={fieldClass}
                name="links"
                rows={3}
                maxLength={18000}
                value={links}
                onChange={(event) => setLinks(event.target.value)}
              />
            </label>
          </>
        )}
        <div className="flex flex-wrap gap-2">
          {editable && (
            <>
              <Button
                name="action"
                value="draft"
                type="submit"
                variant="outline"
              >
                Save draft
              </Button>
              <Button name="action" value="submit" type="submit">
                Submit evidence
              </Button>
            </>
          )}
          {attempt?.status === "submitted" && (
            <Button
              name="action"
              value="withdraw"
              type="submit"
              variant="outline"
            >
              Withdraw evidence
            </Button>
          )}
        </div>
      </fieldset>
      {error && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      )}
    </form>
  );
}

export function RubricForm({
  id,
  cohorts,
  draft,
}: {
  id: string;
  cohorts: AssessmentCohort[];
  draft?: Rubric;
}) {
  const [error, save, pending] = useActionState(saveRubric, "");
  const [fields, setFields] = useState(() => {
    const sections = rubricSections(draft?.rubric ?? {});
    return {
      cohortId: draft?.cohort_id ?? cohorts[0]?.id ?? "",
      title: draft?.title ?? "",
      code: draft?.code ?? "",
      kind: draft?.kind ?? "milestone",
      day: draft?.day_number.toString() ?? "",
      criteria: sections.criteria.join("\n"),
      expectations: draft?.evidence_expectations ?? "",
      individual: sections.individual,
      failure: sections.failure,
    };
  });
  function change(name: keyof typeof fields, value: string) {
    setFields((current) => ({ ...current, [name]: value }));
  }

  return (
    <form action={save}>
      <input type="hidden" name="id" value={id} />
      {draft && <input type="hidden" name="version" value={draft.updated_at} />}
      <fieldset className="grid gap-4" disabled={pending}>
        {draft ? (
          <input type="hidden" name="cohortId" value={draft.cohort_id} />
        ) : (
          <label className="grid gap-1 text-sm font-medium">
            Cohort
            <select
              name="cohortId"
              className={fieldClass}
              value={fields.cohortId}
              onChange={(event) => change("cohortId", event.target.value)}
            >
              {cohorts.map((cohort) => (
                <option key={cohort.id} value={cohort.id}>
                  {cohort.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {(
          [
            ["title", "Rubric title", 300],
            ["code", "Assessment code", 40],
            ["day", "Programme day", 3],
          ] as const
        ).map(([name, label, max]) => (
          <label key={name} className="grid gap-1 text-sm font-medium">
            {label}
            <input
              className={fieldClass}
              name={name}
              required
              maxLength={max}
              value={fields[name]}
              onChange={(event) => change(name, event.target.value)}
              inputMode={name === "day" ? "numeric" : "text"}
            />
          </label>
        ))}
        <label className="grid gap-1 text-sm font-medium">
          Assessment kind
          <select
            className={fieldClass}
            name="kind"
            value={fields.kind}
            onChange={(event) => change("kind", event.target.value)}
          >
            <option value="milestone">Milestone</option>
            <option value="capstone">Capstone</option>
            <option value="technical_defense">Technical defense</option>
          </select>
        </label>
        {(
          [
            ["criteria", "Rubric criteria, one per line", 12000],
            ["expectations", "Evidence expectations", 10000],
            ["individual", "Individual explanation", 2000],
            ["failure", "Failure evidence", 2000],
          ] as const
        ).map(([name, label, max]) => (
          <label key={name} className="grid gap-1 text-sm font-medium">
            {label}
            <textarea
              className={fieldClass}
              name={name}
              rows={3}
              maxLength={max}
              value={fields[name]}
              onChange={(event) => change(name, event.target.value)}
            />
          </label>
        ))}
        <div className="flex gap-2">
          <Button type="submit" name="action" value="draft" variant="outline">
            Save draft rubric
          </Button>
          <Button type="submit" name="action" value="publish">
            Publish rubric
          </Button>
        </div>
      </fieldset>
      {error && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      )}
    </form>
  );
}
