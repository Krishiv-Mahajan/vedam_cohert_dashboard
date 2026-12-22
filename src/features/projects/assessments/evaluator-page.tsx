import Link from "next/link";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getUserAuthorization } from "@/features/identity";
import { createClient } from "@/lib/supabase/server";
import {
  evaluationFields,
  evaluatorRoles,
  textList,
  type AssessmentQuery,
} from "./assessment-fields";
import { EvaluationDetails } from "./evaluation-details";
import { SignEvaluationForm } from "./review-forms";
import { RubricDetails } from "./rubric-details";

export async function EvaluatorAssessmentsPage({
  searchParams,
}: {
  searchParams: Promise<AssessmentQuery>;
}) {
  const db = await createClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) redirect("/login?returnTo=/work/assessments/review");
  const [auth, params] = await Promise.all([
    getUserAuthorization(db, user.id),
    searchParams,
  ]);
  if (
    auth.error ||
    !auth.activeRoles.some(({ role }) =>
      evaluatorRoles.some((candidate) => candidate === role),
    )
  )
    redirect("/access-denied");

  const selection = z.uuid().safeParse(params.submission);
  const offset = z.coerce
    .number()
    .int()
    .min(0)
    .max(100000)
    .safeParse(typeof params.page === "string" ? params.page : undefined);
  const start = offset.success ? offset.data : 0;
  const queue = db
    .from("assessment_evaluator_assignments")
    .select(
      "id,submission:assessment_submissions!assessment_evaluator_assignments_submission_id_fkey!inner(id,attempt_number,status,submitted_at,rubric:assessment_definitions!assessment_submissions_definition_id_fkey!inner(title))",
    )
    .eq("evaluator_id", user.id)
    .is("ended_at", null)
    .in("submission.status", ["submitted", "evaluated"])
    .order("assigned_at", { ascending: false })
    .order("id")
    .range(start, start + 24);
  const [list, selectionResult] = await Promise.all([
    queue,
    selection.success
      ? db
          .from("assessment_evaluator_assignments")
          .select(
            "id,submission:assessment_submissions!assessment_evaluator_assignments_submission_id_fkey!inner(id,attempt_number,status,evidence,links,rubric:assessment_definitions!assessment_submissions_definition_id_fkey!inner(*))",
          )
          .eq("evaluator_id", user.id)
          .eq("submission_id", selection.data)
          .is("ended_at", null)
          .in("submission.status", ["submitted", "evaluated"])
          .maybeSingle()
      : null,
  ]);
  const selected = selectionResult?.data;
  const feedback =
    selected?.submission.status === "evaluated"
      ? await db
          .from("assessment_evaluations")
          .select(evaluationFields)
          .eq("submission_id", selected.submission.id)
          .eq("evaluator_id", user.id)
          .order("signed_at")
      : null;

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
      <h1 className="font-heading text-2xl font-bold">Assigned assessments</h1>
      <div className="grid items-start gap-6 md:grid-cols-[1fr_2fr]">
        <nav
          aria-label="Assigned assessments"
          className="space-y-3 rounded-lg border border-border p-5"
        >
          {list.error ? (
            <p role="alert">Assignments could not be loaded.</p>
          ) : list.data.length ? (
            <ul className="space-y-2">
              {list.data.map(({ id, submission }) => (
                <li key={id}>
                  <Link
                    className="text-primary underline"
                    href={`?page=${start}&submission=${submission.id}`}
                  >
                    {submission.rubric.title} · Attempt{" "}
                    {submission.attempt_number}
                  </Link>
                  <p className="text-sm text-muted-foreground capitalize">
                    {submission.status}
                    {submission.submitted_at && (
                      <>
                        {" "}
                        ·{" "}
                        <time dateTime={submission.submitted_at}>
                          {submission.submitted_at
                            .slice(0, 16)
                            .replace("T", " ")}{" "}
                          UTC
                        </time>
                      </>
                    )}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p>No assignments on this page.</p>
          )}
          <div className="flex gap-3 text-sm">
            {start > 0 && (
              <Link
                className="underline"
                href={`?page=${Math.max(0, start - 25)}`}
              >
                Previous
              </Link>
            )}
            {list.data?.length === 25 && start < 100000 && (
              <Link className="underline" href={`?page=${start + 25}`}>
                Next
              </Link>
            )}
          </div>
        </nav>
        {selectionResult?.error ? (
          <p role="alert">This assignment could not be loaded.</p>
        ) : selected ? (
          <section className="space-y-4 rounded-lg border border-border p-5">
            <h2 className="text-lg font-semibold">
              {selected.submission.rubric.title}
            </h2>
            <RubricDetails rubric={selected.submission.rubric} />
            <div className="space-y-2 border-t border-border pt-4 break-words">
              <h3 className="font-semibold">Submitted evidence</h3>
              <p className="whitespace-pre-wrap">
                {selected.submission.evidence}
              </p>
              {textList(selected.submission.links).map((link, index) => (
                <p key={index}>{link}</p>
              ))}
            </div>
            {selected.submission.status === "submitted" ? (
              <SignEvaluationForm
                key={selected.id}
                assignmentId={selected.id}
                submissionId={selected.submission.id}
                final={["capstone", "technical_defense"].includes(
                  selected.submission.rubric.kind,
                )}
              />
            ) : feedback?.error ? (
              <p role="alert">The signed outcome could not be loaded.</p>
            ) : feedback?.data?.length ? (
              <EvaluationDetails evaluations={feedback.data} />
            ) : (
              <p>This attempt has a signed outcome.</p>
            )}
          </section>
        ) : params.submission !== undefined ? (
          <p role="status">This assignment is unavailable.</p>
        ) : null}
      </div>
    </main>
  );
}
