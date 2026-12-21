import Link from "next/link";
import { redirect } from "next/navigation";
import { z } from "zod";
import { canAccessCohortAdmin } from "@/features/administration/utils/admin-authorization";
import { getUserAuthorization } from "@/features/identity";
import { createClient } from "@/lib/supabase/server";
import {
  evaluationFields,
  rubricKinds,
  textList,
  type AssessmentQuery,
} from "./assessment-fields";
import { AssessmentGraduation } from "./assessment-graduation";
import { RubricForm } from "./assessment-forms";
import { EvaluationDetails } from "./evaluation-details";
import { AssignmentForm, EndAssignmentForm } from "./review-forms";
import { RubricDetails } from "./rubric-details";

export async function StaffAssessmentsPage({
  searchParams,
}: {
  searchParams: Promise<AssessmentQuery>;
}) {
  const db = await createClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) redirect("/login?returnTo=/work/assessments");

  const [params, auth] = await Promise.all([
    searchParams,
    getUserAuthorization(db, user.id),
  ]);
  const grants = auth.activeRoles.filter(
    ({ role }) => role === "curriculum_lead" || role === "governance",
  );
  const global = grants.some(({ scope_type }) => scope_type === "global");
  const allowed = grants.flatMap(({ scope_type, scope_id }) =>
    scope_type === "cohort" && scope_id ? [scope_id] : [],
  );
  if (auth.error || (!global && !allowed.length)) redirect("/access-denied");

  const query = db.from("cohorts").select("id,name,code").order("name");
  const membership = await (global ? query : query.in("id", allowed));
  const cohorts = membership.data ?? [];
  const ids = cohorts.map(({ id }) => id);
  const selection = z.uuid().safeParse(params.assessment);
  const [catalogue, selected] = await Promise.all([
    ids.length
      ? db
          .from("assessment_definitions")
          .select("id,title,status")
          .in("cohort_id", ids)
          .in("kind", rubricKinds)
          .order("day_number")
          .order("id")
      : null,
    ids.length && selection.success
      ? db
          .from("assessment_definitions")
          .select("*")
          .eq("id", selection.data)
          .in("cohort_id", ids)
          .in("kind", rubricKinds)
          .maybeSingle()
      : null,
  ]);
  const rubric = selected?.data ?? undefined;
  const attemptSelection = z.uuid().safeParse(params.submission);
  const offset = z.coerce
    .number()
    .int()
    .min(0)
    .max(100000)
    .safeParse(typeof params.page === "string" ? params.page : undefined);
  const start = offset.success ? offset.data : 0;
  const submissions =
    rubric && rubric.status !== "draft"
      ? await db
          .from("assessment_submissions")
          .select(
            "id,attempt_number,status,evidence,links,submitted_at,membership:cohort_memberships!assessment_submissions_membership_id_fkey!inner(profile:profiles!cohort_memberships_user_id_fkey(display_name))",
          )
          .eq("definition_id", rubric.id)
          .eq("membership.cohort_id", rubric.cohort_id)
          .not("submitted_at", "is", null)
          .in("status", ["submitted", "evaluated", "withdrawn"])
          .order("submitted_at", { ascending: false })
          .order("id")
          .range(start, start + 49)
      : null;
  const detail =
    rubric && rubric.status !== "draft" && attemptSelection.success
      ? await db
          .from("assessment_submissions")
          .select(
            "id,status,membership:cohort_memberships!assessment_submissions_membership_id_fkey!inner(id,user_id,cohort_id,academic_year,status,profile:profiles!cohort_memberships_user_id_fkey(full_name,display_name))",
          )
          .eq("id", attemptSelection.data)
          .eq("definition_id", rubric.id)
          .eq("membership.cohort_id", rubric.cohort_id)
          .in("status", ["submitted", "evaluated"])
          .not("submitted_at", "is", null)
          .maybeSingle()
      : null;
  const review = detail?.data;
  const canManage =
    review?.status === "submitted" &&
    review.membership &&
    review.membership.user_id !== user.id &&
    (global || allowed.includes(review.membership.cohort_id));
  const [assignments, feedback] = await Promise.all([
    canManage
      ? db
          .from("assessment_evaluator_assignments")
          .select("id,evaluator_id")
          .eq("submission_id", review.id)
          .is("ended_at", null)
          .order("assigned_at")
      : null,
    review?.status === "evaluated"
      ? db
          .from("assessment_evaluations")
          .select(evaluationFields)
          .eq("submission_id", review.id)
          .order("signed_at")
      : null,
  ]);
  const graduationCohort = cohorts.find(({ id }) => id === rubric?.cohort_id);
  const graduationMember = review?.membership;
  const canSignGraduation =
    rubric?.status === "published" &&
    ["capstone", "technical_defense"].includes(rubric.kind) &&
    graduationCohort &&
    graduationMember?.status === "active" &&
    graduationMember.user_id !== user.id &&
    canAccessCohortAdmin(auth, rubric.cohort_id) &&
    feedback?.data?.length &&
    feedback.data.every(({ outcome }) => outcome === "competent");
  const graduationPolicy = canSignGraduation
    ? await db
        .from("policy_decisions")
        .select("status")
        .eq("code", "D12")
        .maybeSingle()
    : null;
  const evaluatorSearch = z
    .string()
    .trim()
    .max(100)
    .safeParse(params.evaluator);
  const candidates =
    review && canManage && assignments?.data?.length === 0
      ? await db.rpc("list_assessment_evaluators", {
          p_submission_id: review.id,
          p_name: evaluatorSearch.success ? evaluatorSearch.data : "",
        })
      : null;
  const unavailable = params.assessment !== undefined && !rubric;

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
      <h1 className="font-heading text-2xl font-bold">Assessment rubrics</h1>
      {membership.error || catalogue?.error || selected?.error ? (
        <p role="alert">
          Rubrics could not be loaded. Reload the page to try again.
        </p>
      ) : (
        <div className="grid items-start gap-6 md:grid-cols-[1fr_2fr]">
          <nav
            aria-label="Cohort rubrics"
            className="space-y-3 rounded-lg border border-border p-5"
          >
            <Link href="/work/assessments" className="text-primary underline">
              New rubric
            </Link>
            <ul className="space-y-2">
              {catalogue?.data?.map((item) => (
                <li key={item.id}>
                  <Link
                    href={`/work/assessments?assessment=${item.id}`}
                    className="text-primary underline"
                    aria-current={rubric?.id === item.id ? "page" : undefined}
                  >
                    {item.title}
                  </Link>
                  <p className="text-sm text-muted-foreground capitalize">
                    {item.status}
                  </p>
                </li>
              ))}
            </ul>
          </nav>
          <section className="space-y-4 rounded-lg border border-border p-5">
            {unavailable ? (
              <p role="status">This assessment is unavailable.</p>
            ) : rubric && rubric.status !== "draft" ? (
              <>
                <h2 className="text-lg font-semibold">{rubric.title}</h2>
                <p className="text-sm text-muted-foreground capitalize">
                  {rubric.status}
                </p>
                <RubricDetails rubric={rubric} />
                {detail?.error ||
                assignments?.error ||
                feedback?.error ||
                candidates?.error ? (
                  <p role="alert">The assessment review could not be loaded.</p>
                ) : review ? (
                  <section
                    className="space-y-3 border-t border-border pt-4"
                    aria-label="Assessment review"
                  >
                    <h3 className="font-semibold">Assessment review</h3>
                    {review.status === "evaluated" ? (
                      feedback?.data?.length ? (
                        <>
                          <EvaluationDetails evaluations={feedback.data} />
                          {canSignGraduation &&
                          graduationMember &&
                          graduationCohort ? (
                            <AssessmentGraduation
                              member={{
                                id: graduationMember.id,
                                fullName:
                                  graduationMember.profile?.full_name ??
                                  "Cohort learner",
                                displayName:
                                  graduationMember.profile?.display_name ??
                                  null,
                                academicYear: graduationMember.academic_year,
                                status: graduationMember.status,
                              }}
                              cohortId={graduationCohort.id}
                              cohortCode={graduationCohort.code}
                              assessmentTitle={rubric.title}
                              isD12Resolved={
                                graduationPolicy?.data?.status === "resolved"
                              }
                            />
                          ) : null}
                        </>
                      ) : (
                        <p>A signed outcome is unavailable.</p>
                      )
                    ) : assignments?.data?.length ? (
                      assignments.data.map((assignment) => (
                        <div
                          className="space-y-2 rounded border border-border p-3"
                          key={assignment.id}
                        >
                          <p className="text-sm break-all">
                            Assigned evaluator · {assignment.evaluator_id}
                          </p>
                          <EndAssignmentForm
                            submissionId={review.id}
                            assignmentId={assignment.id}
                          />
                        </div>
                      ))
                    ) : candidates ? (
                      <>
                        <form className="flex flex-wrap items-end gap-2">
                          <input
                            type="hidden"
                            name="assessment"
                            value={rubric.id}
                          />
                          <input
                            type="hidden"
                            name="submission"
                            value={review.id}
                          />
                          <label className="grid gap-1 text-sm">
                            Find an evaluator by name
                            <input
                              name="evaluator"
                              className="rounded border border-input bg-background px-2 py-1"
                              defaultValue={
                                evaluatorSearch.success
                                  ? evaluatorSearch.data
                                  : ""
                              }
                              maxLength={100}
                            />
                          </label>
                          <button
                            className="text-sm text-primary underline"
                            type="submit"
                          >
                            Search
                          </button>
                        </form>
                        {candidates.data?.length ? (
                          <AssignmentForm
                            submissionId={review.id}
                            candidates={candidates.data}
                          />
                        ) : (
                          <p>No eligible evaluators match.</p>
                        )}
                      </>
                    ) : (
                      <p>
                        Another curriculum lead must manage this assessment.
                      </p>
                    )}
                  </section>
                ) : params.submission !== undefined ? (
                  <p role="status">This attempt is unavailable for review.</p>
                ) : null}
                <section
                  className="space-y-3 border-t border-border pt-4"
                  aria-label="Submitted evidence"
                >
                  <h3 className="font-semibold">Submitted evidence</h3>
                  {submissions?.error ? (
                    <p role="alert">Evidence could not be loaded.</p>
                  ) : submissions?.data?.length ? (
                    <ul className="space-y-3">
                      {submissions.data.map((submission) => (
                        <li
                          className="space-y-1 rounded border border-border p-3 text-sm break-words"
                          key={submission.id}
                        >
                          <p className="font-medium">
                            {submission.membership?.profile?.display_name ??
                              "Cohort learner"}
                          </p>
                          <p className="text-muted-foreground capitalize">
                            Attempt {submission.attempt_number} ·{" "}
                            {submission.status}
                          </p>
                          {submission.status !== "withdrawn" && (
                            <Link
                              className="text-primary underline"
                              href={`?assessment=${rubric.id}&submission=${submission.id}&page=${start}`}
                            >
                              {submission.status === "evaluated"
                                ? "View signed outcome"
                                : "Manage review"}
                            </Link>
                          )}
                          {submission.evidence && (
                            <p className="whitespace-pre-wrap">
                              {submission.evidence}
                            </p>
                          )}
                          {textList(submission.links).map((link, index) => (
                            <p key={index}>{link}</p>
                          ))}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      No submitted evidence is available on this page.
                    </p>
                  )}
                  <div className="flex gap-3 text-sm">
                    {start > 0 && (
                      <Link
                        className="underline"
                        href={`?assessment=${rubric.id}&page=${Math.max(0, start - 50)}`}
                      >
                        Previous attempts
                      </Link>
                    )}
                    {submissions?.data?.length === 50 && start < 100000 && (
                      <Link
                        className="underline"
                        href={`?assessment=${rubric.id}&page=${start + 50}`}
                      >
                        More attempts
                      </Link>
                    )}
                  </div>
                </section>
              </>
            ) : ids.length ? (
              <>
                <h2 className="text-lg font-semibold">
                  {rubric ? "Edit draft rubric" : "New rubric"}
                </h2>
                <RubricForm
                  key={rubric?.updated_at ?? "new"}
                  id={rubric?.id ?? globalThis.crypto.randomUUID()}
                  cohorts={cohorts}
                  draft={rubric}
                />
              </>
            ) : (
              <p>No cohorts are available within your curriculum scope.</p>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
