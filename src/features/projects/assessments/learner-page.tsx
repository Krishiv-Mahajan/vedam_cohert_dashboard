import Link from "next/link";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import {
  evaluationFields,
  rubricKinds,
  textList,
  type AssessmentQuery,
} from "./assessment-fields";
import { EvidenceForm } from "./assessment-forms";
import { EvaluationDetails } from "./evaluation-details";
import { ReattemptForm } from "./review-forms";
import { RubricDetails } from "./rubric-details";

export async function LearnerAssessmentsPage({
  searchParams,
}: {
  searchParams: Promise<AssessmentQuery>;
}) {
  const db = await createClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) redirect("/login?returnTo=/app/assessments");

  const [params, memberships] = await Promise.all([
    searchParams,
    db
      .from("cohort_memberships")
      .select("id,cohort_id,status")
      .eq("user_id", user.id)
      .in("status", ["active", "paused", "graduated"]),
  ]);
  const ids = memberships.data?.map(({ cohort_id }) => cohort_id) ?? [];
  const selection = z.uuid().safeParse(params.assessment);
  const [catalogue, selected, graduation] = await Promise.all([
    ids.length
      ? db
          .from("assessment_definitions")
          .select("id,title,day_number")
          .in("cohort_id", ids)
          .eq("status", "published")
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
          .eq("status", "published")
          .in("kind", rubricKinds)
          .maybeSingle()
      : null,
    memberships.data?.length
      ? db
          .from("graduation_records")
          .select(
            "id,learning_outcome,handover_completed_at,transcript_summary,signed_at",
          )
          .in(
            "membership_id",
            memberships.data.map(({ id }) => id),
          )
          .order("signed_at", { ascending: false })
      : null,
  ]);
  const rubric = selected?.data;
  const membership = rubric
    ? memberships.data?.find(({ cohort_id }) => cohort_id === rubric.cohort_id)
    : undefined;
  const offset = z.coerce
    .number()
    .int()
    .min(0)
    .max(100000)
    .safeParse(typeof params.page === "string" ? params.page : undefined);
  const start = offset.success ? offset.data : 0;
  const attempts = (membershipId: string, definitionId: string) =>
    db
      .from("assessment_submissions")
      .select(`*,assessment_evaluations(${evaluationFields})`)
      .eq("membership_id", membershipId)
      .eq("definition_id", definitionId)
      .order("attempt_number", { ascending: false });
  const [result, history] =
    rubric && membership
      ? await Promise.all([
          attempts(membership.id, rubric.id).limit(1).maybeSingle(),
          attempts(membership.id, rubric.id).range(start + 1, start + 25),
        ])
      : [null, null];
  const attempt = result?.data ?? undefined;
  const earlierAttempts = history?.data ?? [];
  const evaluations = attempt?.assessment_evaluations ?? [];
  const activeMember =
    membership?.status === "active" || membership?.status === "paused";
  const canReattempt =
    activeMember &&
    attempt &&
    ((attempt.status === "withdrawn" &&
      attempt.submitted_at !== null &&
      (attempt.attempt_number === 1 || attempt.previous_attempt_id !== null)) ||
      (attempt.status === "evaluated" &&
        evaluations.length > 0 &&
        evaluations.every(({ outcome }) => outcome !== "competent")));
  const canWrite =
    membership &&
    activeMember &&
    (!attempt ||
      ((attempt.attempt_number === 1 || attempt.previous_attempt_id) &&
        (attempt.status === "draft" || attempt.status === "submitted")));

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
      <h1 className="font-heading text-2xl font-bold">Assessments</h1>
      {memberships.error || catalogue?.error || selected?.error ? (
        <p role="alert">
          Assessments could not be loaded. Reload the page to try again.
        </p>
      ) : (
        <div className="grid items-start gap-6 md:grid-cols-[1fr_2fr]">
          <nav
            aria-label="Published assessments"
            className="rounded-lg border border-border p-5"
          >
            <h2 className="font-semibold">Published assessments</h2>
            {catalogue?.data?.length ? (
              <ul className="mt-3 space-y-2">
                {catalogue.data.map((item) => (
                  <li key={item.id}>
                    <Link
                      href={`/app/assessments?assessment=${item.id}`}
                      className="text-primary underline"
                      aria-current={rubric?.id === item.id ? "page" : undefined}
                    >
                      Day {item.day_number} · {item.title}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-muted-foreground">
                No published assessments are available for your cohorts.
              </p>
            )}
          </nav>
          {rubric && membership ? (
            <section
              className="space-y-4 rounded-lg border border-border p-5"
              aria-label={rubric.title}
            >
              <h2 className="text-lg font-semibold">{rubric.title}</h2>
              <RubricDetails rubric={rubric} />
              <div className="space-y-3 border-t border-border pt-4">
                <h3 className="font-medium">Your evidence</h3>
                {result?.error ? (
                  <p role="alert">Your evidence could not be loaded.</p>
                ) : (
                  <>
                    {attempt && (
                      <p className="text-sm capitalize">
                        Attempt {attempt.attempt_number} · {attempt.status}
                      </p>
                    )}
                    {attempt && (attempt.status !== "draft" || !canWrite) && (
                      <div className="space-y-2 text-sm break-words">
                        {attempt.evidence && (
                          <p className="whitespace-pre-wrap">
                            {attempt.evidence}
                          </p>
                        )}
                        {textList(attempt.links).map((link, index) => (
                          <p key={index}>{link}</p>
                        ))}
                      </div>
                    )}
                    <EvaluationDetails evaluations={evaluations} />
                    {canReattempt && (
                      <ReattemptForm key={attempt.id} attempt={attempt} />
                    )}
                    {canWrite && (
                      <EvidenceForm
                        key={`${attempt?.id ?? rubric.id}:${attempt?.updated_at ?? ""}`}
                        definitionId={rubric.id}
                        membershipId={membership.id}
                        attempt={attempt}
                      />
                    )}
                    {history?.error ? (
                      <p role="alert">Earlier attempts could not be loaded.</p>
                    ) : (
                      (earlierAttempts.length > 0 || start > 0) && (
                        <section
                          className="space-y-2 border-t border-border pt-3"
                          aria-label="Earlier attempts"
                        >
                          <h3 className="font-medium">Earlier attempts</h3>
                          {earlierAttempts.map((previous) => (
                            <details
                              className="space-y-2 rounded border border-border p-3 text-sm"
                              key={previous.id}
                            >
                              <summary className="cursor-pointer capitalize">
                                Attempt {previous.attempt_number} ·{" "}
                                {previous.status}
                              </summary>
                              <p className="break-words whitespace-pre-wrap">
                                {previous.evidence}
                              </p>
                              {textList(previous.links).map((link, index) => (
                                <p className="break-words" key={index}>
                                  {link}
                                </p>
                              ))}
                              <EvaluationDetails
                                evaluations={previous.assessment_evaluations}
                              />
                            </details>
                          ))}
                          <div className="flex gap-3 text-sm">
                            {start > 0 && (
                              <Link
                                className="underline"
                                href={`?assessment=${rubric.id}&page=${Math.max(0, start - 25)}`}
                              >
                                Newer attempts
                              </Link>
                            )}
                            {earlierAttempts.length === 25 &&
                              start < 100000 && (
                                <Link
                                  className="underline"
                                  href={`?assessment=${rubric.id}&page=${start + 25}`}
                                >
                                  Older attempts
                                </Link>
                              )}
                          </div>
                        </section>
                      )
                    )}
                  </>
                )}
              </div>
            </section>
          ) : params.assessment !== undefined ? (
            <p role="status">This assessment is unavailable.</p>
          ) : null}
        </div>
      )}
      {graduation?.error ? (
        <p role="alert">Graduation records could not be loaded.</p>
      ) : graduation?.data?.length ? (
        <section className="space-y-3 rounded-lg border border-border p-5">
          <h2 className="text-lg font-semibold">Signed graduation records</h2>
          {graduation.data.map((record) => (
            <dl key={record.id} className="space-y-2 text-sm break-words">
              <dt className="font-medium">Learning outcome</dt>
              <dd className="whitespace-pre-wrap">{record.learning_outcome}</dd>
              <dt className="font-medium">Handover completed</dt>
              <dd>
                <time dateTime={record.handover_completed_at}>
                  {record.handover_completed_at.slice(0, 10)}
                </time>
              </dd>
              {record.transcript_summary && (
                <>
                  <dt className="font-medium">Transcript summary</dt>
                  <dd className="whitespace-pre-wrap">
                    {record.transcript_summary}
                  </dd>
                </>
              )}
              <dt className="font-medium">Signed</dt>
              <dd>
                <time dateTime={record.signed_at}>
                  {record.signed_at.slice(0, 10)}
                </time>
              </dd>
            </dl>
          ))}
        </section>
      ) : null}
    </main>
  );
}
