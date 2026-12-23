import { redirect } from "next/navigation";
import { getUserAuthorization } from "@/features/identity";
import { createClient } from "@/lib/supabase/server";
import { ProjectEvidence } from "./project-evidence";
import { ProjectLifecycleForm } from "./project-lifecycle-form";
import { canAccessProjectVerification } from "./project-verification-access";

export async function ProjectVerificationPage() {
  const db = await createClient();
  const {
    data: { user },
    error: authError,
  } = await db.auth.getUser();
  if (authError || !user) {
    redirect("/login?returnTo=/work/projects");
  }

  const auth = await getUserAuthorization(db, user.id);
  if (!canAccessProjectVerification(auth)) {
    redirect("/access-denied");
  }

  const { data: queue, error } = await db.rpc("get_project_review_queue");
  const pendingIds =
    queue
      ?.filter((project) => project.status === "verification_requested")
      .map(({ id }) => id) ?? [];
  const reviews = pendingIds.length
    ? await db
        .from("project_reviews")
        .select("project_id,verification_round,notes")
        .in("project_id", pendingIds)
        .eq("decision", "verify")
        .order("created_at")
    : null;

  return (
    <main className="mx-auto max-w-5xl space-y-5 px-4 py-8 sm:px-6">
      <h1 className="font-heading text-2xl font-bold">Project verification</h1>
      {(error || reviews?.error) && (
        <p role="alert">
          Project verification could not be loaded. Reload to try again.
        </p>
      )}
      {queue?.length === 0 && (
        <p>
          No projects are awaiting verification or verified in your review
          scope. Incubating drafts stay private until a student lists the
          project (Day 91+) and requests independent verification.
        </p>
      )}
      {queue?.map((project) => (
        <section
          key={project.id}
          className="space-y-4 rounded-lg border border-border p-5"
          aria-label={project.name}
        >
          <h2 className="text-lg font-semibold">{project.name}</h2>
          <ProjectEvidence
            project={project}
            repository={project.repository_name}
          />
          {project.status === "verification_requested" ? (
            <>
              {reviews?.data
                ?.filter(
                  (review) =>
                    review.project_id === project.id &&
                    review.verification_round === project.verification_round,
                )
                .map((review, index) => (
                  <p
                    className="text-sm break-words whitespace-pre-wrap"
                    key={index}
                  >
                    <strong>Technical recommendation</strong> {review.notes}
                  </p>
                ))}
              {project.can_review && (
                <ProjectLifecycleForm
                  action="review"
                  projectId={project.id}
                  round={project.verification_round}
                />
              )}
              {project.can_verify && reviews?.data && (
                <ProjectLifecycleForm
                  action="approve"
                  projectId={project.id}
                  round={project.verification_round}
                />
              )}
              {!project.can_verify && !project.can_review && (
                <p className="text-sm text-muted-foreground">
                  Waiting for an independent technical review or approval.
                </p>
              )}
            </>
          ) : (
            <>
              <p className="text-sm">
                Verification active since{" "}
                <time dateTime={project.verified_at ?? undefined}>
                  {project.verified_at
                    ? new Date(project.verified_at).toISOString().slice(0, 10)
                    : "date unavailable"}
                </time>
              </p>
              <ProjectLifecycleForm
                action="revoke"
                projectId={project.id}
                version={project.updated_at}
              />
            </>
          )}
        </section>
      ))}
    </main>
  );
}
