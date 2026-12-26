"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { submitProjectLifecycle } from "./project-lifecycle-action";

const actions = {
  list: "List project",
  request: "Request verification",
  withdraw: "Return to incubation",
  review: "Record review",
  approve: "Approve verification",
  revoke: "Revoke verification",
} as const;

type ProjectAction = keyof typeof actions;

export function ProjectLifecycleForm({
  action,
  projectId,
  version,
  round,
}: {
  action: ProjectAction;
  projectId: string;
  version?: string;
  round?: number;
}) {
  const [error, submit, pending] = useActionState(submitProjectLifecycle, "");
  const [notes, setNotes] = useState("");
  const [decision, setDecision] = useState("verify");
  const needsReason =
    action === "review" || action === "approve" || action === "revoke";
  const fieldClass =
    "w-full rounded-md border border-input bg-background px-3 py-2";

  return (
    <form action={submit}>
      <input type="hidden" name="action" value={action} />
      <input type="hidden" name="projectId" value={projectId} />
      {version && <input type="hidden" name="version" value={version} />}
      {round !== undefined && (
        <input type="hidden" name="round" value={round} />
      )}
      <fieldset className="grid gap-3" disabled={pending}>
        {action === "review" && (
          <label className="grid gap-1 text-sm font-medium">
            Review decision
            <select
              className={fieldClass}
              name="decision"
              value={decision}
              onChange={(event) => setDecision(event.target.value)}
            >
              <option value="verify">Recommend verification</option>
              <option value="request_changes">Request changes</option>
              <option value="decline">Decline this submission</option>
            </select>
          </label>
        )}
        {action === "review" && decision === "verify" && (
          <label className="flex items-start gap-2 text-sm font-medium">
            <input
              type="checkbox"
              name="repositoryConfirmed"
              required
              className="mt-1"
            />
            I confirmed the project’s association with the linked repository.
          </label>
        )}
        {needsReason && (
          <label className="grid gap-1 text-sm font-medium">
            {action === "review"
              ? "Technical review notes"
              : action === "approve"
                ? "Approval reason"
                : "Revocation reason"}
            <textarea
              className={fieldClass}
              name="reason"
              rows={3}
              required
              maxLength={action === "review" ? 10000 : 2000}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
            />
          </label>
        )}
        <Button
          type="submit"
          className="justify-self-start"
          variant={action === "revoke" ? "destructive" : "outline"}
        >
          {pending ? "Saving…" : actions[action]}
        </Button>
      </fieldset>
      {error && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      )}
    </form>
  );
}
