"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { manageEvaluator, saveEvidence, signEvaluation } from "./actions";
import { fieldClass, outcomeLabels, type Evidence } from "./assessment-fields";

type Candidate = { evaluator_id: string; display_name: string | null };

function ActionError({ message }: { message: string }) {
  return (
    message && (
      <p className="text-sm text-destructive" role="alert">
        {message}
      </p>
    )
  );
}

export function AssignmentForm({
  submissionId,
  candidates,
}: {
  submissionId: string;
  candidates: Candidate[];
}) {
  const [error, submit, pending] = useActionState(manageEvaluator, "");
  return (
    <form action={submit} className="space-y-2">
      <input type="hidden" name="submissionId" value={submissionId} />
      <input type="hidden" name="action" value="assign" />
      <fieldset disabled={pending} className="space-y-2">
        <label className="grid gap-1">
          Eligible evaluator
          <select
            className={fieldClass}
            name="evaluatorId"
            required
            defaultValue=""
          >
            <option value="" disabled>
              Choose an evaluator
            </option>
            {candidates.map(({ evaluator_id, display_name }) => (
              <option key={evaluator_id} value={evaluator_id}>
                {display_name || evaluator_id}
              </option>
            ))}
          </select>
        </label>
        <Button type="submit">Assign evaluator</Button>
      </fieldset>
      <ActionError message={error} />
    </form>
  );
}

export function EndAssignmentForm({
  submissionId,
  assignmentId,
}: {
  submissionId: string;
  assignmentId: string;
}) {
  const [error, submit, pending] = useActionState(manageEvaluator, "");
  return (
    <form action={submit} className="space-y-2">
      <input type="hidden" name="submissionId" value={submissionId} />
      <input type="hidden" name="assignmentId" value={assignmentId} />
      <input type="hidden" name="action" value="end" />
      <fieldset disabled={pending} className="space-y-2">
        <label className="grid gap-1">
          Reason for ending the assignment
          <textarea
            className={fieldClass}
            name="reason"
            rows={2}
            maxLength={2000}
            required
          />
        </label>
        <Button type="submit" variant="outline">
          End assignment
        </Button>
      </fieldset>
      <ActionError message={error} />
    </form>
  );
}

export function SignEvaluationForm({
  submissionId,
  assignmentId,
  final,
}: {
  submissionId: string;
  assignmentId: string;
  final: boolean;
}) {
  const [error, submit, pending] = useActionState(signEvaluation, "");
  return (
    <form action={submit} className="space-y-2">
      <input type="hidden" name="submissionId" value={submissionId} />
      <input type="hidden" name="assignmentId" value={assignmentId} />
      <fieldset disabled={pending} className="space-y-3">
        <label className="grid gap-1">
          Outcome
          <select
            className={fieldClass}
            name="outcome"
            required
            defaultValue=""
          >
            <option value="" disabled>
              Choose an outcome
            </option>
            {Object.entries(outcomeLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        {(
          [
            ["feedback", "Feedback", true],
            ["individual", "Individual explanation", final],
            ["failure", "Failure evidence", final],
            [
              "remediation",
              "Remediation plan (required for incomplete outcomes)",
              false,
            ],
          ] as const
        ).map(([name, label, required]) => (
          <label className="grid gap-1" key={name}>
            {label}
            <textarea
              className={fieldClass}
              name={name}
              rows={3}
              maxLength={20000}
              required={required}
            />
          </label>
        ))}
        <Button type="submit">Sign evaluation</Button>
      </fieldset>
      <ActionError message={error} />
    </form>
  );
}

export function ReattemptForm({ attempt }: { attempt: Evidence }) {
  const [error, submit, pending] = useActionState(saveEvidence, "");
  return (
    <form action={submit} className="space-y-2">
      <input type="hidden" name="definitionId" value={attempt.definition_id} />
      <input type="hidden" name="membershipId" value={attempt.membership_id} />
      <input type="hidden" name="version" value={attempt.updated_at} />
      <input type="hidden" name="action" value="reattempt" />
      <Button type="submit" disabled={pending}>
        Start another attempt
      </Button>
      <ActionError message={error} />
    </form>
  );
}
