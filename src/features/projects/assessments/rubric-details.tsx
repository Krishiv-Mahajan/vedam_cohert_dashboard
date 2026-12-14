import { rubricSections, type Rubric } from "./assessment-fields";

export function RubricDetails({ rubric }: { rubric: Rubric }) {
  const details = rubricSections(rubric.rubric);
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        Day {rubric.day_number} · {rubric.code}
      </p>
      {details.criteria.length > 0 && (
        <section>
          <h3 className="font-medium">Rubric criteria</h3>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {details.criteria.map((criterion, index) => (
              <li key={index}>{criterion}</li>
            ))}
          </ul>
        </section>
      )}
      {(
        [
          ["Evidence expectations", rubric.evidence_expectations],
          ["Individual explanation", details.individual],
          ["Failure evidence", details.failure],
        ] as const
      ).map(
        ([label, value]) =>
          value && (
            <section key={label}>
              <h3 className="font-medium">{label}</h3>
              <p className="text-sm break-words whitespace-pre-wrap">{value}</p>
            </section>
          ),
      )}
    </div>
  );
}
