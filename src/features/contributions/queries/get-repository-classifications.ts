import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import {
  CLASSIFICATION_STATE_BATCH_SIZE,
  INVALID_EFFECTIVE_PERIOD_CURSOR_MESSAGE,
  REPOSITORY_HISTORY_DEFAULT_PAGE_SIZE,
  REPOSITORY_HISTORY_MAX_PAGE_SIZE,
  chunkArray,
  getClassificationLifecycleStatus,
  getPeriodState,
  parseEffectivePeriod,
  resolveEffectivePeriodCursorAnchor,
  takeBounded,
  type RepositoryCategory,
  type RepositoryClassificationHistoryPage,
  type RepositoryClassificationRecord,
  type RepositoryClassificationState,
} from "../types/issues";

type DbError = {
  code?: string | null;
  message?: string | null;
  details?: string | null;
  hint?: string | null;
};

function buildClassificationRecord(params: {
  id: string;
  repositoryId: string;
  category: RepositoryCategory;
  effectivePeriod: unknown;
  reason: string;
  endReason: string | null;
  isRevocation: boolean;
  policyVersionId: string | null;
  createdAt: string;
  nowMs: number;
}): RepositoryClassificationRecord {
  const parsed = parseEffectivePeriod(params.effectivePeriod);
  const periodState = getPeriodState(parsed.start, parsed.end, params.nowMs);
  const lifecycleStatus = getClassificationLifecycleStatus(
    periodState,
    params.isRevocation,
  );

  return {
    id: params.id,
    repositoryId: params.repositoryId,
    category: params.category,
    effectiveStart: parsed.start,
    effectiveEnd: parsed.end,
    rawEffectivePeriod: parsed.raw,
    periodState,
    lifecycleStatus,
    isRevocation: params.isRevocation,
    reason: params.reason,
    endReason: params.endReason,
    policyVersionId: params.policyVersionId,
    createdAt: params.createdAt,
  };
}

/**
 * Resolves the authoritative current classification, earliest future-scheduled
 * classification, and exact per-repository history/revocation counts
 * independently for each requested repository ID.
 *
 * Uses `public.resolve_repository_classifications` (`SECURITY INVOKER`, RLS
 * strictly enforced) in bounded batches of `CLASSIFICATION_STATE_BATCH_SIZE`
 * (200) so cross-repository history volume or PostgREST's 1,000-row cap can
 * never drop an older still-effective classification.
 */
export async function getRepositoryClassificationStates(
  supabase: SupabaseClient<Database>,
  repositoryIds: string[],
  nowMs: number = Date.now(),
): Promise<{
  data: Map<string, RepositoryClassificationState>;
  error: DbError | null;
}> {
  const uniqueRepoIds = Array.from(new Set(repositoryIds.filter(Boolean)));
  const stateMap = new Map<string, RepositoryClassificationState>();

  if (uniqueRepoIds.length === 0) {
    return { data: stateMap, error: null };
  }

  for (const repoId of uniqueRepoIds) {
    stateMap.set(repoId, {
      repositoryId: repoId,
      current: null,
      scheduled: null,
      historyCount: 0,
      revocationCount: 0,
    });
  }

  const atIso = new Date(nowMs).toISOString();
  const batches = chunkArray(uniqueRepoIds, CLASSIFICATION_STATE_BATCH_SIZE);

  const batchResults = await Promise.all(
    batches.map((batch) =>
      supabase.rpc("resolve_repository_classifications", {
        p_repository_ids: batch,
        p_at: atIso,
      }),
    ),
  );

  for (const res of batchResults) {
    if (res.error) {
      return { data: new Map(), error: res.error };
    }

    for (const row of res.data ?? []) {
      const current =
        row.current_id && row.current_category
          ? buildClassificationRecord({
              id: row.current_id,
              repositoryId: row.repository_id,
              category: row.current_category,
              effectivePeriod: row.current_effective_period,
              reason: row.current_reason ?? "",
              endReason: row.current_end_reason ?? null,
              isRevocation: Boolean(row.current_is_revocation),
              policyVersionId: row.current_policy_version_id ?? null,
              createdAt: row.current_created_at ?? atIso,
              nowMs,
            })
          : null;

      const scheduled =
        row.scheduled_id && row.scheduled_category
          ? buildClassificationRecord({
              id: row.scheduled_id,
              repositoryId: row.repository_id,
              category: row.scheduled_category,
              effectivePeriod: row.scheduled_effective_period,
              reason: row.scheduled_reason ?? "",
              endReason: row.scheduled_end_reason ?? null,
              isRevocation: Boolean(row.scheduled_is_revocation),
              policyVersionId: row.scheduled_policy_version_id ?? null,
              createdAt: row.scheduled_created_at ?? atIso,
              nowMs,
            })
          : null;

      stateMap.set(row.repository_id, {
        repositoryId: row.repository_id,
        current,
        scheduled,
        historyCount: Number(row.history_count ?? 0),
        revocationCount: Number(row.revocation_count ?? 0),
      });
    }
  }

  return { data: stateMap, error: null };
}

/**
 * Fetches a single page of classification & revocation history strictly scoped
 * to one repository under caller RLS, ordered deterministically by
 * `(effective_period DESC, created_at DESC, id DESC)`.
 *
 * Supports both:
 * - Keyset cursor pagination via `beforeEffectivePeriod` (immune to concurrent
 *   newly appended classifications shifting row offsets). Because
 *   `repository_classifications_no_overlap` forbids overlapping non-empty
 *   ranges per repository, `effective_period` is strictly unique per repo.
 *   Open-ended inclusive-lower cursors (`[t,)`) are anchored at `["t","t"]`
 *   so closing an active period never shifts it across `<` / `>=`.
 *   Pagination metadata (`totalCount`, `offset`, `nextOffset`,
 *   `remainingOlderCount`) is derived authoritatively from repository-scoped
 *   exact DB counts (`>= cursorAnchor` and `< cursorAnchor`); any caller-supplied
 *   `offset` is ignored when a cursor is provided.
 * - Standard `offset` pagination when `beforeEffectivePeriod` is omitted.
 */
export async function getRepositoryClassificationHistory(
  supabase: SupabaseClient<Database>,
  params: {
    repositoryId: string;
    limit?: number;
    offset?: number;
    beforeEffectivePeriod?: string | null;
    nowMs?: number;
  },
): Promise<{
  data: RepositoryClassificationHistoryPage | null;
  error: DbError | null;
}> {
  const rawLimit =
    typeof params.limit === "number" && Number.isFinite(params.limit)
      ? params.limit
      : REPOSITORY_HISTORY_DEFAULT_PAGE_SIZE;
  const rawOffset =
    typeof params.offset === "number" && Number.isFinite(params.offset)
      ? params.offset
      : 0;
  const safeLimit = Math.min(
    Math.max(Math.trunc(rawLimit), 1),
    REPOSITORY_HISTORY_MAX_PAGE_SIZE,
  );
  const safeOffset = Math.max(Math.trunc(rawOffset), 0);
  const cursorPeriod = params.beforeEffectivePeriod?.trim() || null;
  const nowMs = params.nowMs ?? Date.now();
  const cursorAnchor = cursorPeriod
    ? resolveEffectivePeriodCursorAnchor(cursorPeriod)
    : null;

  if (cursorPeriod && !cursorAnchor) {
    return {
      data: null,
      error: {
        code: "22P02",
        message: INVALID_EFFECTIVE_PERIOD_CURSOR_MESSAGE,
      },
    };
  }

  const buildPageQuery = () =>
    supabase
      .from("repository_classifications")
      .select(
        "id, repository_id, category, effective_period, reason, end_reason, is_revocation, policy_version_id, created_at",
        { count: "exact" },
      )
      .eq("repository_id", params.repositoryId);

  const pagePromise = cursorAnchor
    ? buildPageQuery()
        .lt("effective_period", cursorAnchor)
        .order("effective_period", { ascending: false })
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .range(0, safeLimit)
    : buildPageQuery()
        .order("effective_period", { ascending: false })
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .range(safeOffset, safeOffset + safeLimit);

  const precedingPromise = cursorAnchor
    ? supabase
        .from("repository_classifications")
        .select("id", { count: "exact", head: true })
        .eq("repository_id", params.repositoryId)
        .gte("effective_period", cursorAnchor)
    : Promise.resolve(null);

  const [pageRes, precedingRes] = await Promise.all([
    pagePromise,
    precedingPromise,
  ]);

  const queryError = pageRes.error ?? precedingRes?.error ?? null;
  if (queryError) {
    return { data: null, error: queryError };
  }

  const precedingCount = cursorAnchor ? precedingRes?.count : safeOffset;
  if (typeof pageRes.count !== "number" || typeof precedingCount !== "number") {
    return {
      data: null,
      error: {
        code: "XX000",
        message: "Exact classification history pagination count unavailable.",
      },
    };
  }

  const bounded = takeBounded(pageRes.data, safeLimit);
  const items: RepositoryClassificationRecord[] = bounded.items.map((row) =>
    buildClassificationRecord({
      id: row.id,
      repositoryId: row.repository_id,
      category: row.category,
      effectivePeriod: row.effective_period,
      reason: row.reason,
      endReason: row.end_reason,
      isRevocation: row.is_revocation,
      policyVersionId: row.policy_version_id,
      createdAt: row.created_at,
      nowMs,
    }),
  );

  // In cursor mode, `matchedCount` is the exact count strictly older than
  // `cursorAnchor` and `precedingCount` is the exact count at or newer than it.
  // In offset mode, `matchedCount` is the full repository history count and
  // `resolvedOffset` is `safeOffset`.
  const matchedCount = pageRes.count;
  const resolvedOffset = precedingCount;
  const remainingOlderCount = Math.max(
    matchedCount - (cursorAnchor ? 0 : resolvedOffset) - items.length,
    0,
  );
  const totalCount = cursorAnchor
    ? resolvedOffset + matchedCount
    : matchedCount;
  const nextOffset = bounded.hasMore ? resolvedOffset + items.length : null;
  const lastItem = items[items.length - 1] ?? null;

  return {
    data: {
      repositoryId: params.repositoryId,
      items,
      totalCount,
      remainingOlderCount,
      offset: resolvedOffset,
      limit: safeLimit,
      hasMore: bounded.hasMore,
      nextOffset,
      nextBeforeEffectivePeriod:
        bounded.hasMore && lastItem ? lastItem.rawEffectivePeriod : null,
    },
    error: null,
  };
}
