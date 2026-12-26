"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { SubmissionLink } from "../types/submissions";

export interface SaveMissionDraftInput {
  missionId: string;
  explanation: string;
  links: SubmissionLink[];
  testEvidence: string;
  includesPrivateRepository: boolean;
}

export interface SubmitMissionVersionInput {
  missionId: string;
  explanation: string;
  links: SubmissionLink[];
  testEvidence: string;
  includesPrivateRepository: boolean;
}

export async function saveMissionDraft(
  input: SaveMissionDraftInput,
): Promise<{ success: boolean; versionId?: string; error?: string }> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { success: false, error: "Authentication required" };
    }

    // 1. Resolve student active membership
    const { data: memberships, error: memErr } = await supabase
      .from("cohort_memberships")
      .select("id, cohort_id")
      .eq("user_id", user.id)
      .in("status", ["active", "paused"]);

    if (memErr || !memberships || memberships.length === 0) {
      return { success: false, error: "Active cohort membership required" };
    }

    const membership = memberships[0];

    // 2. Ensure a learning_submissions row exists for this mission
    const { data: existingSubmission, error: subErr } = await supabase
      .from("learning_submissions")
      .select("id, status, current_version_number")
      .eq("membership_id", membership.id)
      .eq("mission_id", input.missionId)
      .maybeSingle();

    if (subErr) {
      return { success: false, error: subErr.message };
    }

    let submissionId = existingSubmission?.id;

    if (!submissionId) {
      const { data: newSub, error: createSubErr } = await supabase
        .from("learning_submissions")
        .insert({
          membership_id: membership.id,
          mission_id: input.missionId,
          status: "draft",
        })
        .select("id")
        .single();

      if (createSubErr || !newSub) {
        return {
          success: false,
          error: createSubErr?.message || "Failed to initialize submission",
        };
      }
      submissionId = newSub.id;
    }

    // 3. Find if there is an existing draft version or if we need a new sequential version
    const { data: existingDraft } = await supabase
      .from("learning_submission_versions")
      .select("id, version_number")
      .eq("submission_id", submissionId)
      .eq("status", "draft")
      .maybeSingle();

    if (existingDraft) {
      // Update existing draft version
      const { error: updateErr } = await supabase
        .from("learning_submission_versions")
        .update({
          explanation: input.explanation,
          links: JSON.parse(JSON.stringify(input.links)),
          test_evidence: input.testEvidence,
          includes_private_repository: input.includesPrivateRepository,
        })
        .eq("id", existingDraft.id);

      if (updateErr) {
        return { success: false, error: updateErr.message };
      }

      revalidatePath(`/app/missions/${input.missionId}`);
      return { success: true, versionId: existingDraft.id };
    }

    // Determine next sequential version number
    const { data: latestVersionRow } = await supabase
      .from("learning_submission_versions")
      .select("version_number")
      .eq("submission_id", submissionId)
      .order("version_number", { ascending: false })
      .limit(1)
      .maybeSingle();

    const nextVersionNumber = (latestVersionRow?.version_number ?? 0) + 1;

    const { data: createdVersion, error: insertErr } = await supabase
      .from("learning_submission_versions")
      .insert({
        submission_id: submissionId,
        version_number: nextVersionNumber,
        status: "draft",
        explanation: input.explanation,
        links: JSON.parse(JSON.stringify(input.links)),
        test_evidence: input.testEvidence,
        includes_private_repository: input.includesPrivateRepository,
      })
      .select("id")
      .single();

    if (insertErr || !createdVersion) {
      return {
        success: false,
        error: insertErr?.message || "Failed to create draft version",
      };
    }

    revalidatePath(`/app/missions/${input.missionId}`);
    return { success: true, versionId: createdVersion.id };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal error";
    return { success: false, error: message };
  }
}

export async function submitMissionVersion(
  input: SubmitMissionVersionInput,
): Promise<{ success: boolean; versionNumber?: number; error?: string }> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { success: false, error: "Authentication required" };
    }

    // 1. Resolve student active membership
    const { data: memberships } = await supabase
      .from("cohort_memberships")
      .select("id, cohort_id")
      .eq("user_id", user.id)
      .in("status", ["active", "paused"]);

    if (!memberships || memberships.length === 0) {
      return { success: false, error: "Active cohort membership required" };
    }

    // 2. Fetch published mission version
    const { data: pubVersion, error: pubErr } = await supabase
      .from("mission_versions")
      .select("id")
      .eq("mission_id", input.missionId)
      .eq("status", "published")
      .single();

    if (pubErr || !pubVersion) {
      return {
        success: false,
        error: "The mission has no published version to submit against",
      };
    }

    // First save/ensure draft exists
    const saveResult = await saveMissionDraft(input);
    if (!saveResult.success || !saveResult.versionId) {
      return { success: false, error: saveResult.error };
    }

    // 3. Mark the draft version as submitted (triggers private.guard_submission_version())
    const { data: updatedVersion, error: submitErr } = await supabase
      .from("learning_submission_versions")
      .update({
        status: "submitted",
        mission_version_id: pubVersion.id,
        submitted_at: new Date().toISOString(),
      })
      .eq("id", saveResult.versionId)
      .select("version_number")
      .single();

    if (submitErr || !updatedVersion) {
      return {
        success: false,
        error: submitErr?.message || "Failed to finalize submission",
      };
    }

    revalidatePath(`/app/missions/${input.missionId}`);
    revalidatePath("/app");
    revalidatePath("/app/roadmap");
    return { success: true, versionNumber: updatedVersion.version_number };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal error";
    return { success: false, error: message };
  }
}
