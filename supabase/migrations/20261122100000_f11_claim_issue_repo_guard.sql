-- F11 Gap 1 & policy/concurrency hardening:
--
-- 1. private.resolve_issue_claim_days(p_at): fails closed when no approved or
--    still-effective superseded `issue_claims` policy exists, when `claim_days`
--    is in `unresolved_keys`, or when `claim_days` is not a positive JSON integer.
-- 2. public.claim_issue(...): acquires locks in canonical order:
--      cohort_memberships (FOR SHARE)
--      -> repositories (FOR SHARE)
--      -> curated_issues (FOR UPDATE)
--      -> issue_claims writes
--    Rationale:
--    - FOR SHARE on cohort_memberships blocks concurrent status transitions
--      (pause/graduation take FOR NO KEY UPDATE) while allowing parallel claims
--      by the same active member across different issues.
--    - Parent-before-child ordering (repositories FOR SHARE -> curated_issues
--      FOR UPDATE) blocks concurrent repository archive/deletion transitions
--      (which acquire FOR NO KEY UPDATE on repositories) without serializing
--      distinct issues in the same repository and without deadlock risk.
--    - Future F33 repository/issue sync writers must preserve the parent-first
--      locking order (`repositories` before `curated_issues`).
--
-- Security note: preserves 20261115120000_security_private_execute.sql;
-- private.resolve_issue_claim_days() is callable only by postgres/service_role
-- and SECURITY DEFINER command functions.

create or replace function private.resolve_issue_claim_days(
  p_at timestamptz default now()
)
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_policy public.policy_versions;
  v_raw jsonb;
  v_num numeric;
begin
  v_policy := private.active_policy_version('issue_claims', p_at);
  v_raw := private.policy_value(v_policy.id, array['claim_days']);

  if jsonb_typeof(v_raw) is distinct from 'number' then
    raise exception 'issue_claims.claim_days must be a positive integer';
  end if;

  v_num := (v_raw #>> '{}')::numeric;

  if v_num <= 0 or v_num <> trunc(v_num) or v_num > 2147483647 then
    raise exception 'issue_claims.claim_days must be a positive integer';
  end if;

  return v_num::integer;
end;
$$;

revoke execute on function private.resolve_issue_claim_days(timestamptz) from public, anon, authenticated;
grant execute on function private.resolve_issue_claim_days(timestamptz) to service_role;

create or replace function public.claim_issue(
  p_issue_id uuid,
  p_membership_id uuid,
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_days integer;
  v_repo_id uuid;
  v_locked_repo_id uuid;
  v_issue_status public.curated_issue_status;
  v_repo_archived boolean;
  v_repo_deleted boolean;
  v_id uuid;
begin
  if not private.owns_membership(p_membership_id) then
    raise exception 'Claims are made from your own membership' using errcode = '42501';
  end if;

  perform 1
  from public.cohort_memberships
  where id = p_membership_id
    and status = 'active'
  for share;

  if not found then
    raise exception 'Only active members can claim issues';
  end if;

  v_days := private.resolve_issue_claim_days();

  select repository_id
  into v_repo_id
  from public.curated_issues
  where id = p_issue_id;

  if not found then
    raise exception 'Issue % is not open', p_issue_id;
  end if;

  -- Lock parent repository row (FOR SHARE) before child curated_issues row
  -- (FOR UPDATE) to prevent concurrent archive/delete races without deadlock.
  select is_archived, is_deleted
  into v_repo_archived, v_repo_deleted
  from public.repositories
  where id = v_repo_id
  for share;

  if not found then
    raise exception 'Issue % is not open', p_issue_id;
  end if;

  select status, repository_id
  into v_issue_status, v_locked_repo_id
  from public.curated_issues
  where id = p_issue_id
  for update;

  if not found or v_issue_status <> 'open' then
    raise exception 'Issue % is not open', p_issue_id;
  end if;

  if v_locked_repo_id is distinct from v_repo_id then
    raise exception 'Issue % changed repository during claim', p_issue_id;
  end if;

  if v_repo_deleted then
    raise exception 'Cannot claim an issue in a deleted repository';
  end if;

  if v_repo_archived then
    raise exception 'Cannot claim an issue in an archived repository';
  end if;

  update public.issue_claims
  set status = 'expired', ended_at = now()
  where issue_id = p_issue_id and status = 'active' and expires_at <= now();

  insert into public.issue_claims (issue_id, membership_id, note, expires_at)
  values (p_issue_id, p_membership_id, p_note, now() + make_interval(days => v_days))
  returning id into v_id;

  return v_id;
end;
$$;
