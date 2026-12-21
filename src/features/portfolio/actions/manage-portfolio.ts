"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  portfolioItemSchema,
  portfolioProfileSchema,
  PORTFOLIO_TITLE_MAX,
  PORTFOLIO_SUMMARY_MAX,
} from "../types/portfolio";

const PORTFOLIO_PATH = "/app/portfolio";

function back(message: string): never {
  redirect(`${PORTFOLIO_PATH}?notice=${encodeURIComponent(message)}`);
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
    headline: String(formData.get("headline") ?? ""),
    summary: String(formData.get("summary") ?? ""),
  });

  if (!parsed.success) {
    back(parsed.error.issues[0]?.message ?? "Check the headline and summary.");
  }

  const portfolioId = await ensurePortfolio(supabase, userId);

  const { error } = await supabase
    .from("portfolios")
    .update({
      headline: parsed.data.headline?.trim()
        ? parsed.data.headline.trim()
        : null,
      summary: parsed.data.summary?.trim() ? parsed.data.summary.trim() : null,
    })
    .eq("id", portfolioId);

  if (error) {
    back("Could not save the headline and summary.");
  }

  revalidatePath(PORTFOLIO_PATH);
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
  back("Item added.");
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

  revalidatePath(PORTFOLIO_PATH);
  back("Item updated.");
}

export async function removePortfolioItemAction(formData: FormData) {
  const { supabase } = await requireUser();

  const itemId = String(formData.get("itemId") ?? "");
  if (!itemId) {
    back("That item could not be found.");
  }

  const { error } = await supabase
    .from("portfolio_items")
    .delete()
    .eq("id", itemId);

  if (error) {
    back("Could not remove that item.");
  }

  revalidatePath(PORTFOLIO_PATH);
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

  revalidatePath(PORTFOLIO_PATH);
  back("Order updated.");
}
