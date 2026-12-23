-- Co-authors are evidence, not a note.
--
-- `pull_request_coauthors` and its read policies were written with F12, but
-- nothing ever wrote a row: a pull request with co-authors was attributed to its
-- author alone, so a co-author could not record it, because the attribution gate
-- refuses a pull request the caller does not own, and could not claim it either.
-- The read policy already treats a co-author as an author, so the missing piece
-- was the write.
--
-- Co-authors come from the `Co-authored-by:` trailers on the pull request's
-- commits, which is the only place GitHub states them. They are written inside
-- the existing evidence writer, in the same transaction as the pull request, so
-- a partial attribution cannot be stored.
--
-- The second half is the claim side. `claims: members create own` only checks
-- that the claimant owns the membership it names, so any member could claim any
-- pull request. A claim now has to come from the pull request's author or one of
-- its co-authors. The check is scoped to writes through the API, the same way
-- the portfolio publication guard is, so direct fixtures and staff repairs are
-- not caught by it.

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
-- The OUT parameters share their names with columns of the tables written here,
-- and the co-author write below has to name those columns. Resolve unqualified
-- names to the column, as every other function in this schema does.
#variable_conflict use_column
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

  -- Co-authors are part of the same write, so a pull request cannot be stored
  -- with half an attribution. The payload carries the key only when the commit
  -- read succeeded: absent means the read failed and what is stored stays as it
  -- is, present means this list is the whole answer, including an empty one.
  -- Manual rows are never touched.
  if jsonb_typeof(p_pull_request -> 'coauthors') = 'array' then
    delete from public.pull_request_coauthors c
    where c.pull_request_id = v_pull_request
      and c.source = 'commit_trailer'
      and c.github_user_id not in (
        select jsonb_array_elements_text(p_pull_request -> 'coauthors')::bigint
      );

    insert into public.pull_request_coauthors (pull_request_id, github_user_id, source)
    select v_pull_request, ids.github_user_id, 'commit_trailer'
    from (
      select jsonb_array_elements_text(p_pull_request -> 'coauthors')::bigint as github_user_id
    ) ids
    where ids.github_user_id > 0
      and ids.github_user_id <> (p_pull_request ->> 'author_github_user_id')::bigint
    on conflict (pull_request_id, github_user_id) do nothing;
  end if;

  return query select v_repository, v_pull_request;
end;
$$;


-- The claimant must be the author or a co-author of the pull request.
create function private.assert_claim_attribution()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not private.is_api_write() then
    return new;
  end if;

  if not exists (
    select 1
    from public.pull_requests pr
    join public.cohort_memberships m on m.id = new.claimant_membership_id
    join public.github_accounts ga
      on ga.user_id = m.user_id and ga.status = 'active'
    where pr.id = new.pull_request_id
      and (
        pr.author_github_user_id = ga.github_user_id
        or exists (
          select 1 from public.pull_request_coauthors c
          where c.pull_request_id = pr.id and c.github_user_id = ga.github_user_id
        )
      )
  ) then
    raise exception 'Only the pull request author or a co-author can claim it'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

comment on function private.assert_claim_attribution() is
  'A claim comes from the pull request author or a co-author, through the API.';

create trigger contribution_claims_attribution_guard
before insert on public.contribution_claims
for each row execute function private.assert_claim_attribution();
