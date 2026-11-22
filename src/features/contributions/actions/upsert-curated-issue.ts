"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  doesIssueUrlMatchRepository,
  flattenZodErrors,
  mapContributionDbError,
  upsertCuratedIssueInputSchema,
  type ActionResult,
  type UpsertCuratedIssueInput,
} from "../types/issues";

export interface UpsertCuratedIssueResultData {
  issueId: string;
}

/**
 * Creates or updates a curated issue on an already-registered repository
 * (F11 / W05).
 *
 * Security & integrity invariants:
 * - Enforced by RLS policy "curated issues: curators manage" (requires
 *   track_lead or technical_lead grant scoped to the issue's track, repository,
 *   or global scope).
 * - `repository_id` and `github_issue_number` are immutable after creation
 *   (enforced both server-side here and by `private.guard_curated_issue_identity()`).
 * - `htmlUrl` must be an HTTPS GitHub issue URL matching the selected
 *   repository's `full_name` and exact issue number.
 * - `curated_by` is stamped server-side from `auth.uid()` on creation.
 */
export async function upsertCuratedIssueAction(
  input: UpsertCuratedIssueInput,
): Promise<ActionResult<UpsertCuratedIssueResultData>> {
  const parsed = upsertCuratedIssueInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      code: "validation_error",
      message: parsed.error.issues[0]?.message ?? "Invalid issue details.",
      fieldErrors: flattenZodErrors(parsed.error),
    };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return {
        ok: false,
        code: "unauthorized",
        message: "You must be signed in to manage curated issues.",
      };
    }

    const nowIso = new Date().toISOString();

    if (parsed.data.id) {
      const { data: existing, error: fetchError } = await supabase
        .from("curated_issues")
        .select("id, repository_id, github_issue_number")
        .eq("id", parsed.data.id)
        .maybeSingle();

      if (fetchError) {
        const mapped = mapContributionDbError(fetchError);
        return { ok: false, ...mapped };
      }

      if (!existing) {
        return {
          ok: false,
          code: "not_found",
          message: "Curated issue not found.",
        };
      }

      if (parsed.data.repositoryId !== existing.repository_id) {
        return {
          ok: false,
          code: "validation_error",
          message:
            "Repository cannot be changed for an existing curated issue.",
          fieldErrors: {
            repositoryId: [
              "Repository association is immutable after curation.",
            ],
          },
        };
      }

      if (parsed.data.githubIssueNumber !== existing.github_issue_number) {
        return {
          ok: false,
          code: "validation_error",
          message:
            "GitHub issue number cannot be changed for an existing curated issue.",
          fieldErrors: {
            githubIssueNumber: ["Issue number is immutable after curation."],
          },
        };
      }

      const { data: repo, error: repoError } = await supabase
        .from("repositories")
        .select("id, full_name")
        .eq("id", existing.repository_id)
        .maybeSingle();

      if (repoError) {
        const mapped = mapContributionDbError(repoError);
        return { ok: false, ...mapped };
      }

      if (!repo) {
        return {
          ok: false,
          code: "not_found",
          message: "Parent repository for this curated issue was not found.",
        };
      }

      if (
        !doesIssueUrlMatchRepository(
          parsed.data.htmlUrl,
          repo.full_name,
          existing.github_issue_number,
        )
      ) {
        return {
          ok: false,
          code: "validation_error",
          message: `GitHub issue URL must match https://github.com/${repo.full_name}/issues/${existing.github_issue_number}.`,
          fieldErrors: {
            htmlUrl: [
              `URL must be https://github.com/${repo.full_name}/issues/${existing.github_issue_number}.`,
            ],
          },
        };
      }

      const { data, error: updateError } = await supabase
        .from("curated_issues")
        .update({
          title: parsed.data.title,
          html_url: parsed.data.htmlUrl,
          track_id: parsed.data.trackId ?? null,
          difficulty: parsed.data.difficulty ?? null,
          scope_notes: parsed.data.scopeNotes ?? null,
          setup_notes: parsed.data.setupNotes ?? null,
          acceptance_criteria: parsed.data.acceptanceCriteria ?? null,
          status: parsed.data.status,
          last_checked_at: nowIso,
        })
        .eq("id", parsed.data.id)
        .select("id")
        .maybeSingle();

      if (updateError) {
        const mapped = mapContributionDbError(updateError);
        return { ok: false, ...mapped };
      }

      if (!data) {
        return {
          ok: false,
          code: "forbidden",
          message:
            "Curated issue not found or you lack curator scope for its track or repository.",
        };
      }

      revalidatePath("/work/repositories");
      revalidatePath("/app/issues");

      return { ok: true, data: { issueId: data.id } };
    }

    const { data: repo, error: repoError } = await supabase
      .from("repositories")
      .select("id, full_name")
      .eq("id", parsed.data.repositoryId)
      .maybeSingle();

    if (repoError) {
      const mapped = mapContributionDbError(repoError);
      return { ok: false, ...mapped };
    }

    if (!repo) {
      return {
        ok: false,
        code: "validation_error",
        message: "Selected repository could not be found.",
        fieldErrors: {
          repositoryId: ["Select an existing registered repository."],
        },
      };
    }

    if (
      !doesIssueUrlMatchRepository(
        parsed.data.htmlUrl,
        repo.full_name,
        parsed.data.githubIssueNumber,
      )
    ) {
      return {
        ok: false,
        code: "validation_error",
        message: `GitHub issue URL must match https://github.com/${repo.full_name}/issues/${parsed.data.githubIssueNumber}.`,
        fieldErrors: {
          htmlUrl: [
            `URL must be https://github.com/${repo.full_name}/issues/${parsed.data.githubIssueNumber}.`,
          ],
        },
      };
    }

    const { data, error: insertError } = await supabase
      .from("curated_issues")
      .insert({
        repository_id: parsed.data.repositoryId,
        github_issue_number: parsed.data.githubIssueNumber,
        title: parsed.data.title,
        html_url: parsed.data.htmlUrl,
        track_id: parsed.data.trackId ?? null,
        difficulty: parsed.data.difficulty ?? null,
        scope_notes: parsed.data.scopeNotes ?? null,
        setup_notes: parsed.data.setupNotes ?? null,
        acceptance_criteria: parsed.data.acceptanceCriteria ?? null,
        status: parsed.data.status,
        curated_by: user.id,
        last_checked_at: nowIso,
      })
      .select("id")
      .single();

    if (insertError || !data) {
      const mapped = mapContributionDbError(
        insertError ?? { message: "Insert failed" },
      );
      return { ok: false, ...mapped };
    }

    revalidatePath("/work/repositories");
    revalidatePath("/app/issues");

    return { ok: true, data: { issueId: data.id } };
  } catch {
    return {
      ok: false,
      code: "internal_error",
      message: "An unexpected error occurred while saving the curated issue.",
    };
  }
}
