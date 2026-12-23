"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import { canAccessContentPublishing } from "@/features/administration/utils/admin-authorization";
import type {
  DraftContentInput,
  PublishContentVersionInput,
  WithdrawContentInput,
} from "./types/content-publishing";

export interface ActionResult<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}

/**
 * Server Action: Draft new content item or draft a new version of existing content.
 *
 * Rules:
 * 1. Enforces canAccessContentPublishing (community_publisher, governance, platform_admin).
 * 2. Every object has an explicit audience ('public', 'cohort', or 'internal').
 * 3. If audience = 'cohort', cohort_id must be provided.
 * 4. Drafts are set to status = 'draft' and version status = 'draft'.
 */
export async function draftContentAction(
  input: DraftContentInput,
): Promise<ActionResult<{ itemId: string; versionId: string }>> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { success: false, error: "Authentication required." };
    }

    const auth = await getUserAuthorization(supabase, user.id);
    if (!auth.isAuthorized || !canAccessContentPublishing(auth)) {
      return {
        success: false,
        error: "Unauthorized: Community Publisher or Governance role required.",
      };
    }

    if (!input.title.trim()) {
      return { success: false, error: "Content title is required." };
    }

    if (input.audience === "cohort" && !input.cohortId) {
      return {
        success: false,
        error: "Cohort selection is required for cohort-scoped content.",
      };
    }

    let itemId = input.itemId;

    // 1. Create content_item if this is a brand new item
    if (!itemId) {
      const rawInputSlug = (input.slug?.trim() || input.title.trim())
        .toLowerCase()
        .replace(/[^a-z0-9/-]+/g, "-")
        .replace(/^[^a-z0-9]+/, "")
        .replace(/[^a-z0-9]+$/, "");

      // PostgreSQL check constraint: slug ~ '^[a-z0-9][a-z0-9/-]{1,200}$'
      // Requires at least 2 characters, starting with [a-z0-9]
      let slug = rawInputSlug.slice(0, 200);
      if (slug.length < 2) {
        slug = `${slug || "draft"}-${Math.floor(10 + Math.random() * 90)}`;
      }

      if (!/^[a-z0-9][a-z0-9/-]{1,200}$/.test(slug)) {
        return {
          success: false,
          error:
            "Invalid slug format. Must be at least 2 characters, starting with a letter or digit, containing only lowercase letters, digits, dashes, or slashes.",
        };
      }

      const { data: newItem, error: itemErr } = await supabase
        .from("content_items")
        .insert({
          slug,
          kind: input.kind,
          audience: input.audience,
          cohort_id: input.audience === "cohort" ? input.cohortId : null,
          owner_id: user.id,
          status: "draft",
        })
        .select("id, slug")
        .single();

      if (itemErr || !newItem) {
        return {
          success: false,
          error: itemErr?.message || "Failed to create content item.",
        };
      }

      itemId = newItem.id;
    } else {
      // If updating an existing item (drafting a revision with updated metadata)
      const { error: updateItemErr } = await supabase
        .from("content_items")
        .update({
          kind: input.kind,
          audience: input.audience,
          cohort_id: input.audience === "cohort" ? input.cohortId : null,
          status: "draft",
          updated_at: new Date().toISOString(),
        })
        .eq("id", itemId);

      if (updateItemErr) {
        return {
          success: false,
          error: updateItemErr.message || "Failed to update content metadata.",
        };
      }
    }

    // 2. Determine next version number
    const { data: existingVersions } = await supabase
      .from("content_versions")
      .select("version_number")
      .eq("content_item_id", itemId)
      .order("version_number", { ascending: false })
      .limit(1);

    const nextVersionNumber = (existingVersions?.[0]?.version_number ?? 0) + 1;

    // 3. Insert new content_version
    const { data: newVersion, error: verErr } = await supabase
      .from("content_versions")
      .insert({
        content_item_id: itemId,
        version_number: nextVersionNumber,
        status: "draft",
        title: input.title.trim(),
        body: input.body.trim(),
        change_summary: input.changeSummary?.trim() || null,
        drafted_by: user.id,
      })
      .select("id")
      .single();

    if (verErr || !newVersion) {
      return {
        success: false,
        error: verErr?.message || "Failed to save content version.",
      };
    }

    revalidateTag("public-content", { expire: 0 });
    revalidatePath("/admin/content");
    revalidatePath("/policies");
    revalidatePath("/");

    return { success: true, data: { itemId, versionId: newVersion.id } };
  } catch (err) {
    console.error("[draftContentAction Error]", err);
    return { success: false, error: "Unexpected error drafting content." };
  }
}

/**
 * Server Action: Publish a content version using database RPC publish_content_version.
 *
 * Enforces:
 * - SECURITY DEFINER command RPC `public.publish_content_version(p_version_id uuid)`
 * - Replaces active published version with 'superseded' and sets this version to 'published'
 * - Records immutable audit entry
 */
export async function publishContentVersionAction(
  input: PublishContentVersionInput,
): Promise<ActionResult<{ versionId: string }>> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { success: false, error: "Authentication required." };
    }

    const auth = await getUserAuthorization(supabase, user.id);
    if (!auth.isAuthorized || !canAccessContentPublishing(auth)) {
      return {
        success: false,
        error:
          "Unauthorized: Community Publisher role required to publish content.",
      };
    }

    // Execute privileged command RPC
    const { error: rpcErr } = await supabase.rpc("publish_content_version", {
      p_version_id: input.versionId,
    });

    if (rpcErr) {
      return { success: false, error: rpcErr.message };
    }

    revalidateTag("public-content", { expire: 0 });
    revalidatePath("/admin/content");
    revalidatePath("/policies");
    revalidatePath("/events");
    revalidatePath("/");

    return { success: true, data: { versionId: input.versionId } };
  } catch (err) {
    console.error("[publishContentVersionAction Error]", err);
    return { success: false, error: "Failed to publish content version." };
  }
}

/**
 * Server Action: Withdraw published content using database RPC withdraw_content.
 *
 * Enforces:
 * - SECURITY DEFINER command RPC `public.withdraw_content(p_item_id uuid, p_reason text)`
 * - Marks item and active version 'withdrawn' with traceable reason
 * - Withdrawn items retain their slug so old URLs resolve to an appropriate withdrawn state
 */
export async function withdrawContentAction(
  input: WithdrawContentInput,
): Promise<ActionResult<{ itemId: string }>> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { success: false, error: "Authentication required." };
    }

    const auth = await getUserAuthorization(supabase, user.id);
    if (!auth.isAuthorized || !canAccessContentPublishing(auth)) {
      return {
        success: false,
        error:
          "Unauthorized: Community Publisher role required to withdraw content.",
      };
    }

    if (!input.reason.trim()) {
      return {
        success: false,
        error: "Withdrawal reason is required for audit traceability.",
      };
    }

    // Execute privileged command RPC
    const { error: rpcErr } = await supabase.rpc("withdraw_content", {
      p_item_id: input.itemId,
      p_reason: input.reason.trim(),
    });

    if (rpcErr) {
      return { success: false, error: rpcErr.message };
    }

    revalidateTag("public-content", { expire: 0 });
    revalidatePath("/admin/content");
    revalidatePath("/policies");
    revalidatePath("/");

    return { success: true, data: { itemId: input.itemId } };
  } catch (err) {
    console.error("[withdrawContentAction Error]", err);
    return { success: false, error: "Failed to withdraw content item." };
  }
}
