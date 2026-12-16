-- One evidence-only writer for GitHub pull request ingestion.
--
-- Before this, the route handler made two service-role writes: the repository
-- and then the pull request. A failure between them left a repository row with
-- nothing pointing at it, and nothing in the database knew who was writing.
--
-- This function does both upserts in one statement body, so they succeed or fail
-- together, keeps the GitHub-identifier idempotency (a repeated paste returns the
-- same rows), and refreshes the GitHub facts on an existing row without touching
-- sync state, which belongs to the integration and not to a member's paste.
--
-- It is executable only by the service role. A member session cannot call it:
-- authorization for the member stays in the route, on the signed-in session,
-- before this function is reached.

-- Who may record evidence.
--
-- The route already checks the session, but the database command is reachable by
-- anything holding the service role, so it checks the actor it is told about as
-- well: an active cohort member, or a profile holding an active role grant.
-- GitHub-sourced evidence still enters only here, through the trusted
-- integration path; a member session cannot execute this function at all.
create or replace function private.assert_evidence_recording_authority(p_actor uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_actor is null then
    raise exception 'Recording evidence requires the member it belongs to'
      using errcode = '42501';
  end if;

  if exists (
    select 1 from public.cohort_memberships m
    where m.user_id = p_actor and m.status = 'active'
  ) then
    return;
  end if;

  if exists (
    select 1 from public.role_grants g
    where g.user_id = p_actor
      and g.status = 'active'
      and g.valid_from <= now()
      and (g.valid_until is null or g.valid_until > now())
  ) then
    return;
  end if;

  raise exception 'Only active cohort members and authorized staff can record pull request evidence'
    using errcode = '42501';
end;
$$;

-- Evidence is recorded from public repositories only. The column makes that
-- checkable after the fact as well as at write time, and lets the reuse path
-- refuse a row recorded before this rule existed.
alter table public.repositories
  add column if not exists is_public boolean not null default false;

create function public.record_github_evidence(
  p_actor uuid,
  p_repository jsonb,
  p_pull_request jsonb
)
returns table (repository_id uuid, pull_request_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_synced_at timestamptz := coalesce((p_repository->>'last_synced_at')::timestamptz, now());
  v_repository uuid;
  v_pull_request uuid;
begin
  if p_repository is null or p_pull_request is null then
    raise exception 'Both a repository and a pull request are required'
      using errcode = '22023';
  end if;

  perform private.assert_evidence_recording_authority(p_actor);

  if coalesce((p_repository->>'is_public')::boolean, false) is not true then
    raise exception 'Only public repositories can be recorded as evidence'
      using errcode = '42501';
  end if;

  insert into public.repositories (
    github_repo_id, full_name, html_url, is_archived, is_public,
    sync_status, last_synced_at, last_sync_error
  )
  values (
    (p_repository->>'github_repo_id')::bigint,
    p_repository->>'full_name',
    p_repository->>'html_url',
    coalesce((p_repository->>'is_archived')::boolean, false),
    true,
    'ok',
    v_synced_at,
    null
  )
  on conflict (github_repo_id) do update
    set full_name = excluded.full_name,
        html_url = excluded.html_url,
        is_archived = excluded.is_archived,
        is_public = excluded.is_public,
        last_synced_at = excluded.last_synced_at
  returning id into v_repository;

  insert into public.pull_requests (
    repository_id, github_pr_id, number, title, html_url,
    author_github_user_id, state, merged_at, closed_at, merge_commit_sha,
    sync_status, last_synced_at, last_sync_error
  )
  values (
    v_repository,
    (p_pull_request->>'github_pr_id')::bigint,
    (p_pull_request->>'number')::integer,
    p_pull_request->>'title',
    p_pull_request->>'html_url',
    (p_pull_request->>'author_github_user_id')::bigint,
    (p_pull_request->>'state')::public.pull_request_state,
    nullif(p_pull_request->>'merged_at', '')::timestamptz,
    nullif(p_pull_request->>'closed_at', '')::timestamptz,
    nullif(p_pull_request->>'merge_commit_sha', ''),
    'ok',
    v_synced_at,
    null
  )
  on conflict (github_pr_id) do update
    set repository_id = excluded.repository_id,
        number = excluded.number,
        title = excluded.title,
        html_url = excluded.html_url,
        author_github_user_id = excluded.author_github_user_id,
        state = excluded.state,
        merged_at = excluded.merged_at,
        closed_at = excluded.closed_at,
        merge_commit_sha = excluded.merge_commit_sha,
        last_synced_at = excluded.last_synced_at
  returning id into v_pull_request;

  return query select v_repository, v_pull_request;
end;
$$;

comment on function public.record_github_evidence(uuid, jsonb, jsonb) is
  'Evidence-only GitHub ingestion. Service role only, and the actor it names must be an active member or authorized staff.';

revoke all on function public.record_github_evidence(uuid, jsonb, jsonb) from public;
revoke all on function public.record_github_evidence(uuid, jsonb, jsonb) from anon;
revoke all on function public.record_github_evidence(uuid, jsonb, jsonb) from authenticated;
grant execute on function public.record_github_evidence(uuid, jsonb, jsonb) to service_role;
