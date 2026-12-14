import Link from "next/link";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import {
  rubricKinds,
  textList,
  type AssessmentQuery,
} from "./assessment-fields";
import { EvidenceForm } from "./assessment-forms";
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
  const [catalogue, selected] = await Promise.all([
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
  ]);
  const rubric = selected?.data;
  const membership = rubric
    ? memberships.data?.find(({ cohort_id }) => cohort_id === rubric.cohort_id)
    : undefined;
  const result =
    rubric && membership
      ? await db
          .from("assessment_submissions")
          .select("*")
          .eq("membership_id", membership.id)
          .eq("definition_id", rubric.id)
          .order("attempt_number", { ascending: false })
          .limit(1)
          .maybeSingle()
      : null;
  const attempt = result?.data ?? undefined;
  const canWrite =
    membership &&
    (membership.status === "active" || membership.status === "paused") &&
    (!attempt ||
      (attempt.attempt_number === 1 &&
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
                      <p className="text-sm capitalize">{attempt.status}</p>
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
                    {canWrite && (
                      <EvidenceForm
                        key={`${rubric.id}:${attempt?.updated_at ?? ""}`}
                        definitionId={rubric.id}
                        membershipId={membership.id}
                        attempt={attempt}
                      />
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
    </main>
  );
}
