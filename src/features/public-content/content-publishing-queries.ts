import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import { canAccessContentPublishing } from "@/features/administration/utils/admin-authorization";
import type {
  ContentItemDetails,
  ContentPublishingDashboardData,
  ContentVersionItem,
  PublicPolicyItem,
  PublishedContentView,
} from "./types/content-publishing";

/**
 * Fetch approved, published public policies and FAQs (P05 /policies).
 *
 * Security & RLS Invariants:
 * - Query executes under user/anon RLS.
 * - public.policies + public.policy_versions tables:
 *   policy_versions policy: `status in ('approved', 'superseded')`.
 * - Strictly excludes draft versions, internal reviewer notes, and unapproved changes.
 */
export async function getPublicPolicies(): Promise<{
  policies: PublicPolicyItem[];
  error: string | null;
}> {
  try {
    const supabase = await createClient();

    // Query approved policy versions joined with policies
    const { data, error } = await supabase
      .from("policy_versions")
      .select(
        `
        id,
        policy_id,
        version_number,
        status,
        public_summary,
        effective_from,
        effective_to,
        approved_at,
        unresolved_keys,
        policies (
          id,
          key,
          title,
          description
        )
      `,
      )
      .eq("status", "approved")
      .order("effective_from", { ascending: false });

    if (error) {
      return { policies: [], error: error.message };
    }

    const seenPolicies = new Set<string>();
    const policies: PublicPolicyItem[] = [];

    (data || []).forEach((row) => {
      const p = Array.isArray(row.policies) ? row.policies[0] : row.policies;
      if (!p || seenPolicies.has(p.id)) return;
      seenPolicies.add(p.id);

      policies.push({
        id: row.id,
        key: p.key,
        title: p.title,
        description: p.description,
        versionNumber: row.version_number,
        publicSummary: row.public_summary,
        effectiveFrom: row.effective_from,
        effectiveTo: row.effective_to,
        approvedAt: row.approved_at,
        unresolvedKeys: (row.unresolved_keys as string[]) || [],
      });
    });

    return { policies, error: null };
  } catch (err) {
    console.error("[getPublicPolicies Error]", err);
    return { policies: [], error: "query_error" };
  }
}

/**
 * Query content items and version history for A05 Content Publishing Workspace.
 *
 * Security Invariants:
 * - Enforces canAccessContentPublishing (community_publisher, governance, platform_admin).
 * - Queries strictly through session client under RLS.
 */
export async function getContentPublishingData(): Promise<{
  data: ContentPublishingDashboardData | null;
  error: string | null;
  isAuthorized: boolean;
}> {
  try {
    const supabase = await createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return {
        data: null,
        error: "Authentication required",
        isAuthorized: false,
      };
    }

    const auth = await getUserAuthorization(supabase, user.id);
    if (!auth.isAuthorized || !canAccessContentPublishing(auth)) {
      return {
        data: null,
        error: "Unauthorized: Community Publisher or Governance role required.",
        isAuthorized: false,
      };
    }

    // 1. Fetch available cohorts for cohort-audience tagging
    const { data: cohortsData } = await supabase
      .from("cohorts")
      .select("id, name, code")
      .order("created_at", { ascending: false });

    const cohorts = (cohortsData || []).map((c) => ({
      id: c.id,
      name: c.name,
      code: c.code,
    }));

    // 2. Fetch content items with version history
    const { data: rawItems, error: itemsError } = await supabase
      .from("content_items")
      .select(
        `
        id,
        slug,
        kind,
        audience,
        cohort_id,
        owner_id,
        status,
        first_published_at,
        withdrawn_at,
        withdrawn_reason,
        created_at,
        updated_at,
        cohorts (
          name
        ),
        profiles:owner_id (
          full_name
        ),
        content_versions (
          id,
          content_item_id,
          version_number,
          status,
          title,
          body,
          attachment_paths,
          change_summary,
          drafted_by,
          published_by,
          published_at,
          created_at,
          updated_at
        )
      `,
      )
      .order("updated_at", { ascending: false });

    if (itemsError) {
      return { data: null, error: itemsError.message, isAuthorized: true };
    }

    let publishedCount = 0;
    let draftCount = 0;
    let withdrawnCount = 0;

    const items: ContentItemDetails[] = (rawItems || []).map((row) => {
      const cohort = Array.isArray(row.cohorts) ? row.cohorts[0] : row.cohorts;
      const profile = Array.isArray(row.profiles)
        ? row.profiles[0]
        : row.profiles;

      if (row.status === "published") publishedCount += 1;
      else if (row.status === "draft" || row.status === "review")
        draftCount += 1;
      else if (row.status === "withdrawn") withdrawnCount += 1;

      const rawVersions = (row.content_versions || []) as unknown as {
        id: string;
        content_item_id: string;
        version_number: number;
        status: "draft" | "review" | "published" | "superseded" | "withdrawn";
        title: string;
        body: string | null;
        attachment_paths: string[];
        change_summary: string | null;
        drafted_by: string;
        published_by: string | null;
        published_at: string | null;
        created_at: string;
        updated_at: string;
      }[];

      const versions: ContentVersionItem[] = rawVersions
        .map((v) => ({
          id: v.id,
          contentItemId: v.content_item_id,
          versionNumber: v.version_number,
          status: v.status,
          title: v.title,
          body: v.body,
          attachmentPaths: v.attachment_paths || [],
          changeSummary: v.change_summary,
          draftedBy: v.drafted_by,
          publishedBy: v.published_by,
          publishedAt: v.published_at,
          createdAt: v.created_at,
          updatedAt: v.updated_at,
        }))
        .sort((a, b) => b.versionNumber - a.versionNumber);

      const currentVersion =
        versions.find((v) => v.status === "published") ||
        versions.find((v) => v.status === "draft" || v.status === "review") ||
        versions[0] ||
        null;

      return {
        id: row.id,
        slug: row.slug,
        kind: row.kind,
        audience: row.audience,
        cohortId: row.cohort_id,
        cohortName: cohort?.name ?? null,
        ownerId: row.owner_id,
        ownerName: profile?.full_name ?? "Content Publisher",
        status: row.status,
        firstPublishedAt: row.first_published_at,
        withdrawnAt: row.withdrawn_at,
        withdrawnReason: row.withdrawn_reason,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        currentVersion,
        versions,
      };
    });

    return {
      data: {
        totalItems: items.length,
        publishedCount,
        draftCount,
        withdrawnCount,
        items,
        cohorts,
      },
      error: null,
      isAuthorized: true,
    };
  } catch (err) {
    console.error("[getContentPublishingData Error]", err);
    return {
      data: null,
      error: "Failed to load content publishing data",
      isAuthorized: false,
    };
  }
}

const SLUG_PATTERN = /^[a-z0-9][a-z0-9/-]{1,200}$/;

/**
 * Fetch the active published revision of a content item by slug (F28).
 *
 * Security & Audience Boundaries:
 * - Executes through the cookie-session Supabase client under PostgreSQL RLS.
 * - Strictly returns `null` for drafts, withdrawn items, or nonexistent slugs
 *   so callers render `notFound()` (404).
 * - `audience = 'public'`: readable by signed-out and signed-in visitors.
 * - `audience = 'cohort'`: requires authentication + active/paused cohort membership.
 * - `audience = 'internal'`: requires an authorized staff role grant.
 */
export const getPublishedContentBySlug = cache(
  async (rawSlug: string): Promise<PublishedContentView | null> => {
    const normalizedSlug = rawSlug
      .trim()
      .toLowerCase()
      .replace(/^\/+/, "")
      .replace(/\/+$/, "");

    if (!SLUG_PATTERN.test(normalizedSlug)) {
      return null;
    }

    try {
      const supabase = await createClient();

      const { data: item, error } = await supabase
        .from("content_items")
        .select(
          `
          id,
          slug,
          kind,
          audience,
          cohort_id,
          status,
          first_published_at,
          updated_at,
          cohorts (
            name
          ),
          content_versions (
            id,
            version_number,
            status,
            title,
            body,
            published_at
          )
        `,
        )
        .eq("slug", normalizedSlug)
        .eq("status", "published")
        .maybeSingle();

      if (error || !item || item.status !== "published") {
        return null;
      }

      if (item.audience === "cohort") {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user || !item.cohort_id) {
          return null;
        }
        const { data: membership } = await supabase
          .from("cohort_memberships")
          .select("id")
          .eq("cohort_id", item.cohort_id)
          .eq("user_id", user.id)
          .in("status", ["active", "paused"])
          .maybeSingle();

        if (!membership) {
          return null;
        }
      } else if (item.audience === "internal") {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) {
          return null;
        }
        const auth = await getUserAuthorization(supabase, user.id);
        if (!auth.isAuthorized) {
          return null;
        }
      }

      const rawVersions = (item.content_versions || []) as unknown as Array<{
        id: string;
        version_number: number;
        status: string;
        title: string;
        body: string | null;
        published_at: string | null;
      }>;

      const publishedVersion = rawVersions
        .filter((v) => v.status === "published")
        .sort((a, b) => b.version_number - a.version_number)[0];

      if (!publishedVersion) {
        return null;
      }

      const cohort = Array.isArray(item.cohorts)
        ? item.cohorts[0]
        : item.cohorts;

      return {
        id: item.id,
        slug: item.slug,
        kind: item.kind,
        audience: item.audience,
        cohortId: item.cohort_id,
        cohortName: cohort?.name ?? null,
        versionNumber: publishedVersion.version_number,
        title: publishedVersion.title,
        body: publishedVersion.body,
        publishedAt: publishedVersion.published_at,
        firstPublishedAt: item.first_published_at,
        updatedAt: item.updated_at,
      };
    } catch (err) {
      console.error("[getPublishedContentBySlug Error]", err);
      return null;
    }
  },
);
