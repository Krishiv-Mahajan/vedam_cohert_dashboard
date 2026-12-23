-- F12 co-author evidence and claims. Fixtures exist only within this rollback
-- transaction.
--
-- Co-authors are written by the same command that writes the pull request, so a
-- partial attribution cannot be stored, and a claim has to come from the author
-- or a co-author rather than from any member who names their own membership.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

-- FIXTURE ONLY. Rollback transaction or disposable database; never a seed.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'gov1@test.local'),
  ('00000000-0000-0000-0000-0000000000a2', 'gov2@test.local'),
  ('00000000-0000-0000-0000-0000000000b1', 'author@test.local'),
  ('00000000-0000-0000-0000-0000000000b2', 'coauthor@test.local'),
  ('00000000-0000-0000-0000-0000000000b3', 'outsider@test.local')
on conflict (id) do nothing;

insert into public.role_grants (user_id, role, scope_type, is_senior, reason, requested_by, status, decided_by, decided_at)
select u, r::public.app_role, 'global', false, 'fixture',
       '00000000-0000-0000-0000-0000000000a1', 'active',
       '00000000-0000-0000-0000-0000000000a2', now()
from (values ('00000000-0000-0000-0000-0000000000a1'::uuid, 'governance')) g(u, r)
on conflict do nothing;

insert into public.policies (id, key, title) values
  ('10000000-0000-0000-0000-000000000001', 'consent', 'Consent')
on conflict (key) do nothing;

insert into public.policy_versions (id, policy_id, version_number, status, config, unresolved_keys,
                                    drafted_by, approved_by, approved_at, effective_from) values
  ('11000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 1, 'approved', '{}', '{}',
   '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2', now(), now() - interval '1 hour')
on conflict (id) do nothing;

-- GitHub linking is gated on D08, so the fixture resolves it the way a
-- governance approval would.
update public.policy_decisions
set status = 'resolved',
    resolved_by_version_id = '11000000-0000-0000-0000-000000000001',
    resolved_by = '00000000-0000-0000-0000-0000000000a1',
    resolved_at = now()
where code = 'D08';

insert into public.cohorts (id, code, name, intake_number, eligible_academic_years) values
  ('20000000-0000-0000-0000-000000000001', 'C01', 'Cohort 01', 1, array[1, 2]::smallint[])
on conflict (id) do nothing;

insert into public.applications (id, applicant_id, cohort_id, academic_year, status, consent_policy_version_id,
                                 consent_given_at, decided_by, decided_at) values
  ('22000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000b1',
   '20000000-0000-0000-0000-000000000001', 1, 'accepted', '11000000-0000-0000-0000-000000000001',
   now(), '00000000-0000-0000-0000-0000000000a1', now()),
  ('22000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000b2',
   '20000000-0000-0000-0000-000000000001', 1, 'accepted', '11000000-0000-0000-0000-000000000001',
   now(), '00000000-0000-0000-0000-0000000000a1', now()),
  ('22000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000b3',
   '20000000-0000-0000-0000-000000000001', 1, 'accepted', '11000000-0000-0000-0000-000000000001',
   now(), '00000000-0000-0000-0000-0000000000a1', now())
on conflict (id) do nothing;

insert into public.cohort_memberships (id, cohort_id, user_id, application_id, academic_year, joined_at, status) values
  ('23000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-0000000000b1', '22000000-0000-0000-0000-000000000001', 1, now() - interval '1 day', 'active'),
  ('23000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-0000000000b2', '22000000-0000-0000-0000-000000000002', 1, now() - interval '1 day', 'active'),
  ('23000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-0000000000b3', '22000000-0000-0000-0000-000000000003', 1, now() - interval '1 day', 'active')
on conflict (id) do nothing;

insert into public.github_accounts (id, user_id, github_user_id, login, status) values
  ('40000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000b1', 700000001, 'author', 'active'),
  ('40000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000b2', 700000002, 'coauthor', 'active'),
  ('40000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000b3', 700000003, 'outsider', 'active')
on conflict (id) do nothing;

-- Two pull requests in one repository. The first carries a co-author; the second
-- exists so the outsider's refusal is not confused with the unique claim per
-- pull request.
select public.record_github_evidence(
  '00000000-0000-0000-0000-0000000000b1',
  '{"github_repo_id": 987654321, "full_name": "example/sdk", "html_url": "https://github.com/example/sdk",
    "is_archived": false, "is_public": true}'::jsonb,
  '{"github_pr_id": 5100000001, "number": 42, "title": "Add the export", "html_url": "https://github.com/example/sdk/pull/42",
    "author_github_user_id": 700000001, "state": "open", "merged_at": null, "closed_at": null,
    "merge_commit_sha": null, "coauthors": [700000002, 700000004]}'::jsonb
);

select public.record_github_evidence(
  '00000000-0000-0000-0000-0000000000b1',
  '{"github_repo_id": 987654321, "full_name": "example/sdk", "html_url": "https://github.com/example/sdk",
    "is_archived": false, "is_public": true}'::jsonb,
  '{"github_pr_id": 5100000002, "number": 43, "title": "Add the import", "html_url": "https://github.com/example/sdk/pull/43",
    "author_github_user_id": 700000001, "state": "open", "merged_at": null, "closed_at": null,
    "merge_commit_sha": null}'::jsonb
);

select public.record_github_evidence(
  '00000000-0000-0000-0000-0000000000b1',
  '{"github_repo_id": 987654321, "full_name": "example/sdk", "html_url": "https://github.com/example/sdk",
    "is_archived": false, "is_public": true}'::jsonb,
  '{"github_pr_id": 5100000003, "number": 44, "title": "Add the docs", "html_url": "https://github.com/example/sdk/pull/44",
    "author_github_user_id": 700000001, "state": "open", "merged_at": null, "closed_at": null,
    "merge_commit_sha": null}'::jsonb
);

select is(
  (select count(*)::integer from public.pull_request_coauthors
    where pull_request_id = (select id from public.pull_requests where github_pr_id = 5100000001)),
  2,
  'both co-authors named by the commit trailers are stored, including one who has not linked an account'
);

select is(
  (select array_agg(github_user_id order by github_user_id) from public.pull_request_coauthors
    where pull_request_id = (select id from public.pull_requests where github_pr_id = 5100000001)),
  array[700000002, 700000004]::bigint[],
  'the co-authors are stored by immutable GitHub id, not by login'
);

-- A payload with no co-author key says nothing about co-authors: the commit read
-- failed, so the stored row has to survive.
select public.record_github_evidence(
  '00000000-0000-0000-0000-0000000000b1',
  '{"github_repo_id": 987654321, "full_name": "example/sdk", "html_url": "https://github.com/example/sdk",
    "is_archived": false, "is_public": true}'::jsonb,
  '{"github_pr_id": 5100000001, "number": 42, "title": "Add the export", "html_url": "https://github.com/example/sdk/pull/42",
    "author_github_user_id": 700000001, "state": "open", "merged_at": null, "closed_at": null,
    "merge_commit_sha": null}'::jsonb
);

select is(
  (select count(*)::integer from public.pull_request_coauthors
    where pull_request_id = (select id from public.pull_requests where github_pr_id = 5100000001)),
  2,
  'a read that could not reach the commits leaves every stored co-author in place, not just one'
);

-- An explicit empty list is the answer "there are none", and it clears what the
-- previous read stored.
select public.record_github_evidence(
  '00000000-0000-0000-0000-0000000000b1',
  '{"github_repo_id": 987654321, "full_name": "example/sdk", "html_url": "https://github.com/example/sdk",
    "is_archived": false, "is_public": true}'::jsonb,
  '{"github_pr_id": 5100000001, "number": 42, "title": "Add the export", "html_url": "https://github.com/example/sdk/pull/42",
    "author_github_user_id": 700000001, "state": "open", "merged_at": null, "closed_at": null,
    "merge_commit_sha": null, "coauthors": []}'::jsonb
);

select is(
  (select count(*)::integer from public.pull_request_coauthors
    where pull_request_id = (select id from public.pull_requests where github_pr_id = 5100000001)),
  0,
  'an empty co-author list clears every row the previous read stored'
);

-- Put the co-author back, then check what each member can see and claim.
select public.record_github_evidence(
  '00000000-0000-0000-0000-0000000000b1',
  '{"github_repo_id": 987654321, "full_name": "example/sdk", "html_url": "https://github.com/example/sdk",
    "is_archived": false, "is_public": true}'::jsonb,
  '{"github_pr_id": 5100000001, "number": 42, "title": "Add the export", "html_url": "https://github.com/example/sdk/pull/42",
    "author_github_user_id": 700000001, "state": "open", "merged_at": null, "closed_at": null,
    "merge_commit_sha": null, "coauthors": [700000002]}'::jsonb
);

set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000b2", "role": "authenticated"}';

select is(
  (select count(*)::integer from public.pull_requests where github_pr_id = 5100000001),
  1,
  'a co-author can read the pull request they co-wrote'
);

select lives_ok(
  $$ insert into public.contribution_claims (id, pull_request_id, claimant_membership_id, cohort_id, status)
     values ('33000000-0000-0000-0000-000000000001',
             (select id from public.pull_requests where github_pr_id = 5100000001),
             '23000000-0000-0000-0000-000000000002',
             '20000000-0000-0000-0000-000000000001', 'tracking') $$,
  'a co-author can claim the pull request they co-wrote'
);

reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000b1", "role": "authenticated"}';

select lives_ok(
  $$ insert into public.contribution_claims (id, pull_request_id, claimant_membership_id, cohort_id, status)
     values ('33000000-0000-0000-0000-000000000003',
             (select id from public.pull_requests where github_pr_id = 5100000002),
             '23000000-0000-0000-0000-000000000001',
             '20000000-0000-0000-0000-000000000001', 'tracking') $$,
  'the pull request author can still claim their own pull request'
);

reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000b3", "role": "authenticated"}';

select is(
  (select count(*)::integer from public.pull_requests where github_pr_id = 5100000001),
  0,
  'a member who is neither the author nor a co-author cannot read the pull request'
);

select throws_ok(
  $$ insert into public.contribution_claims (id, pull_request_id, claimant_membership_id, cohort_id, status)
     values ('33000000-0000-0000-0000-000000000002',
             (select id from public.pull_requests where github_pr_id = 5100000003),
             '23000000-0000-0000-0000-000000000003',
             '20000000-0000-0000-0000-000000000001', 'tracking') $$,
  '42501', null,
  'a member who is neither the author nor a co-author cannot claim the pull request'
);

reset role;

select * from finish();
rollback;
