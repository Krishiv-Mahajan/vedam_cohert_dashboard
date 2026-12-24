import Link from "next/link";
import { redirect } from "next/navigation";
import { z } from "zod";
import { ClipboardCheck, Inbox } from "lucide-react";
import { EmptyState } from "@/components/shared";
import { getUserAuthorization } from "@/features/identity";
import { createClient } from "@/lib/supabase/server";
import {
  canAccessAssessmentReview,
  getAssessmentRubricScope,
} from "./assessment-access";
import {
  evaluationFields,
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
  if (!canAccessAssessmentReview(auth)) redirect("/access-denied");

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
  const { global: canAssignGlobally, allowed: assignCohortIds } =
    getAssessmentRubricScope(auth);
  const canAssignEvaluators = canAssignGlobally || assignCohortIds.length > 0;

  const unassignedQuery = canAssignEvaluators
    ? db
        .from("assessment_submissions")
        .select(
          "id,definition_id,attempt_number,submitted_at,rubric:assessment_definitions!assessment_submissions_definition_id_fkey!inner(id,title,cohort_id,kind),assignments:assessment_evaluator_assignments(id,ended_at)",
        )
        .eq("status", "submitted")
        .neq("rubric.kind", "graduation_review")
        .not("submitted_at", "is", null)
        .order("submitted_at", { ascending: false })
        .limit(20)
    : null;

  const [list, selectionResult, unassignedResult] = await Promise.all([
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
    unassignedQuery,
  ]);

  const unassignedSubmissions = (unassignedResult?.data ?? []).filter((row) => {
    if (!canAssignGlobally && !assignCohortIds.includes(row.rubric.cohort_id)) {
      return false;
    }
    const activeAssignments = (row.assignments ?? []).filter(
      (a) => a.ended_at === null,
    );
    return activeAssignments.length === 0;
  });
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

  const statusFilter =
    params.status === "submitted" || params.status === "evaluated"
      ? params.status
      : "all";
  const allRows = list.data ?? [];
  const pendingCount = allRows.filter(
    (r) => r.submission.status === "submitted",
  ).length;
  const evaluatedCount = allRows.filter(
    (r) => r.submission.status === "evaluated",
  ).length;
  const filteredRows =
    statusFilter === "all"
      ? allRows
      : allRows.filter((r) => r.submission.status === statusFilter);

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <section className="flex flex-col gap-1">
        <span className="text-xs font-semibold tracking-wider text-primary uppercase">
          Assessments · Evaluation Queue
        </span>
        <h1 className="font-heading text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
          Assigned Assessments
        </h1>
        <p className="text-sm text-muted-foreground sm:text-base">
          Review milestone, capstone, and technical defense submissions assigned
          to you and sign rubric-backed evaluations.
        </p>
      </section>

      <section
        aria-label="Assignment summary"
        className="grid grid-cols-1 gap-4 sm:grid-cols-3"
      >
        <div className="rounded-2xl border border-border bg-card p-5 shadow-card">
          <p className="text-xs font-medium text-muted-foreground">
            Assigned on Page
          </p>
          <p className="mt-1 font-heading text-2xl font-bold text-foreground tabular-nums">
            {allRows.length}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-5 shadow-card">
          <p className="text-xs font-medium text-muted-foreground">
            Pending Evaluation
          </p>
          <p className="mt-1 font-heading text-2xl font-bold text-foreground tabular-nums">
            {pendingCount}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-5 shadow-card">
          <p className="text-xs font-medium text-muted-foreground">Evaluated</p>
          <p className="mt-1 font-heading text-2xl font-bold text-foreground tabular-nums">
            {evaluatedCount}
          </p>
        </div>
      </section>

      {unassignedSubmissions.length > 0 && (
        <section
          aria-label="Unassigned assessment submissions"
          className="rounded-2xl border border-amber-300/70 bg-amber-50/60 p-5 shadow-card"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-amber-950">
                Awaiting Evaluator Assignment ({unassignedSubmissions.length})
              </h2>
              <p className="text-xs text-amber-900/80">
                These submitted assessments do not have an active evaluator yet.
                Assign an independent evaluator to route them into the review
                queue.
              </p>
            </div>
          </div>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {unassignedSubmissions.map((item) => (
              <li key={item.id}>
                <Link
                  href={`/work/assessments?assessment=${item.definition_id}&submission=${item.id}`}
                  className="flex items-center justify-between rounded-xl border border-amber-200 bg-card px-3 py-2 text-xs transition-colors hover:bg-amber-50"
                >
                  <span className="font-medium text-foreground">
                    {item.rubric.title} · Attempt {item.attempt_number}
                  </span>
                  <span className="font-semibold text-primary">
                    Assign Evaluator →
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid items-start gap-6 md:grid-cols-[1fr_2fr]">
        <nav
          aria-label="Assigned assessments"
          className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-card"
        >
          <div className="flex flex-wrap items-center gap-1.5 border-b border-border pb-3">
            {(
              [
                { id: "all", label: "All" },
                { id: "submitted", label: "Pending" },
                { id: "evaluated", label: "Evaluated" },
              ] as const
            ).map((tab) => (
              <Link
                key={tab.id}
                href={`?page=${start}&status=${tab.id}`}
                className={
                  statusFilter === tab.id
                    ? "rounded-lg bg-primary px-2.5 py-1 text-xs font-semibold text-primary-foreground"
                    : "rounded-lg bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground hover:text-foreground"
                }
              >
                {tab.label}
              </Link>
            ))}
          </div>

          {list.error ? (
            <p role="alert" className="text-sm text-destructive">
              Assignments could not be loaded.
            </p>
          ) : filteredRows.length ? (
            <ul className="space-y-2">
              {filteredRows.map(({ id, submission }) => (
                <li key={id}>
                  <Link
                    className="block rounded-xl border border-border p-3 transition-colors hover:bg-muted/50"
                    href={`?page=${start}&status=${statusFilter}&submission=${submission.id}`}
                  >
                    <p className="text-sm font-semibold text-foreground">
                      {submission.rubric.title} · Attempt{" "}
                      {submission.attempt_number}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground capitalize">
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
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              icon={Inbox}
              title="No assignments on this page"
              description="Assigned milestone, capstone, and technical defense submissions will appear here once routed to you."
            />
          )}
          <div className="flex gap-3 text-sm">
            {start > 0 && (
              <Link
                className="text-primary underline"
                href={`?page=${Math.max(0, start - 25)}&status=${statusFilter}`}
              >
                Previous
              </Link>
            )}
            {list.data?.length === 25 && start < 100000 && (
              <Link
                className="text-primary underline"
                href={`?page=${start + 25}&status=${statusFilter}`}
              >
                Next
              </Link>
            )}
          </div>
        </nav>
        {selectionResult?.error ? (
          <div className="rounded-2xl border border-border bg-card p-6 shadow-card">
            <p role="alert" className="text-sm text-destructive">
              This assignment could not be loaded.
            </p>
          </div>
        ) : selected ? (
          <section className="space-y-4 rounded-2xl border border-border bg-card p-6 shadow-card">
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
          <div className="rounded-2xl border border-border bg-card p-6 shadow-card">
            <p role="status" className="text-sm text-muted-foreground">
              This assignment is unavailable.
            </p>
          </div>
        ) : (
          <div className="rounded-2xl border border-border bg-card p-6 shadow-card">
            <EmptyState
              icon={ClipboardCheck}
              title="Select an assigned submission"
              description="Choose a submission from the queue on the left to inspect its rubric, review submitted evidence, and record your evaluation."
            />
          </div>
        )}
      </div>
    </main>
  );
}
