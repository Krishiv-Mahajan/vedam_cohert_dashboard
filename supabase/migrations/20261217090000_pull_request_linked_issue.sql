-- The issue a pull request closes is part of the evidence we read from GitHub,
-- so it is stored with the pull request rather than kept only in the response.
--
-- The ingestion route answers a repeated paste from its own rows inside a short
-- reuse window, and that answer used to carry no linked issue at all: the issue
-- a fresh lookup had just reported disappeared the second time the same URL was
-- pasted. Storing it makes a cached answer and a fresh read say the same thing.

alter table public.pull_requests
  add column linked_issue jsonb,
  add column linked_issue_number integer,
  add column linked_issue_state text;

comment on column public.pull_requests.linked_issue is
  'The issue the pull request closes, as GitHub reported it: number, title and state. Null when the pull request names none, including after a refresh confirmed the reference was removed.';

comment on column public.pull_requests.linked_issue_number is
  'The issue number the pull request body currently names, whether or not the issue read succeeded. Null when the body names none.';

comment on column public.pull_requests.linked_issue_state is
  'What the last read established about the issue: present, absent, or unknown when the issue read failed. A stored summary is only current while this is present.';

alter table public.pull_requests
  add constraint pull_requests_linked_issue_state_check
  check (
    linked_issue_state is null
    or linked_issue_state in ('present', 'absent', 'unknown')
  );

alter table public.pull_requests
  add constraint pull_requests_linked_issue_shape
  check (
    linked_issue is null
    or (
      jsonb_typeof(linked_issue) = 'object'
      and linked_issue ? 'number'
      and linked_issue ? 'title'
      and linked_issue ? 'state'
    )
  );

create or replace function public.record_github_evidence(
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
  -- The pull request carries its own observation time: it is the moment its
  -- facts were read, and it decides whether this write is newer than the row.
  v_pull_request_synced_at timestamptz := coalesce((p_pull_request->>'last_synced_at')::timestamptz, v_synced_at);
  v_repository uuid;
  v_pull_request uuid;
  v_linked_issue jsonb;
  v_issue_state text;
  v_issue_number integer;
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

  -- The linked issue travels with the pull request it belongs to, and the
  -- payload states what the read established about it. A confirmed absence is a
  -- real answer and clears the stored issue; a failed read is not, and leaves it
  -- alone. A state that is neither is refused rather than guessed at.
  v_issue_state := coalesce(p_pull_request->>'linked_issue_state', 'unknown');

  if v_issue_state not in ('present', 'absent', 'unknown') then
    raise exception 'Unknown linked issue state: %', v_issue_state
      using errcode = '22023';
  end if;

  v_linked_issue := case
    when jsonb_typeof(p_pull_request->'linked_issue') = 'object' then p_pull_request->'linked_issue'
    else null
  end;

  v_issue_number := nullif(p_pull_request->>'linked_issue_number', '')::integer;

  if v_issue_state = 'present' and v_linked_issue is null then
    raise exception 'A present linked issue must carry the issue itself'
      using errcode = '22023';
  end if;

  if v_issue_state = 'present' and v_issue_number is null then
    raise exception 'A present linked issue must carry the number it belongs to'
      using errcode = '22023';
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
    where excluded.last_synced_at >= coalesce(public.repositories.last_synced_at, '-infinity'::timestamptz)
  returning id into v_repository;

  -- A write older than what is stored loses, and the caller still gets the
  -- rows that stand so a stale submission answers with the current evidence.
  if v_repository is null then
    select id into v_repository from public.repositories
    where github_repo_id = (p_repository->>'github_repo_id')::bigint;
  end if;

  insert into public.pull_requests (
    repository_id, github_pr_id, number, title, html_url,
    author_github_user_id, state, merged_at, closed_at, merge_commit_sha,
    sync_status, last_synced_at, last_sync_error, linked_issue,
    linked_issue_number, linked_issue_state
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
    v_pull_request_synced_at,
    null,
    v_linked_issue,
    case when v_issue_state = 'absent' then null else v_issue_number end,
    v_issue_state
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
        last_synced_at = excluded.last_synced_at,
        linked_issue = case v_issue_state
          when 'present' then v_linked_issue
          when 'absent' then null
          else public.pull_requests.linked_issue
        end,
        linked_issue_number = case v_issue_state
          when 'absent' then null
          else coalesce(v_issue_number, public.pull_requests.linked_issue_number)
        end,
        linked_issue_state = v_issue_state
    -- An older observation never overwrites newer evidence. Two requests can be
    -- in flight at once and the slower one can carry what GitHub said earlier.
    -- An equal timestamp is the same observation moment, so it is applied.
    where excluded.last_synced_at >= coalesce(public.pull_requests.last_synced_at, '-infinity'::timestamptz)
  returning id into v_pull_request;

  if v_pull_request is null then
    select id into v_pull_request from public.pull_requests
    where github_pr_id = (p_pull_request->>'github_pr_id')::bigint;
  end if;

  return query select v_repository, v_pull_request;
end;
$$;

comment on function public.record_github_evidence(uuid, jsonb, jsonb) is
  'Records a repository and one pull request as contribution evidence in a single command, including the issue the pull request closes.';

revoke all on function public.record_github_evidence(uuid, jsonb, jsonb) from public;
revoke all on function public.record_github_evidence(uuid, jsonb, jsonb) from anon;
revoke all on function public.record_github_evidence(uuid, jsonb, jsonb) from authenticated;
grant execute on function public.record_github_evidence(uuid, jsonb, jsonb) to service_role;
