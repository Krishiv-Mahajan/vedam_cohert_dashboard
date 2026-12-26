"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { resolveActiveConsentPolicy } from "@/features/portfolio/queries/get-my-portfolio";
import {
  draftRecognitionPeriodSchema,
  periodActionSchema,
  recognitionConsentSchema,
} from "../types/recognition";

const RECOGNITION_PATH = "/app/recognition";

function back(message: string): never {
  redirect(`${RECOGNITION_PATH}?notice=${encodeURIComponent(message)}`);
}

function revalidateRecognitionSurfaces() {
  revalidateTag("public-content", { expire: 0 });
  revalidatePath(RECOGNITION_PATH);
  revalidatePath("/showcase");
  revalidatePath("/");
}

async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?returnTo=/app/recognition");
  }

  return { supabase, userId: user.id };
}

export async function updateRecognitionConsentAction(formData: FormData) {
  const { supabase, userId } = await requireUser();

  const parsed = recognitionConsentSchema.safeParse({
    consent: String(formData.get("consent") ?? ""),
  });

  if (!parsed.success) {
    back("Could not update your recognition preference.");
  }

  const optingIn = parsed.data.consent === "true";

  if (!optingIn) {
    const { error } = await supabase.from("recognition_preferences").upsert(
      {
        user_id: userId,
        public_identity_consent: false,
      },
      { onConflict: "user_id" },
    );

    if (error) {
      back("Could not update your privacy preference right now.");
    }

    revalidateRecognitionSurfaces();
    back(
      "You are opted out of public recognition identity. Your name is hidden on recognition boards.",
    );
  }

  const consentPolicy = await resolveActiveConsentPolicy(supabase);
  if (!consentPolicy.available || !consentPolicy.policyVersionId) {
    back(
      consentPolicy.reason ??
        "Public identity consent opens once the consent policy is approved.",
    );
  }

  const { error } = await supabase.from("recognition_preferences").upsert(
    {
      user_id: userId,
      public_identity_consent: true,
      consent_policy_version_id: consentPolicy.policyVersionId,
      consented_at: new Date().toISOString(),
    },
    { onConflict: "user_id" },
  );

  if (error) {
    if (error.message.includes("D07")) {
      back(
        "Public identity consent opens once Governance resolves decision D07.",
      );
    }
    back("Could not save your public identity consent right now.");
  }

  revalidateRecognitionSurfaces();
  back(
    "Public identity consent saved. Your display name can appear on published recognition boards.",
  );
}

export async function draftRecognitionPeriodAction(formData: FormData) {
  const { supabase } = await requireUser();

  const parsed = draftRecognitionPeriodSchema.safeParse({
    name: String(formData.get("name") ?? ""),
    audience: String(formData.get("audience") ?? ""),
    cohortId: String(formData.get("cohortId") ?? ""),
    startsAt: String(formData.get("startsAt") ?? ""),
    endsAt: String(formData.get("endsAt") ?? ""),
  });

  if (!parsed.success) {
    back(
      parsed.error.issues[0]?.message ?? "Check the recognition period fields.",
    );
  }

  const { error } = await supabase.rpc("draft_recognition_period", {
    p_name: parsed.data.name,
    p_audience: parsed.data.audience,
    p_starts_at: new Date(parsed.data.startsAt).toISOString(),
    p_ends_at: new Date(parsed.data.endsAt).toISOString(),
    p_cohort_id:
      parsed.data.cohortId && parsed.data.cohortId.length > 0
        ? parsed.data.cohortId
        : undefined,
  });

  if (error) {
    back(error.message || "Could not draft that recognition period.");
  }

  revalidateRecognitionSurfaces();
  back(
    "Recognition period drafted. Another authorized publisher or governance reviewer must approve it before publishing.",
  );
}

export async function approveRecognitionPeriodAction(formData: FormData) {
  const { supabase } = await requireUser();

  const parsed = periodActionSchema.safeParse({
    periodId: String(formData.get("periodId") ?? ""),
  });

  if (!parsed.success) {
    back("Recognition period not found.");
  }

  const { error } = await supabase.rpc("approve_recognition_period", {
    p_period_id: parsed.data.periodId,
  });

  if (error) {
    back(error.message || "Could not approve that recognition period.");
  }

  revalidateRecognitionSurfaces();
  back("Recognition period approved. It can now be published.");
}

export async function publishRecognitionPeriodAction(formData: FormData) {
  const { supabase } = await requireUser();

  const parsed = periodActionSchema.safeParse({
    periodId: String(formData.get("periodId") ?? ""),
  });

  if (!parsed.success) {
    back("Recognition period not found.");
  }

  const { error } = await supabase.rpc("publish_recognition_period", {
    p_period_id: parsed.data.periodId,
  });

  if (error) {
    back(error.message || "Could not publish that recognition period.");
  }

  revalidateRecognitionSurfaces();
  back("Recognition period published.");
}

export async function withdrawRecognitionPeriodAction(formData: FormData) {
  const { supabase } = await requireUser();

  const parsed = periodActionSchema.safeParse({
    periodId: String(formData.get("periodId") ?? ""),
    reason: String(formData.get("reason") ?? ""),
  });

  if (!parsed.success) {
    back("Recognition period not found.");
  }

  const { error } = await supabase.rpc("withdraw_recognition_period", {
    p_period_id: parsed.data.periodId,
    p_reason: parsed.data.reason || undefined,
  });

  if (error) {
    back(error.message || "Could not withdraw that recognition period.");
  }

  revalidateRecognitionSurfaces();
  back("Recognition period withdrawn from public and member boards.");
}
