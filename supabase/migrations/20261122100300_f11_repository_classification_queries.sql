-- F11 per-repository classification resolution & paginated history support:
--
-- Fixes cross-repository truncation when resolving current/scheduled
-- classifications across multiple repositories under PostgREST's max_rows cap
-- (1,000 rows).
--
-- 1. Adds a composite B-tree index on (repository_id, effective_period desc,
--    created_at desc, id desc) so repository-scoped paginated history queries
--    have stable, deterministic, index-backed chronological ordering.
-- 2. Adds public.resolve_repository_classifications(p_repository_ids, p_at)
--    as a SECURITY INVOKER read-only SQL function (RLS strictly preserved)
--    that resolves each requested repository independently via LATERAL lookups:
--      - current:   effective_period @> at_ts
--      - scheduled: earliest future period (effective_period >> [at_ts, at_ts])
--      - stats:     exact per-repository history_count & revocation_count
--
-- Security note: preserves 20261115120000_security_private_execute.sql; uses
-- SECURITY INVOKER (never bypasses RLS) and grants EXECUTE only to
-- authenticated and service_role (anon denied).

create index if not exists repository_classifications_repo_period_idx
  on public.repository_classifications (
    repository_id,
    effective_period desc,
    created_at desc,
    id desc
  );

create or replace function public.resolve_repository_classifications(
  p_repository_ids uuid[],
  p_at timestamptz default now()
)
returns table (
  repository_id uuid,
  current_id uuid,
  current_category public.repository_category,
  current_effective_period tstzrange,
  current_reason text,
  current_end_reason text,
  current_is_revocation boolean,
  current_policy_version_id uuid,
  current_created_at timestamptz,
  scheduled_id uuid,
  scheduled_category public.repository_category,
  scheduled_effective_period tstzrange,
  scheduled_reason text,
  scheduled_end_reason text,
  scheduled_is_revocation boolean,
  scheduled_policy_version_id uuid,
  scheduled_created_at timestamptz,
  history_count bigint,
  revocation_count bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  with target_repos as (
    select distinct repo_id
    from unnest(coalesce(p_repository_ids, array[]::uuid[])) as t(repo_id)
    where repo_id is not null
  ),
  eval_point as (
    select coalesce(p_at, now()) as at_ts
  )
  select
    tr.repo_id as repository_id,
    cur.id as current_id,
    cur.category as current_category,
    cur.effective_period as current_effective_period,
    cur.reason as current_reason,
    cur.end_reason as current_end_reason,
    cur.is_revocation as current_is_revocation,
    cur.policy_version_id as current_policy_version_id,
    cur.created_at as current_created_at,
    sched.id as scheduled_id,
    sched.category as scheduled_category,
    sched.effective_period as scheduled_effective_period,
    sched.reason as scheduled_reason,
    sched.end_reason as scheduled_end_reason,
    sched.is_revocation as scheduled_is_revocation,
    sched.policy_version_id as scheduled_policy_version_id,
    sched.created_at as scheduled_created_at,
    coalesce(stats.history_count, 0)::bigint as history_count,
    coalesce(stats.revocation_count, 0)::bigint as revocation_count
  from target_repos tr
  cross join eval_point ep
  left join lateral (
    select rc.*
    from public.repository_classifications rc
    where rc.repository_id = tr.repo_id
      and rc.effective_period @> ep.at_ts
    order by lower(rc.effective_period) desc, rc.id desc
    limit 1
  ) cur on true
  left join lateral (
    select rc.*
    from public.repository_classifications rc
    where rc.repository_id = tr.repo_id
      and rc.effective_period >> tstzrange(ep.at_ts, ep.at_ts, '[]')
    order by lower(rc.effective_period) asc, lower_inc(rc.effective_period) desc, rc.id asc
    limit 1
  ) sched on true
  left join lateral (
    select
      count(*) as history_count,
      count(*) filter (where rc.is_revocation) as revocation_count
    from public.repository_classifications rc
    where rc.repository_id = tr.repo_id
  ) stats on true
  order by tr.repo_id asc;
$$;

revoke execute on function public.resolve_repository_classifications(uuid[], timestamptz) from public, anon;
grant execute on function public.resolve_repository_classifications(uuid[], timestamptz) to authenticated, service_role;

comment on function public.resolve_repository_classifications(uuid[], timestamptz) is
  'Resolves current effective classification, earliest future-scheduled classification, and per-repository history/revocation counts independently per repository ID under caller RLS (SECURITY INVOKER).';
