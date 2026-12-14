import { outcomeLabels, type Evaluation } from "./assessment-fields";

export function EvaluationDetails({
  evaluations,
}: {
  evaluations: Evaluation[];
}) {
  return evaluations.map((evaluation) => (
    <article
      className="space-y-3 rounded border border-border p-3 text-sm"
      key={evaluation.id}
    >
      <h4 className="font-semibold">{outcomeLabels[evaluation.outcome]}</h4>
      <dl className="space-y-2 break-words">
        {(
          [
            ["Feedback", evaluation.feedback],
            ["Individual explanation", evaluation.individual_explanation],
            ["Failure evidence", evaluation.failure_evidence],
            ["Remediation plan", evaluation.remediation_plan],
          ] as const
        ).map(
          ([label, detail]) =>
            detail && (
              <div key={label}>
                <dt className="font-medium">{label}</dt>
                <dd className="whitespace-pre-wrap">{detail}</dd>
              </div>
            ),
        )}
        <div>
          <dt className="font-medium">Signed</dt>
          <dd>
            <time dateTime={evaluation.signed_at}>
              {evaluation.signed_at.slice(0, 10)}
            </time>
          </dd>
        </div>
      </dl>
    </article>
  ));
}
