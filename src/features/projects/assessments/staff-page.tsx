import Link from "next/link";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getUserAuthorization } from "@/features/identity";
import { createClient } from "@/lib/supabase/server";
import {
  rubricKinds,
  textList,
  type AssessmentQuery,
} from "./assessment-fields";
import { RubricForm } from "./assessment-forms";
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

  const query = db.from("cohorts").select("id,name").order("name");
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
  const submissions =
    rubric && rubric.status !== "draft"
      ? await db
          .from("assessment_submissions")
          .select(
            "id,attempt_number,status,evidence,links,submitted_at,membership:cohort_memberships!assessment_submissions_membership_id_fkey(profile:profiles!cohort_memberships_user_id_fkey(display_name))",
          )
          .eq("definition_id", rubric.id)
          .not("submitted_at", "is", null)
          .in("status", ["submitted", "evaluated", "withdrawn"])
          .order("submitted_at", { ascending: false })
          .order("id")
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
                      No submitted evidence is available.
                    </p>
                  )}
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
