"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const projectId = z.uuid();
const version = z.iso.datetime({ offset: true });
const round = z
  .string()
  .regex(/^\d+$/)
  .transform(Number)
  .pipe(z.number().int().min(0).max(2147483647));
const reason = (max: number) => z.string().trim().min(1).max(max);
const input = z.discriminatedUnion("action", [
  z.object({
    action: z.enum(["list", "request", "withdraw"]),
    projectId,
    version,
  }),
  z.object({
    action: z.literal("review"),
    projectId,
    round,
    decision: z.enum(["verify", "request_changes", "decline"]),
    reason: reason(10000),
    repositoryConfirmed: z.literal("on").optional(),
  }),
  z.object({
    action: z.literal("approve"),
    projectId,
    round,
    reason: reason(2000),
  }),
  z.object({
    action: z.literal("revoke"),
    projectId,
    version,
    reason: reason(2000),
  }),
]);

const errors: Record<string, string> = {
  "42501": "This project or action is unavailable.",
  P2301: "This project has changed. Reload it before trying again.",
  P2303:
    "Listing opens on programme day 91 using the approved cohort calendar.",
  P2304:
    "Add a purpose, license, working example, contributor documentation, and an active registered repository before continuing.",
  P2305:
    "Approval requires a current recommendation from a different, independent technical lead.",
  P2306: "You already recorded a technical review for this round.",
  P2307:
    "The repository already has a verification or its eligibility state has changed.",
  P2308:
    "Confirm the project repository association before recommending verification.",
};

export async function submitProjectLifecycle(
  _previous: string,
  form: FormData,
): Promise<string> {
  const parsed = input.safeParse(Object.fromEntries(form));
  if (!parsed.success) {
    return "Check the required fields and try again.";
  }
  const db = await createClient();
  const {
    data: { user },
    error: authError,
  } = await db.auth.getUser();
  if (authError || !user) {
    return "Sign in again to continue.";
  }

  const value = parsed.data;
  const project = { p_project_id: value.projectId };
  const result =
    value.action === "review"
      ? await db.rpc("review_project", {
          ...project,
          p_decision: value.decision,
          p_expected_round: value.round,
          p_notes: value.reason,
          p_repository_confirmed: value.repositoryConfirmed === "on",
        })
      : value.action === "approve"
        ? await db.rpc("approve_project_verification", {
            ...project,
            p_expected_round: value.round,
            p_reason: value.reason,
          })
        : value.action === "revoke"
          ? await db.rpc("revoke_project", {
              ...project,
              p_expected_updated_at: value.version,
              p_reason: value.reason,
            })
          : await db.rpc("transition_project", {
              ...project,
              p_action: value.action,
              p_expected_updated_at: value.version,
            });

  if (result.error || !result.data) {
    return (
      errors[result.error?.code ?? ""] ??
      "The action could not be saved. Try again."
    );
  }

  revalidatePath("/app/projects");
  revalidatePath("/work/projects");
  if (value.action === "approve" || value.action === "revoke") {
    // F11's governance workspace and learner issue bank both use repository eligibility.
    revalidatePath("/work/repositories");
    revalidatePath("/app/issues");
  }
  if (
    value.action === "review" ||
    value.action === "approve" ||
    value.action === "revoke"
  ) {
    redirect("/work/projects");
  }
  redirect(`/app/projects?draft=${value.projectId}`);
}
