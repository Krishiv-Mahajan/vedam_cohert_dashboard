"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { createClient } from "@/lib/supabase/server";

const submissionSchema = z.strictObject({
  applicationId: z.uuid(),
  policyVersionId: z.uuid(),
  expectedUpdatedAt: z.iso.datetime({ offset: true }),
  consentAccepted: z.literal(true),
});

export async function submitApplication(input: unknown) {
  const submission = submissionSchema.safeParse(input);
  if (!submission.success) {
    return {
      error:
        "Save your draft and acknowledge the consent terms before submitting.",
    };
  }

  const supabase = await createClient();
  const { data: auth, error: authError } = await supabase.auth.getClaims();
  if (authError || !auth?.claims.sub) {
    return { error: "Sign in again to submit your application." };
  }

  const { applicationId, policyVersionId, expectedUpdatedAt, consentAccepted } =
    submission.data;
  const { error } = await supabase.rpc("submit_application", {
    p_application_id: applicationId,
    p_policy_version_id: policyVersionId,
    p_expected_updated_at: expectedUpdatedAt,
    p_consent_accepted: consentAccepted,
  });

  if (error) {
    if (
      error.code === "55000" ||
      error.message === "Institution name is required"
    ) {
      return { error: error.message };
    }
    if (error.code === "42501") {
      return {
        error: "This application is unavailable or ineligible for submission.",
      };
    }
    return { error: "We couldn’t submit your application. Try again." };
  }

  revalidatePath("/apply");
  return { error: null };
}
