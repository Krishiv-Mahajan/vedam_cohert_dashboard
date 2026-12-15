"use server";

import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity/queries/get-user-authorization";
import { getRepositoryClassificationHistory } from "../queries/get-repository-classifications";
import {
  deriveW05Permissions,
  flattenZodErrors,
  mapContributionDbError,
  repositoryClassificationHistoryInputSchema,
  type ActionResult,
  type RepositoryClassificationHistoryInput,
  type RepositoryClassificationHistoryPage,
} from "../types/issues";

/**
 * Loads a repository-scoped page of classification and revocation history for
 * W05 staff governance (`/work/repositories`).
 *
 * Security invariants:
 * - Authenticates caller via server-side Supabase user JWT.
 * - Verifies active W05 role grants (`technical_lead`, `verification_lead`,
 *   or `track_lead`) server-side.
 * - Executes strictly under caller RLS (zero service-role access).
 */
export async function getRepositoryClassificationHistoryAction(
  input: RepositoryClassificationHistoryInput,
): Promise<ActionResult<RepositoryClassificationHistoryPage>> {
  const parsed = repositoryClassificationHistoryInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      code: "validation_error",
      message: parsed.error.issues[0]?.message ?? "Invalid history request.",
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
        message: "You must be signed in to inspect repository history.",
      };
    }

    const auth = await getUserAuthorization(supabase, user.id);
    if (auth.error) {
      return {
        ok: false,
        code: "internal_error",
        message: "Unable to verify staff authorization. Please try again.",
      };
    }

    const permissions = deriveW05Permissions(auth.activeRoles);
    if (!permissions.canAccessW05) {
      return {
        ok: false,
        code: "forbidden",
        message:
          "Staff repository governance access is required to inspect classification history.",
      };
    }

    const { data, error } = await getRepositoryClassificationHistory(supabase, {
      repositoryId: parsed.data.repositoryId,
      limit: parsed.data.limit,
      offset: parsed.data.offset,
      beforeEffectivePeriod: parsed.data.beforeEffectivePeriod ?? null,
    });

    if (error || !data) {
      const mapped = mapContributionDbError(
        error ?? { message: "Failed to load classification history" },
      );
      return { ok: false, ...mapped };
    }

    return { ok: true, data };
  } catch {
    return {
      ok: false,
      code: "internal_error",
      message:
        "An unexpected error occurred while loading classification history.",
    };
  }
}
