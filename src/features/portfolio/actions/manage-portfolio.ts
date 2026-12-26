"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { resolveActiveConsentPolicy } from "../queries/get-my-portfolio";
import {
  portfolioConsentSchema,
  portfolioItemSchema,
  portfolioProfileSchema,
  withdrawPortfolioConsentSchema,
  PORTFOLIO_DISPLAY_NAME_MAX,
  PORTFOLIO_SUMMARY_MAX,
  PORTFOLIO_TITLE_MAX,
} from "../types/portfolio";

const PORTFOLIO_PATH = "/app/portfolio";

function back(message: string): never {
  redirect(`${PORTFOLIO_PATH}?notice=${encodeURIComponent(message)}`);
}

function revalidatePublicPortfolioSurfaces() {
  revalidateTag("public-content", { expire: 0 });
  revalidatePath(PORTFOLIO_PATH);
  revalidatePath("/showcase");
  revalidatePath("/");
}

async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?returnTo=/app/portfolio");
  }

  return { supabase, userId: user.id };
}

async function ensurePortfolio(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
): Promise<string> {
  const { data: existing } = await supabase
    .from("portfolios")
    .select("id")
    .eq("user_id", userId)
    .maybeSingle();

  if (existing?.id) {
    return existing.id;
  }

  const { data: created, error } = await supabase
    .from("portfolios")
    .insert({ user_id: userId })
    .select("id")
    .single();

  if (error || !created) {
    back("Could not open your portfolio. Try again in a moment.");
  }

  return created.id;
}

export async function savePortfolioProfileAction(formData: FormData) {
  const { supabase, userId } = await requireUser();

  const parsed = portfolioProfileSchema.safeParse({
    publicDisplayName: String(formData.get("publicDisplayName") ?? ""),
    publicSlug: String(formData.get("publicSlug") ?? ""),
    headline: String(formData.get("headline") ?? ""),
    summary: String(formData.get("summary") ?? ""),
  });

  if (!parsed.success) {
    back(parsed.error.issues[0]?.message ?? "Check your portfolio details.");
  }

  const portfolioId = await ensurePortfolio(supabase, userId);

  const { error } = await supabase
    .from("portfolios")
    .update({
      public_display_name: parsed.data.publicDisplayName?.trim()
        ? parsed.data.publicDisplayName
            .trim()
            .slice(0, PORTFOLIO_DISPLAY_NAME_MAX)
        : null,
      public_slug: parsed.data.publicSlug?.trim()
        ? parsed.data.publicSlug.trim()
        : null,
      headline: parsed.data.headline?.trim()
        ? parsed.data.headline.trim()
        : null,
      summary: parsed.data.summary?.trim() ? parsed.data.summary.trim() : null,
    })
    .eq("id", portfolioId);

  if (error) {
    if (error.code === "23505") {
      back("That public slug is already taken. Choose another one.");
    }
    back("Could not save your portfolio details.");
  }

  revalidatePublicPortfolioSurfaces();
  back("Portfolio details saved.");
}

export async function addPortfolioItemAction(formData: FormData) {
  const { supabase, userId } = await requireUser();

  const parsed = portfolioItemSchema.safeParse({
    sourceType: String(formData.get("sourceType") ?? ""),
    sourceId: String(formData.get("sourceId") ?? ""),
    publicTitle: String(formData.get("publicTitle") ?? ""),
    publicSummary: String(formData.get("publicSummary") ?? ""),
  });

  if (!parsed.success) {
    back(parsed.error.issues[0]?.message ?? "Check the item.");
  }

  const portfolioId = await ensurePortfolio(supabase, userId);

  const { data: existingItems } = await supabase
    .from("portfolio_items")
    .select("sort_order")
    .eq("portfolio_id", portfolioId);

  const nextOrder =
    (existingItems ?? []).reduce(
      (highest, item) => Math.max(highest, item.sort_order),
      0,
    ) + 1;

  // The table's check constraint allows exactly one source id per item, so the
  // three columns this source does not use are written as null explicitly.
  const insert = {
    portfolio_id: portfolioId,
    source_type: parsed.data.sourceType,
    public_title: parsed.data.publicTitle.trim().slice(0, PORTFOLIO_TITLE_MAX),
    public_summary: parsed.data.publicSummary?.trim()
      ? parsed.data.publicSummary.trim().slice(0, PORTFOLIO_SUMMARY_MAX)
      : null,
    sort_order: nextOrder,
    learning_submission_id: null as string | null,
    contribution_award_id: null as string | null,
    project_id: null as string | null,
    assessment_submission_id: null as string | null,
  };

  switch (parsed.data.sourceType) {
    case "learning_submission":
      insert.learning_submission_id = parsed.data.sourceId;
      break;
    case "contribution_award":
      insert.contribution_award_id = parsed.data.sourceId;
      break;
    case "project":
      insert.project_id = parsed.data.sourceId;
      break;
    case "assessment":
      insert.assessment_submission_id = parsed.data.sourceId;
      break;
  }

  const { error } = await supabase.from("portfolio_items").insert(insert);

  if (error) {
    back(
      error.message.includes("must reference your own")
        ? "That evidence is not yours, or it is not accepted yet."
        : "Could not add that item.",
    );
  }

  revalidatePath(PORTFOLIO_PATH);
  back("Item added. It stays private until you give publication consent.");
}

export async function updatePortfolioItemAction(formData: FormData) {
  const { supabase } = await requireUser();

  const itemId = String(formData.get("itemId") ?? "");
  const publicTitle = String(formData.get("publicTitle") ?? "").trim();
  const publicSummary = String(formData.get("publicSummary") ?? "").trim();

  if (!itemId) {
    back("That item could not be found.");
  }

  if (publicTitle.length === 0 || publicTitle.length > PORTFOLIO_TITLE_MAX) {
    back("Give the item a title under 200 characters.");
  }

  if (publicSummary.length > PORTFOLIO_SUMMARY_MAX) {
    back("Keep the summary under 5000 characters.");
  }

  const { data: activePub } = await supabase
    .from("portfolio_publications")
    .select("id")
    .eq("portfolio_item_id", itemId)
    .in("status", ["pending_approval", "published"])
    .maybeSingle();

  const { error } = await supabase
    .from("portfolio_items")
    .update({
      public_title: publicTitle,
      public_summary: publicSummary.length > 0 ? publicSummary : null,
    })
    .eq("id", itemId);

  if (error) {
    back("Could not save that item.");
  }

  revalidatePublicPortfolioSurfaces();
  if (activePub) {
    back(
      "Item updated. Any active publication or review request was withdrawn — give fresh consent to publish the revised wording.",
    );
  }
  back("Item updated.");
}

export async function givePortfolioConsentAction(formData: FormData) {
  const { supabase } = await requireUser();

  const parsed = portfolioConsentSchema.safeParse({
    itemId: String(formData.get("itemId") ?? ""),
    consentConfirmed: String(formData.get("consentConfirmed") ?? ""),
  });

  if (!parsed.success) {
    back(
      parsed.error.issues[0]?.message ??
        "Confirm publication consent before submitting.",
    );
  }

  const consentPolicy = await resolveActiveConsentPolicy(supabase);
  if (!consentPolicy.available || !consentPolicy.policyVersionId) {
    back(
      consentPolicy.reason ??
        "Publication consent is unavailable until the consent policy is approved.",
    );
  }

  const { error } = await supabase.from("portfolio_publications").insert({
    portfolio_item_id: parsed.data.itemId,
    status: "pending_approval",
    consent_policy_version_id: consentPolicy.policyVersionId,
  });

  if (error) {
    if (error.code === "23505") {
      back("This item already has an active publication or review request.");
    }
    if (error.message.includes("D07")) {
      back("Publication consent opens once Governance resolves decision D07.");
    }
    back("Could not record publication consent for that item.");
  }

  revalidatePublicPortfolioSurfaces();
  back(
    "Publication consent recorded. The item is pending independent publisher approval before appearing publicly.",
  );
}

export async function withdrawPortfolioConsentAction(formData: FormData) {
  const { supabase } = await requireUser();

  const parsed = withdrawPortfolioConsentSchema.safeParse({
    publicationId: String(formData.get("publicationId") ?? ""),
    reason: String(formData.get("reason") ?? ""),
  });

  if (!parsed.success) {
    back(parsed.error.issues[0]?.message ?? "Could not withdraw consent.");
  }

  const reason =
    parsed.data.reason && parsed.data.reason.length > 0
      ? parsed.data.reason
      : "Consent withdrawn by owner";

  const { error } = await supabase.rpc("end_portfolio_publication", {
    p_publication_id: parsed.data.publicationId,
    p_reason: reason,
  });

  if (error) {
    back("Could not withdraw publication consent right now.");
  }

  revalidatePublicPortfolioSurfaces();
  back(
    "Consent withdrawn. The item has been removed from public surfaces while keeping your private history.",
  );
}

export async function removePortfolioItemAction(formData: FormData) {
  const { supabase } = await requireUser();

  const itemId = String(formData.get("itemId") ?? "");
  if (!itemId) {
    back("That item could not be found.");
  }

  const { data: activePub } = await supabase
    .from("portfolio_publications")
    .select("id")
    .eq("portfolio_item_id", itemId)
    .in("status", ["pending_approval", "published"])
    .maybeSingle();

  if (activePub?.id) {
    const { error: withdrawError } = await supabase.rpc(
      "end_portfolio_publication",
      {
        p_publication_id: activePub.id,
        p_reason: "Item removed by owner",
      },
    );
    if (withdrawError) {
      back("Could not withdraw the active publication before removing.");
    }
  }

  const { error } = await supabase
    .from("portfolio_items")
    .delete()
    .eq("id", itemId);

  revalidatePublicPortfolioSurfaces();

  if (error) {
    if (error.code === "23503") {
      back(
        "Item unpublished from public surfaces. Its private record is kept for publication history.",
      );
    }
    back("Could not remove that item.");
  }

  back("Item removed.");
}

export async function movePortfolioItemAction(formData: FormData) {
  const { supabase } = await requireUser();

  const itemId = String(formData.get("itemId") ?? "");
  const direction = String(formData.get("direction") ?? "");

  if (!itemId || (direction !== "up" && direction !== "down")) {
    back("That move could not be understood.");
  }

  const { data: item } = await supabase
    .from("portfolio_items")
    .select("id, portfolio_id, sort_order")
    .eq("id", itemId)
    .maybeSingle();

  if (!item) {
    back("That item could not be found.");
  }

  const { data: siblings } = await supabase
    .from("portfolio_items")
    .select("id, sort_order")
    .eq("portfolio_id", item.portfolio_id)
    .order("sort_order", { ascending: true });

  const ordered = siblings ?? [];
  const index = ordered.findIndex((row) => row.id === itemId);
  const target = direction === "up" ? index - 1 : index + 1;

  if (index === -1 || target < 0 || target >= ordered.length) {
    revalidatePath(PORTFOLIO_PATH);
    back("That item is already at the edge.");
  }

  const other = ordered[target];

  await supabase
    .from("portfolio_items")
    .update({ sort_order: other.sort_order })
    .eq("id", item.id);

  await supabase
    .from("portfolio_items")
    .update({ sort_order: item.sort_order })
    .eq("id", other.id);

  revalidatePublicPortfolioSurfaces();
  back("Order updated.");
}
