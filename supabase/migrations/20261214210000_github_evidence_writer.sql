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

create function public.record_github_evidence(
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

  insert into public.repositories (
    github_repo_id, full_name, html_url, is_archived,
    sync_status, last_synced_at, last_sync_error
  )
  values (
    (p_repository->>'github_repo_id')::bigint,
    p_repository->>'full_name',
    p_repository->>'html_url',
    coalesce((p_repository->>'is_archived')::boolean, false),
    'ok',
    v_synced_at,
    null
  )
  on conflict (github_repo_id) do update
    set full_name = excluded.full_name,
        html_url = excluded.html_url,
        is_archived = excluded.is_archived,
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

comment on function public.record_github_evidence(jsonb, jsonb) is
  'Evidence-only GitHub ingestion. Service role only: the member check happens in the route, on the signed-in session.';

revoke all on function public.record_github_evidence(jsonb, jsonb) from public;
revoke all on function public.record_github_evidence(jsonb, jsonb) from anon;
revoke all on function public.record_github_evidence(jsonb, jsonb) from authenticated;
grant execute on function public.record_github_evidence(jsonb, jsonb) to service_role;
