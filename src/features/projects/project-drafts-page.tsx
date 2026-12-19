import Link from "next/link";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { ProjectDraftForm } from "./project-draft-form";
import { ProjectEvidence } from "./project-evidence";
import { ProjectLifecycleForm } from "./project-lifecycle-form";

const fields =
  "id,cohort_id,name,route,purpose,license,working_example_url,contributor_docs_url,updated_at,status,verified_at,revoked_at,repository:repositories!projects_repository_id_fkey(full_name)" as const;
const discoverable = ["listed", "verification_requested", "verified"] as const;
const statusLabels = {
  incubating: "In incubation",
  listed: "Listed",
  verification_requested: "Verification requested",
  verified: "Verified",
  revoked: "Verification revoked",
  archived: "Archived",
};

export async function ProjectDraftsPage({
  searchParams,
}: {
  searchParams: Promise<{
    draft?: string | string[];
    saved?: string | string[];
  }>;
}) {
  const db = await createClient();
  const {
    data: { user },
    error: authError,
  } = await db.auth.getUser();

  if (authError || !user) {
    redirect("/login?returnTo=/app/projects");
  }

  const [params, memberships] = await Promise.all([
    searchParams,
    db
      .from("cohort_memberships")
      .select("cohort:cohorts!cohort_memberships_cohort_id_fkey(id,name)")
      .eq("user_id", user.id)
      .in("status", ["active", "paused", "graduated"]),
  ]);

  if (memberships.error) {
    return (
      <ProjectMessage text="Cohorts could not be loaded. Reload the page to try again." />
    );
  }
  const cohorts = memberships.data.flatMap(({ cohort }) =>
    cohort ? [cohort] : [],
  );
  const cohortIds = cohorts.map(({ id }) => id);
  const selectedId = z.uuid().safeParse(params.draft);

  const [owned, community, listed] = await Promise.all([
    cohortIds.length
      ? db
          .from("project_members")
          .select(
            `project:projects!project_members_project_id_fkey!inner(${fields})` as const,
          )
          .eq("user_id", user.id)
          .eq("role", "owner")
          .is("left_at", null)
          .in("project.cohort_id", cohortIds)
      : null,
    cohortIds.length
      ? db
          .from("projects")
          .select("id,name,status")
          .in("cohort_id", cohortIds)
          .in("status", discoverable)
          .order("listed_at", { ascending: false })
          .order("id")
          .limit(30)
      : null,
    cohortIds.length && selectedId.success
      ? db
          .from("projects")
          .select(fields)
          .in("cohort_id", cohortIds)
          .in("status", discoverable)
          .eq("id", selectedId.data)
          .maybeSingle()
      : null,
  ]);

  if (owned?.error || listed?.error) {
    return (
      <ProjectMessage text="Projects could not be loaded. Reload the page to try again." />
    );
  }

  const projects = (owned?.data ?? [])
    .map(({ project }) => project)
    .sort((a, b) => a.name.localeCompare(b.name));
  const ownerProject = selectedId.success
    ? projects.find(({ id }) => id === selectedId.data)
    : undefined;
  const project = ownerProject ?? listed?.data;
  const draft =
    ownerProject?.status === "incubating" ? ownerProject : undefined;
  const [day, reviews] = await Promise.all([
    draft
      ? db.rpc("cohort_programme_day", { p_cohort_id: draft.cohort_id })
      : null,
    ownerProject
      ? db
          .from("project_reviews")
          .select("id,decision,notes")
          .eq("project_id", ownerProject.id)
          .order("created_at", { ascending: false })
          .limit(10)
      : null,
  ]);

  const unavailable = params.draft !== undefined && !project;
  const formId = draft?.id ?? globalThis.crypto.randomUUID();

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <h1 className="font-heading text-2xl font-bold">Projects</h1>
      <div className="mt-6 grid items-start gap-6 md:grid-cols-[1fr_2fr]">
        <aside className="space-y-4">
          {!!cohorts.length && (
            <section
              className="rounded-lg border border-border p-5"
              aria-labelledby="your-projects"
            >
              <h2 id="your-projects" className="font-semibold">
                Your projects
              </h2>
              <Link
                className="mt-3 inline-block text-primary underline"
                href="/app/projects"
              >
                New project draft
              </Link>
              {projects.length ? (
                <ul className="mt-4 space-y-2">
                  {projects.map((item) => (
                    <li key={item.id}>
                      <Link
                        className="text-primary underline"
                        href={`/app/projects?draft=${item.id}`}
                        aria-current={
                          project?.id === item.id ? "page" : undefined
                        }
                      >
                        {item.name}
                      </Link>
                      <p className="text-sm text-muted-foreground">
                        {statusLabels[item.status]}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-4 text-sm text-muted-foreground">
                  You have no project drafts yet.
                </p>
              )}
            </section>
          )}
          <section
            className="rounded-lg border border-border p-5"
            aria-labelledby="listed-projects"
          >
            <h2 id="listed-projects" className="font-semibold">
              Recently listed projects
            </h2>
            {community?.error ? (
              <p role="alert" className="mt-3 text-sm">
                The project listing could not be loaded.
              </p>
            ) : community?.data?.length ? (
              <ul className="mt-3 space-y-2">
                {community.data.map((item) => (
                  <li key={item.id}>
                    <Link
                      className="text-primary underline"
                      href={`/app/projects?draft=${item.id}`}
                    >
                      {item.name}
                    </Link>
                    <p className="text-sm text-muted-foreground">
                      {statusLabels[item.status]}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-muted-foreground">
                No listed projects yet.
              </p>
            )}
          </section>
        </aside>
        <section
          className="rounded-lg border border-border p-5"
          aria-labelledby="project-editor"
        >
          <h2 id="project-editor" className="mb-4 font-semibold">
            {draft
              ? "Edit project draft"
              : (project?.name ??
                (unavailable ? "Project details" : "New project draft"))}
          </h2>
          {unavailable ? (
            <p role="status" className="text-sm text-muted-foreground">
              This draft is unavailable.
            </p>
          ) : project && !draft ? (
            <>
              <p className="text-sm font-medium">
                {statusLabels[project.status]}
              </p>
              {project.revoked_at && (
                <p className="text-sm">
                  Revoked on{" "}
                  <time dateTime={project.revoked_at}>
                    {project.revoked_at.slice(0, 10)} UTC
                  </time>
                </p>
              )}
              {project.verified_at && !project.revoked_at && (
                <p className="text-sm">
                  Effective from{" "}
                  <time dateTime={project.verified_at}>
                    {project.verified_at.slice(0, 10)} UTC
                  </time>
                </p>
              )}
              <ProjectEvidence
                project={project}
                repository={project.repository?.full_name ?? null}
              />
              {ownerProject && (
                <div className="space-y-4">
                  {ownerProject.status === "listed" && (
                    <ProjectLifecycleForm
                      action="request"
                      projectId={ownerProject.id}
                      version={ownerProject.updated_at}
                    />
                  )}
                  {(ownerProject.status === "listed" ||
                    ownerProject.status === "verification_requested") && (
                    <ProjectLifecycleForm
                      action="withdraw"
                      projectId={ownerProject.id}
                      version={ownerProject.updated_at}
                    />
                  )}
                </div>
              )}
            </>
          ) : cohorts.length ? (
            <>
              {draft && params.saved === "1" && (
                <p className="mb-4 text-sm" role="status">
                  Draft saved.
                </p>
              )}
              <ProjectDraftForm
                key={draft ? `${draft.id}:${draft.updated_at}` : "new"}
                id={formId}
                draft={draft}
                cohorts={cohorts}
              />
              {draft && (
                <div className="mt-5 border-t border-border pt-4">
                  {(day?.data ?? 0) >= 91 ? (
                    <ProjectLifecycleForm
                      action="list"
                      projectId={draft.id}
                      version={draft.updated_at}
                    />
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      {day?.error
                        ? "Could not confirm the cohort programme day."
                        : "Listing opens on programme day 91."}
                    </p>
                  )}
                </div>
              )}
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              A cohort membership is required to create project drafts.
            </p>
          )}
          {reviews?.error && (
            <p role="alert" className="mt-4 text-sm">
              Review history could not be loaded.
            </p>
          )}
          {!!reviews?.data?.length && (
            <section
              className="mt-5 space-y-2 border-t border-border pt-4"
              aria-label="Review history"
            >
              <h3 className="font-medium">Review history</h3>
              {reviews.data.map((review) => (
                <p
                  key={review.id}
                  className="text-sm break-words whitespace-pre-wrap"
                >
                  <strong>
                    {review.decision === "verify"
                      ? "Recommended"
                      : review.decision === "decline"
                        ? "Declined"
                        : "Changes requested"}
                  </strong>{" "}
                  {review.notes}
                </p>
              ))}
            </section>
          )}
        </section>
      </div>
    </main>
  );
}

function ProjectMessage({ text }: { text: string }) {
  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <h1 className="font-heading text-2xl font-bold">Projects</h1>
      <p className="mt-4 text-sm text-muted-foreground" role="status">
        {text}
      </p>
    </main>
  );
}
