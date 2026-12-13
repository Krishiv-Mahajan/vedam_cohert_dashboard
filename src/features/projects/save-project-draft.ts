"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const projectUrl = z
  .string()
  .trim()
  .max(2048)
  .refine(
    (url) =>
      !url ||
      (/^https?:\/\/[a-z0-9][a-z0-9.-]*(?::\d+)?(?:[/?#][^\s\x00-\x1f\x7f]*)?$/i.test(
        url,
      ) &&
        URL.canParse(url)),
    "Enter a valid HTTP or HTTPS address.",
  );

const draftSchema = z.object({
  id: z.uuid(),
  cohortId: z.uuid(),
  name: z.string().trim().min(1).max(200),
  route: z.enum(["builder", "upstream"]),
  purpose: z.string().trim().max(4000),
  repositoryName: z
    .string()
    .trim()
    .max(140)
    .refine(
      (name) => !name || /^[a-z0-9][a-z0-9-]*\/[a-z0-9_.-]+$/i.test(name),
    ),
  license: z.string().trim().max(100),
  workingExampleUrl: projectUrl,
  contributorDocsUrl: projectUrl,
  expectedUpdatedAt: z.union([z.literal(""), z.iso.datetime({ offset: true })]),
});

export async function saveProjectDraft(
  _previous: string,
  form: FormData,
): Promise<string> {
  const db = await createClient();
  const {
    data: { user },
    error: authError,
  } = await db.auth.getUser();

  if (authError || !user) {
    return "Sign in again to save your draft.";
  }

  const parsed = draftSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];
    if (field === "repositoryName") {
      return "Enter a registered GitHub repository in owner/name format.";
    }
    return field === "workingExampleUrl" || field === "contributorDocsUrl"
      ? "Enter a valid HTTP or HTTPS address for each link you provide."
      : "Check the draft fields and try again.";
  }

  const draft = parsed.data;
  const { data: id, error } = await db.rpc("save_project_draft", {
    p_id: draft.id,
    p_cohort_id: draft.cohortId,
    p_name: draft.name,
    p_route: draft.route,
    p_purpose: draft.purpose,
    p_repository_name: draft.repositoryName,
    p_license: draft.license,
    p_working_example_url: draft.workingExampleUrl,
    p_contributor_docs_url: draft.contributorDocsUrl,
    ...(draft.expectedUpdatedAt
      ? { p_expected_updated_at: draft.expectedUpdatedAt }
      : {}),
  });

  if (error?.code === "P2301") {
    return "This draft has changed. Keep a copy of your edits and reopen the draft before saving.";
  }
  if (error?.code === "P2302") {
    return "This repository is unavailable. Use the exact name of an active registered repository.";
  }
  if (error?.code === "42501") {
    return "This draft or cohort is unavailable.";
  }
  if (error?.code === "23505") {
    return "This name is unavailable. Choose a different project name.";
  }
  if (error || !id) {
    return "The draft could not be saved. Try again.";
  }

  revalidatePath("/app/projects");
  redirect(`/app/projects?draft=${id}&saved=1`);
}
