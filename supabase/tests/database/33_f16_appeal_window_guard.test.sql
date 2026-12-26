-- The filing-window guard resolves the decision the existing guard would set.
-- Fixtures exist only within this rollback transaction.
begin;
create extension if not exists pgtap with schema extensions;
select plan(3);

-- FIXTURE ONLY. Rollback transaction or disposable database; never a seed.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'gov1@test.local'),
  ('00000000-0000-0000-0000-0000000000a2', 'gov2@test.local'),
  ('00000000-0000-0000-0000-0000000000b1', 'student1@test.local')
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

-- The appeals policy already exists from the migration; approve a version of it.
insert into public.policy_versions (id, policy_id, version_number, status, config, unresolved_keys,
                                    drafted_by, approved_by, approved_at, effective_from)
select '11000000-0000-0000-0000-000000000003', p.id, 1, 'approved',
       '{"filing_window_days":14}'::jsonb, '{}',
       '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2',
       now(), now() - interval '1 hour'
from public.policies p where p.key = 'contribution_appeals'
on conflict (id) do nothing;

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
   now(), '00000000-0000-0000-0000-0000000000a1', now())
on conflict (id) do nothing;

insert into public.cohort_memberships (id, cohort_id, user_id, application_id, academic_year, joined_at, status) values
  ('23000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-0000000000b1', '22000000-0000-0000-0000-000000000001', 1, now() - interval '1 day', 'active')
on conflict (id) do nothing;

insert into public.github_accounts (id, user_id, github_user_id, login, status) values
  ('40000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000b1', 700000001, 'student1', 'active')
on conflict (id) do nothing;

insert into public.repositories (id, github_repo_id, full_name, html_url) values
  ('30000000-0000-0000-0000-000000000001', 900000001, 'vedam/fixture', 'https://github.com/vedam/fixture')
on conflict (id) do nothing;

insert into public.pull_requests (id, repository_id, github_pr_id, number, title, html_url,
                                  author_github_user_id, state, merged_at, closed_at) values
  ('31000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 800000001, 1,
   'Fixture PR', 'https://github.com/vedam/fixture/pull/1', 700000001, 'merged',
   now() - interval '1 day', now() - interval '1 day'),
  ('31000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000001', 800000002, 2,
   'Old PR', 'https://github.com/vedam/fixture/pull/2', 700000001, 'merged',
   now() - interval '60 days', now() - interval '60 days')
on conflict (id) do nothing;

insert into public.contribution_claims (id, pull_request_id, claimant_membership_id, cohort_id, status, submitted_at) values
  ('32000000-0000-0000-0000-000000000001', '31000000-0000-0000-0000-000000000001',
   '23000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'submitted', now()),
  ('32000000-0000-0000-0000-000000000002', '31000000-0000-0000-0000-000000000002',
   '23000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'submitted', now())
on conflict (id) do nothing;

insert into public.claim_decisions (id, claim_id, decision, decided_by, rationale, safe_explanation, created_at) values
  ('33000000-0000-0000-0000-000000000001', '32000000-0000-0000-0000-000000000001', 'declined',
   '00000000-0000-0000-0000-0000000000a1', 'Fixture rationale', 'Fixture explanation', now() - interval '1 day'),
  ('33000000-0000-0000-0000-000000000002', '32000000-0000-0000-0000-000000000002', 'declined',
   '00000000-0000-0000-0000-0000000000a1', 'Fixture rationale', 'Fixture explanation', now() - interval '60 days')
on conflict (id) do nothing;

-- The case the existing suite exercises: an appeal inserted with no decision id.
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000b1", "role": "authenticated"}';
select lives_ok(
  $$ insert into public.appeals (claim_id, appellant_id, grounds, status)
     values ('32000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000b1',
             'No decision id supplied.', 'submitted') $$,
  'an appeal with no decision id still files inside the window'
);

select is(
  (select claim_decision_id from public.appeals where claim_id = '32000000-0000-0000-0000-000000000001'),
  '33000000-0000-0000-0000-000000000001'::uuid,
  'the existing guard filled in the claim''s latest decision'
);

select throws_ok(
  $$ insert into public.appeals (claim_id, appellant_id, grounds, status)
     values ('32000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000b1',
             'Way too late.', 'submitted') $$,
  'P0001', null, 'the window still refuses a late appeal with no decision id'
);
