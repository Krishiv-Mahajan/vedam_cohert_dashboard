"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export interface RecognitionConsentResult {
  ok: boolean;
  publicIdentityConsent: boolean;
  consentedAt: string | null;
  message: string;
}

/**
 * Updates the caller's public recognition consent preference in
 * `public.recognition_preferences` (F26).
 *
 * Enabling consent requires an active approved `consent` policy version and
 * resolved decision D07 (enforced by database trigger `recognition_preferences_guard`).
 */
export async function updateRecognitionConsent(
  consent: boolean,
): Promise<RecognitionConsentResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      ok: false,
      publicIdentityConsent: false,
      consentedAt: null,
      message: "Sign in to update your recognition preference.",
    };
  }

  if (consent) {
    const { data: consentPolicy, error: policyError } = await supabase
      .from("policy_versions")
      .select("id, policies!inner ( key )")
      .eq("status", "approved")
      .eq("policies.key", "consent")
      .order("effective_from", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (policyError || !consentPolicy) {
      return {
        ok: false,
        publicIdentityConsent: false,
        consentedAt: null,
        message: "No approved consent policy is active yet.",
      };
    }

    const nowIso = new Date().toISOString();
    const { data: saved, error } = await supabase
      .from("recognition_preferences")
      .upsert(
        {
          user_id: user.id,
          public_identity_consent: true,
          consent_policy_version_id: consentPolicy.id,
          consented_at: nowIso,
        },
        { onConflict: "user_id" },
      )
      .select("public_identity_consent, consented_at")
      .single();

    if (error) {
      const msg = error.message.includes("D07")
        ? "Public recognition consent is blocked until policy decision D07 is resolved."
        : "Could not save your recognition consent right now.";
      return {
        ok: false,
        publicIdentityConsent: false,
        consentedAt: null,
        message: msg,
      };
    }

    revalidatePath("/app/recognition");
    revalidatePath("/showcase");

    return {
      ok: true,
      publicIdentityConsent: Boolean(saved?.public_identity_consent),
      consentedAt: saved?.consented_at ?? nowIso,
      message:
        "Public recognition consent enabled. Your name can appear on published recognition boards and the Hall of Fame.",
    };
  }

  const { error } = await supabase.from("recognition_preferences").upsert(
    {
      user_id: user.id,
      public_identity_consent: false,
    },
    { onConflict: "user_id" },
  );

  if (error) {
    return {
      ok: false,
      publicIdentityConsent: true,
      consentedAt: null,
      message: "Could not withdraw your recognition consent right now.",
    };
  }

  revalidatePath("/app/recognition");
  revalidatePath("/showcase");

  return {
    ok: true,
    publicIdentityConsent: false,
    consentedAt: null,
    message:
      "Public recognition consent withdrawn. Your name will be masked on public recognition boards.",
  };
}
