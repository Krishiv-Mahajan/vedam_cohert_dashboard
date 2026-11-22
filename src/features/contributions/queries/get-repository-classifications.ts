import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import {
  CLASSIFICATION_STATE_BATCH_SIZE,
  REPOSITORY_HISTORY_DEFAULT_PAGE_SIZE,
  REPOSITORY_HISTORY_MAX_PAGE_SIZE,
  chunkArray,
  getClassificationLifecycleStatus,
  getPeriodState,
  parseEffectivePeriod,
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
  const safeLimit = Math.min(
    Math.max(
      Math.trunc(params.limit ?? REPOSITORY_HISTORY_DEFAULT_PAGE_SIZE),
      1,
    ),
    REPOSITORY_HISTORY_MAX_PAGE_SIZE,
  );
  const safeOffset = Math.max(Math.trunc(params.offset ?? 0), 0);
  const cursorPeriod = params.beforeEffectivePeriod?.trim() || null;
  const nowMs = params.nowMs ?? Date.now();

  if (cursorPeriod && parseEffectivePeriod(cursorPeriod).start === null) {
    return {
      data: null,
      error: {
        code: "22P02",
        message: "Invalid effective period pagination cursor.",
      },
    };
  }

  let query = supabase
    .from("repository_classifications")
    .select(
      "id, repository_id, category, effective_period, reason, end_reason, is_revocation, policy_version_id, created_at",
      { count: "exact" },
    )
    .eq("repository_id", params.repositoryId);

  if (cursorPeriod) {
    query = query
      .lt("effective_period", cursorPeriod)
      .order("effective_period", { ascending: false })
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(0, safeLimit);
  } else {
    query = query
      .order("effective_period", { ascending: false })
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(safeOffset, safeOffset + safeLimit);
  }

  const { data, error, count } = await query;

  if (error) {
    return { data: null, error };
  }

  const bounded = takeBounded(data, safeLimit);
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

  // When using keyset cursor pagination, `count` is the exact number of rows
  // strictly older than the cursor (`safeOffset` holds the caller's loaded count).
  const matchedCount = typeof count === "number" ? count : items.length;
  const remainingOlderCount = Math.max(
    matchedCount - (cursorPeriod ? 0 : safeOffset) - items.length,
    0,
  );
  const totalCount = cursorPeriod ? safeOffset + matchedCount : matchedCount;
  const lastItem = items[items.length - 1] ?? null;

  return {
    data: {
      repositoryId: params.repositoryId,
      items,
      totalCount,
      remainingOlderCount,
      offset: safeOffset,
      limit: safeLimit,
      hasMore: bounded.hasMore,
      nextOffset: bounded.hasMore ? safeOffset + items.length : null,
      nextBeforeEffectivePeriod:
        bounded.hasMore && lastItem ? lastItem.rawEffectivePeriod : null,
    },
    error: null,
  };
}
