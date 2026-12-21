"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  classifyRepositoryInputSchema,
  flattenZodErrors,
  mapContributionDbError,
  type ActionResult,
  type ClassifyRepositoryInput,
} from "../types/issues";

export interface ClassifyRepositoryResultData {
  classificationId: string;
}

/**
 * Reclassifies an already-registered repository via public.classify_repository
 * (F11 / W05).
 *
 * Security invariants:
 * - Actor derived strictly from auth.uid() inside the SECURITY DEFINER RPC.
 * - Requires global or repository-scoped technical_lead / verification_lead grant.
 * - Non-retroactive effective period enforced by repository_classifications_guard.
 * - Audit trail automatically recorded by private.apply_repository_classification.
 */
export async function classifyRepositoryAction(
  input: ClassifyRepositoryInput,
): Promise<ActionResult<ClassifyRepositoryResultData>> {
  const parsed = classifyRepositoryInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      code: "validation_error",
      message:
        parsed.error.issues[0]?.message ?? "Invalid classification details.",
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
        message: "You must be signed in to classify repositories.",
      };
    }

    const { data: classificationId, error: rpcError } = await supabase.rpc(
      "classify_repository",
      {
        p_repository_id: parsed.data.repositoryId,
        p_category: parsed.data.category,
        p_reason: parsed.data.reason,
        p_effective_from: parsed.data.effectiveFrom ?? undefined,
        p_policy_version_id: parsed.data.policyVersionId ?? undefined,
      },
    );

    if (rpcError || !classificationId) {
      const mapped = mapContributionDbError(
        rpcError ?? { message: "Classification RPC returned no identifier" },
      );
      return { ok: false, ...mapped };
    }

    revalidatePath("/work/repositories");
    revalidatePath("/app/issues");

    return {
      ok: true,
      data: { classificationId },
    };
  } catch {
    return {
      ok: false,
      code: "internal_error",
      message:
        "An unexpected error occurred while updating repository eligibility.",
    };
  }
}
