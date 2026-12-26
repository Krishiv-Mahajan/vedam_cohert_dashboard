-- Evidence writer: the two upserts commit together, stay idempotent on the
-- GitHub identifiers, and are executable only by the service role.
--
-- Run against a database with the migrations applied:
--   psql "$URI" -v ON_ERROR_STOP=1 -f supabase/tests/pull-requests/evidence_writer.sql

begin;

-- One actor with an active grant (authorized staff) and one with nothing.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000e1', 'recorder@test.local'),
  ('00000000-0000-0000-0000-0000000000e2', 'outsider@test.local'),
  ('00000000-0000-0000-0000-0000000000e3', 'chair@test.local');

-- Profiles are created by the trigger on auth.users.

insert into public.role_grants (user_id, role, scope_type, status, reason, requested_by, decided_by, decided_at)
values ('00000000-0000-0000-0000-0000000000e1', 'verification_lead', 'global', 'active', 'fixture',
        '00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000000e3', now());

set local role service_role;



create temporary table first_call on commit drop as
select * from public.record_github_evidence(
  '00000000-0000-0000-0000-0000000000e1'::uuid,
  jsonb_build_object(
    'github_repo_id', 771001,
    'full_name', 'example/public-repo',
    'html_url', 'https://github.com/example/public-repo',
    'is_archived', false,
    'is_public', true,
    'last_synced_at', '2026-12-14T14:00:00Z'
  ),
  jsonb_build_object(
    'github_pr_id', 990001,
    'number', 7,
    'title', 'Add the evidence writer',
    'html_url', 'https://github.com/example/public-repo/pull/7',
    'author_github_user_id', 42,
    'state', 'open',
    'merged_at', null,
    'closed_at', null,
    'merge_commit_sha', null,
    'last_synced_at', '2026-12-14T14:00:00Z'
  )
);

do $$
declare
  v_repository uuid;
  v_pull_request uuid;
begin
  select repository_id, pull_request_id into v_repository, v_pull_request
  from first_call;

  if v_repository is null or v_pull_request is null then
    raise exception 'Test 1 failed: the writer returned no identifiers';
  end if;

  if not exists (
    select 1 from public.repositories
    where id = v_repository and github_repo_id = 771001
  ) then
    raise exception 'Test 1 failed: the repository row was not recorded';
  end if;

  if not exists (
    select 1 from public.pull_requests
    where id = v_pull_request
      and repository_id = v_repository
      and github_pr_id = 990001
      and number = 7
  ) then
    raise exception 'Test 1 failed: the pull request row was not recorded against that repository';
  end if;

  raise notice 'ok: one call records the repository and the pull request together';
end $$;

-- A repeated call is idempotent: same rows, refreshed facts, sync state kept.
update public.pull_requests set sync_status = 'retrying', last_sync_error = 'previous failure'
where github_pr_id = 990001;

do $$
declare
  v_first_repository uuid;
  v_first_pull_request uuid;
  v_repository uuid;
  v_pull_request uuid;
  v_sync_status public.sync_status;
  v_sync_error text;
begin
  select repository_id, pull_request_id into v_first_repository, v_first_pull_request
  from first_call;

  select * into v_repository, v_pull_request
  from public.record_github_evidence(
    '00000000-0000-0000-0000-0000000000e1'::uuid,
    jsonb_build_object(
      'github_repo_id', 771001,
      'full_name', 'example/public-repo',
      'html_url', 'https://github.com/example/public-repo',
      'is_archived', true,
      'is_public', true,
      'last_synced_at', '2026-12-14T15:00:00Z'
    ),
    jsonb_build_object(
      'github_pr_id', 990001,
      'number', 7,
      'title', 'Add the evidence writer (renamed)',
      'html_url', 'https://github.com/example/public-repo/pull/7',
      'author_github_user_id', 42,
      'state', 'open',
      'merged_at', null,
      'closed_at', null,
      'merge_commit_sha', null,
      'last_synced_at', '2026-12-14T15:00:00Z'
    )
  );

  if v_repository <> v_first_repository or v_pull_request <> v_first_pull_request then
    raise exception 'Test 2 failed: a repeated call created new rows instead of returning the same ones';
  end if;

  if (select count(*) from public.repositories where github_repo_id = 771001) <> 1 then
    raise exception 'Test 2 failed: the repository was duplicated';
  end if;

  select sync_status, last_sync_error into v_sync_status, v_sync_error
  from public.pull_requests where id = v_first_pull_request;

  if (select title from public.pull_requests where id = v_first_pull_request)
      <> 'Add the evidence writer (renamed)' then
    raise exception 'Test 2 failed: the GitHub facts were not refreshed';
  end if;

  if v_sync_status <> 'retrying' or v_sync_error <> 'previous failure' then
    raise exception 'Test 2 failed: a repeated paste overwrote the integration sync state';
  end if;

  raise notice 'ok: a repeated call is idempotent and leaves the sync state alone';
end $$;

-- The issue a pull request closes is recorded with it, and a later call that
-- says nothing about an issue keeps the one already stored.
do $$
declare
  v_pull_request uuid;
begin
  perform public.record_github_evidence(
    '00000000-0000-0000-0000-0000000000e1'::uuid,
    jsonb_build_object(
      'github_repo_id', 771001,
      'full_name', 'example/public-repo',
      'html_url', 'https://github.com/example/public-repo',
      'is_archived', false,
      'is_public', true,
      'last_synced_at', '2026-12-14T15:00:00Z'
    ),
    jsonb_build_object(
      'github_pr_id', 990001,
      'number', 7,
      'title', 'Add the evidence writer (renamed)',
      'html_url', 'https://github.com/example/public-repo/pull/7',
      'author_github_user_id', 42,
      'state', 'open',
      'merged_at', null,
      'closed_at', null,
      'merge_commit_sha', null,
      'last_synced_at', '2026-12-14T15:00:00Z',
      'linked_issue', jsonb_build_object('number', 12, 'title', 'Fix the export', 'state', 'open'),
      'linked_issue_number', 12,
      'linked_issue_state', 'present'
    )
  );

  select id into v_pull_request from public.pull_requests where github_pr_id = 990001;

  if (select linked_issue from public.pull_requests where id = v_pull_request)
      is distinct from jsonb_build_object('number', 12, 'title', 'Fix the export', 'state', 'open') then
    raise exception 'Test 2b failed: the linked issue was not recorded with the pull request';
  end if;

  perform public.record_github_evidence(
    '00000000-0000-0000-0000-0000000000e1'::uuid,
    jsonb_build_object(
      'github_repo_id', 771001,
      'full_name', 'example/public-repo',
      'html_url', 'https://github.com/example/public-repo',
      'is_archived', false,
      'is_public', true,
      'last_synced_at', '2026-12-14T16:00:00Z'
    ),
    jsonb_build_object(
      'github_pr_id', 990001,
      'number', 7,
      'title', 'Add the evidence writer (renamed)',
      'html_url', 'https://github.com/example/public-repo/pull/7',
      'author_github_user_id', 42,
      'state', 'open',
      'merged_at', null,
      'closed_at', null,
      'merge_commit_sha', null,
      'last_synced_at', '2026-12-14T16:00:00Z'
    )
  );

  if (select linked_issue from public.pull_requests where id = v_pull_request) is null then
    raise exception 'Test 2c failed: a refresh whose issue read failed erased the stored one';
  end if;

  -- 2d: GitHub confirmed the pull request no longer closes an issue, so the
  -- stored summary must go rather than be resurrected by the next cache hit.
  perform public.record_github_evidence(
    '00000000-0000-0000-0000-0000000000e1'::uuid,
    jsonb_build_object(
      'github_repo_id', 771001,
      'full_name', 'example/public-repo',
      'html_url', 'https://github.com/example/public-repo',
      'is_archived', false,
      'is_public', true,
      'last_synced_at', '2026-12-14T17:00:00Z'
    ),
    jsonb_build_object(
      'github_pr_id', 990001,
      'number', 7,
      'title', 'Add the evidence writer (renamed)',
      'html_url', 'https://github.com/example/public-repo/pull/7',
      'author_github_user_id', 42,
      'state', 'open',
      'merged_at', null,
      'closed_at', null,
      'merge_commit_sha', null,
      'last_synced_at', '2026-12-14T17:00:00Z',
      'linked_issue', null,
      'linked_issue_state', 'absent'
    )
  );

  if (select linked_issue from public.pull_requests where id = v_pull_request) is not null then
    raise exception 'Test 2d failed: a confirmed absence kept the removed issue';
  end if;

  -- 2e: a later read that does find an issue records it again.
  perform public.record_github_evidence(
    '00000000-0000-0000-0000-0000000000e1'::uuid,
    jsonb_build_object(
      'github_repo_id', 771001,
      'full_name', 'example/public-repo',
      'html_url', 'https://github.com/example/public-repo',
      'is_archived', false,
      'is_public', true,
      'last_synced_at', '2026-12-14T18:00:00Z'
    ),
    jsonb_build_object(
      'github_pr_id', 990001,
      'number', 7,
      'title', 'Add the evidence writer (renamed)',
      'html_url', 'https://github.com/example/public-repo/pull/7',
      'author_github_user_id', 42,
      'state', 'open',
      'merged_at', null,
      'closed_at', null,
      'merge_commit_sha', null,
      'last_synced_at', '2026-12-14T18:00:00Z',
      'linked_issue', jsonb_build_object('number', 14, 'title', 'Second issue', 'state', 'closed'),
      'linked_issue_number', 14,
      'linked_issue_state', 'present'
    )
  );

  if (select linked_issue from public.pull_requests where id = v_pull_request)
      is distinct from jsonb_build_object('number', 14, 'title', 'Second issue', 'state', 'closed') then
    raise exception 'Test 2e failed: a present issue was not recorded after a confirmed absence';
  end if;

  -- 2f: a failed read after that keeps what 2e recorded.
  perform public.record_github_evidence(
    '00000000-0000-0000-0000-0000000000e1'::uuid,
    jsonb_build_object(
      'github_repo_id', 771001,
      'full_name', 'example/public-repo',
      'html_url', 'https://github.com/example/public-repo',
      'is_archived', false,
      'is_public', true,
      'last_synced_at', '2026-12-14T19:00:00Z'
    ),
    jsonb_build_object(
      'github_pr_id', 990001,
      'number', 7,
      'title', 'Add the evidence writer (renamed)',
      'html_url', 'https://github.com/example/public-repo/pull/7',
      'author_github_user_id', 42,
      'state', 'open',
      'merged_at', null,
      'closed_at', null,
      'merge_commit_sha', null,
      'last_synced_at', '2026-12-14T19:00:00Z',
      'linked_issue_state', 'unknown'
    )
  );

  if (select linked_issue from public.pull_requests where id = v_pull_request)
      is distinct from jsonb_build_object('number', 14, 'title', 'Second issue', 'state', 'closed') then
    raise exception 'Test 2f failed: an unknown issue read changed the stored issue';
  end if;

  raise notice 'ok: the linked issue is recorded, survives a failed read, and is cleared only when GitHub confirms it is gone';
end $$;

-- Two requests can be in flight at once, and the slower one carries what GitHub
-- said earlier. An older observation never overwrites newer evidence, and the
-- stale submission still answers with the rows that stand.
do $$
declare
  v_repository jsonb := jsonb_build_object(
    'github_repo_id', 771005,
    'full_name', 'example/out-of-order',
    'html_url', 'https://github.com/example/out-of-order',
    'is_archived', false,
    'is_public', true,
    'last_synced_at', '2026-12-15T10:00:02Z'
  );
  v_newer jsonb := jsonb_build_object(
    'github_pr_id', 990005,
    'number', 9,
    'title', 'Newer read',
    'html_url', 'https://github.com/example/out-of-order/pull/9',
    'author_github_user_id', 42,
    'state', 'open',
    'merged_at', null,
    'closed_at', null,
    'merge_commit_sha', null,
    'last_synced_at', '2026-12-15T10:00:02Z',
    'linked_issue', jsonb_build_object('number', 12, 'title', 'Fix the export', 'state', 'open'),
    'linked_issue_number', 12,
    'linked_issue_state', 'present'
  );
  v_older jsonb := jsonb_build_object(
    'github_pr_id', 990005,
    'number', 9,
    'title', 'Older read',
    'html_url', 'https://github.com/example/out-of-order/pull/9',
    'author_github_user_id', 42,
    'state', 'open',
    'merged_at', null,
    'closed_at', null,
    'merge_commit_sha', null,
    'last_synced_at', '2026-12-15T10:00:01Z',
    'linked_issue', jsonb_build_object('number', 12, 'title', 'Fix the export', 'state', 'open'),
    'linked_issue_number', 12,
    'linked_issue_state', 'present'
  );
  v_newer_id uuid;
  v_older_id uuid;
begin
  select pull_request_id into v_newer_id
  from public.record_github_evidence('00000000-0000-0000-0000-0000000000e1'::uuid, v_repository, v_newer);

  select pull_request_id into v_older_id
  from public.record_github_evidence('00000000-0000-0000-0000-0000000000e1'::uuid, v_repository, v_older);

  if v_older_id is distinct from v_newer_id then
    raise exception 'Test 3 failed: a stale submission created or returned a different row';
  end if;

  if (select title from public.pull_requests where id = v_newer_id) <> 'Newer read' then
    raise exception 'Test 3 failed: an older observation overwrote newer evidence';
  end if;

  if (select last_synced_at from public.pull_requests where id = v_newer_id)
      <> '2026-12-15T10:00:02Z'::timestamptz then
    raise exception 'Test 3 failed: the observation time went backwards';
  end if;

  if (select linked_issue from public.pull_requests where id = v_newer_id)
      is distinct from jsonb_build_object('number', 12, 'title', 'Fix the export', 'state', 'open') then
    raise exception 'Test 3 failed: the linked issue was changed by an older observation';
  end if;

  raise notice 'ok: an older observation does not overwrite newer evidence, and the stale submission returns the current row';
end $$;

-- A linked issue state that is neither of the three is refused, and a present
-- state that carries no issue is refused rather than stored as a silent clear.
do $$
declare
  v_repository jsonb := jsonb_build_object(
    'github_repo_id', 771002,
    'full_name', 'example/other-public-repo',
    'html_url', 'https://github.com/example/other-public-repo',
    'is_archived', false,
    'is_public', true,
    'last_synced_at', '2026-12-14T20:00:00Z'
  );
  v_pull_request jsonb := jsonb_build_object(
    'github_pr_id', 990002,
    'number', 8,
    'title', 'Refuse a bad linked issue state',
    'html_url', 'https://github.com/example/other-public-repo/pull/8',
    'author_github_user_id', 42,
    'state', 'open',
    'merged_at', null,
    'closed_at', null,
    'merge_commit_sha', null,
    'last_synced_at', '2026-12-14T20:00:00Z',
    'linked_issue_state', 'maybe'
  );
begin
  begin
    perform public.record_github_evidence(
      '00000000-0000-0000-0000-0000000000e1'::uuid, v_repository, v_pull_request);
    raise exception 'Test 2g failed: an unknown linked issue state was accepted';
  exception when sqlstate '22023' then
    null;
  end;

  v_pull_request := jsonb_set(v_pull_request, '{linked_issue_state}', '"present"');
  begin
    perform public.record_github_evidence(
      '00000000-0000-0000-0000-0000000000e1'::uuid, v_repository, v_pull_request);
    raise exception 'Test 2h failed: a present state with no issue was accepted';
  exception when sqlstate '22023' then
    null;
  end;

  raise notice 'ok: a linked issue state outside the three is refused, and present without an issue is refused';
end $$;

-- A pull request that cannot be recorded leaves no repository behind.
do $$
begin
  begin
    perform public.record_github_evidence(
      '00000000-0000-0000-0000-0000000000e1'::uuid,
      jsonb_build_object(
        'github_repo_id', 771002,
        'full_name', 'example/second-repo',
        'html_url', 'https://github.com/example/second-repo',
        'is_archived', false,
      'is_public', true,
    'is_public', true,
        'last_synced_at', '2026-12-14T14:00:00Z'
      ),
      jsonb_build_object(
        'github_pr_id', 990002,
        'number', 8,
        'title', 'Claims a merge it cannot prove',
        'html_url', 'https://github.com/example/second-repo/pull/8',
        'author_github_user_id', 42,
        'state', 'merged',
        'merged_at', null,
        'closed_at', null,
        'merge_commit_sha', null,
        'last_synced_at', '2026-12-14T14:00:00Z'
      )
    );
    raise exception 'Test 3 failed: a merged pull request with no merged_at was accepted';
  exception
    when check_violation then
      null;
  end;

  if exists (select 1 from public.repositories where github_repo_id = 771002) then
    raise exception 'Test 3 failed: the repository row survived a failed pull request upsert';
  end if;

  if exists (select 1 from public.pull_requests where github_pr_id = 990002) then
    raise exception 'Test 3 failed: a rejected pull request was recorded anyway';
  end if;

  raise notice 'ok: a failed pull request upsert rolls the repository upsert back';
end $$;


-- An actor with neither an active membership nor a role grant is refused.
do $$
begin
  begin
    perform public.record_github_evidence(
      '00000000-0000-0000-0000-0000000000e2'::uuid,
      jsonb_build_object(
        'github_repo_id', 771003,
        'full_name', 'example/third-repo',
        'html_url', 'https://github.com/example/third-repo',
        'is_archived', false,
      'is_public', true,
    'is_public', true,
        'last_synced_at', '2026-12-14T14:00:00Z'
      ),
      jsonb_build_object(
        'github_pr_id', 990003,
        'number', 9,
        'title', 'Evidence from nobody',
        'html_url', 'https://github.com/example/third-repo/pull/9',
        'author_github_user_id', 42,
        'state', 'open',
        'merged_at', null,
        'closed_at', null,
        'merge_commit_sha', null,
        'last_synced_at', '2026-12-14T14:00:00Z'
      )
    );
    raise exception 'Test 5 failed: an actor with no authority recorded evidence';
  exception
    when insufficient_privilege then
      null;
  end;

  if exists (select 1 from public.repositories where github_repo_id = 771003) then
    raise exception 'Test 5 failed: the refused call still wrote a repository';
  end if;

  raise notice 'ok: an actor without an active grant or membership is refused';
end $$;


-- A repository that is not public is refused, whatever else the payload says.
do $$
begin
  begin
    perform public.record_github_evidence(
      '00000000-0000-0000-0000-0000000000e1'::uuid,
      jsonb_build_object(
        'github_repo_id', 771004,
        'full_name', 'example/private-repo',
        'html_url', 'https://github.com/example/private-repo',
        'is_archived', false,
        'is_public', false,
        'last_synced_at', '2026-12-14T14:00:00Z'
      ),
      jsonb_build_object(
        'github_pr_id', 990004,
        'number', 10,
        'title', 'Evidence from a private repository',
        'html_url', 'https://github.com/example/private-repo/pull/10',
        'author_github_user_id', 42,
        'state', 'open',
        'merged_at', null,
        'closed_at', null,
        'merge_commit_sha', null,
        'last_synced_at', '2026-12-14T14:00:00Z'
      )
    );
    raise exception 'Test 6 failed: a private repository was recorded as evidence';
  exception
    when insufficient_privilege then
      null;
  end;

  if exists (select 1 from public.repositories where github_repo_id = 771004) then
    raise exception 'Test 6 failed: the refused call wrote a private repository';
  end if;

  raise notice 'ok: a private repository is refused before anything is written';
end $$;

reset role;

-- A member session cannot reach the writer directly.
set local role authenticated;

do $$
begin
  begin
    perform public.record_github_evidence('00000000-0000-0000-0000-0000000000e1'::uuid, '{}'::jsonb, '{}'::jsonb);
    raise exception 'Test 4 failed: a member session executed the evidence writer';
  exception
    when insufficient_privilege then
      null;
  end;

  raise notice 'ok: a member session cannot call the evidence writer directly';
end $$;

reset role;

rollback;
