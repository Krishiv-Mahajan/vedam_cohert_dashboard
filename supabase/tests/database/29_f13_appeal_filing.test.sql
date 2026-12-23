-- F13 appeal filing. Fixtures exist only within this rollback transaction.
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

-- FIXTURE ONLY. Rollback transaction or disposable database; never a seed.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'gov1@test.local'),
  ('00000000-0000-0000-0000-0000000000a2', 'gov2@test.local'),
  ('00000000-0000-0000-0000-0000000000b1', 'student1@test.local'),
  ('00000000-0000-0000-0000-0000000000b2', 'student2@test.local')
on conflict (id) do nothing;

insert into public.role_grants (user_id, role, scope_type, is_senior, reason, requested_by, status, decided_by, decided_at)
select u, r::public.app_role, 'global', false, 'fixture',
       '00000000-0000-0000-0000-0000000000a1', 'active',
       '00000000-0000-0000-0000-0000000000a2', now()
from (values ('00000000-0000-0000-0000-0000000000a1'::uuid, 'governance')) g(u, r)
on conflict do nothing;

-- The migration creates the policy key; the approved version is fixture state.
insert into public.policy_versions (id, policy_id, version_number, status, config, unresolved_keys,
                                    drafted_by, approved_by, approved_at, effective_from)
select '11000000-0000-0000-0000-0000000000a1', p.id, 1, 'approved',
       '{"filing_window_days": 14}'::jsonb, '{}',
       '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2',
       now(), now() - interval '1 hour'
from public.policies p where p.key = 'contribution_appeals'
on conflict (id) do nothing;

insert into public.policies (id, key, title) values
  ('10000000-0000-0000-0000-000000000001', 'consent', 'Consent')
on conflict (key) do nothing;

insert into public.policy_versions (id, policy_id, version_number, status, config, unresolved_keys,
                                    drafted_by, approved_by, approved_at, effective_from) values
  ('11000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 1, 'approved', '{}', '{}',
   '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2', now(), now() - interval '1 hour')
on conflict (id) do nothing;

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
   now(), '00000000-0000-0000-0000-0000000000a1', now())
on conflict (id) do nothing;

insert into public.cohort_memberships (id, cohort_id, user_id, application_id, academic_year, joined_at, status) values
  ('23000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-0000000000b1', '22000000-0000-0000-0000-000000000001', 1, now() - interval '1 day', 'active'),
  ('23000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-0000000000b2', '22000000-0000-0000-0000-000000000002', 1, now() - interval '1 day', 'active')
on conflict (id) do nothing;

insert into public.repositories (id, github_repo_id, full_name, html_url) values
  ('30000000-0000-0000-0000-000000000001', 900000001, 'vedam/fixture', 'https://github.com/vedam/fixture')
on conflict (id) do nothing;

insert into public.pull_requests (id, repository_id, github_pr_id, number, title, html_url,
                                  author_github_user_id, state, merged_at, closed_at) values
  ('31000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 800000001, 1,
   'Fixture PR one', 'https://github.com/vedam/fixture/pull/1', 700000001, 'merged', now() - interval '1 day', now() - interval '1 day'),
  ('31000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000001', 800000002, 2,
   'Fixture PR two', 'https://github.com/vedam/fixture/pull/2', 700000002, 'merged', now() - interval '1 day', now() - interval '1 day'),
  ('31000000-0000-0000-0000-000000000003', '30000000-0000-0000-0000-000000000001', 800000003, 3,
   'Fixture PR three', 'https://github.com/vedam/fixture/pull/3', 700000001, 'merged', now() - interval '1 day', now() - interval '1 day')
on conflict (id) do nothing;

update public.policy_decisions
set status = 'resolved',
    resolved_by_version_id = '11000000-0000-0000-0000-000000000001',
    resolved_by = '00000000-0000-0000-0000-0000000000a1',
    resolved_at = now()
where code = 'D08';

insert into public.github_accounts (user_id, github_user_id, login) values
  ('00000000-0000-0000-0000-0000000000b1', 700000001, 'student1'),
  ('00000000-0000-0000-0000-0000000000b2', 700000002, 'student2')
on conflict do nothing;

insert into public.contribution_claims (id, pull_request_id, claimant_membership_id, cohort_id, status, submitted_at) values
  ('32000000-0000-0000-0000-000000000001', '31000000-0000-0000-0000-000000000001',
   '23000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'submitted', now()),
  ('32000000-0000-0000-0000-000000000002', '31000000-0000-0000-0000-000000000002',
   '23000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', 'submitted', now()),
  ('32000000-0000-0000-0000-000000000003', '31000000-0000-0000-0000-000000000003',
   '23000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'submitted', now())
on conflict (id) do nothing;

insert into public.claim_decisions (id, claim_id, decision, decided_by, rationale, safe_explanation, created_at) values
  ('33000000-0000-0000-0000-000000000001', '32000000-0000-0000-0000-000000000001', 'declined',
   '00000000-0000-0000-0000-0000000000a1', 'Fixture rationale', 'Fixture explanation', now() - interval '1 day'),
  ('33000000-0000-0000-0000-000000000002', '32000000-0000-0000-0000-000000000002', 'declined',
   '00000000-0000-0000-0000-0000000000a1', 'Fixture rationale', 'Fixture explanation', now() - interval '1 day'),
  ('33000000-0000-0000-0000-000000000003', '32000000-0000-0000-0000-000000000003', 'declined',
   '00000000-0000-0000-0000-0000000000a1', 'Fixture rationale', 'Fixture explanation', now() - interval '20 days')
on conflict (id) do nothing;

-- The filing window is read from the approved policy.
select is(private.appeal_filing_window(), 14, 'the filing window comes from the policy');

-- The claimant sees their own decision, the deadline and that they may appeal.
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000b1", "role": "authenticated"}';
select is(
  (select count(*)::integer from public.my_claim_decisions()),
  2,
  'a member sees only their own decisions'
);
select is(
  (select can_appeal from public.my_claim_decisions() where decision_id = '33000000-0000-0000-0000-000000000001'),
  true,
  'a decision inside the window can be appealed'
);
select is(
  (select can_appeal from public.my_claim_decisions() where decision_id = '33000000-0000-0000-0000-000000000003'),
  false,
  'a decision outside the window cannot be appealed'
);

-- Filing as the claimant succeeds and lands as submitted.
select lives_ok(
  $$select public.submit_contribution_appeal('33000000-0000-0000-0000-000000000001', 'The tier is wrong.')$$,
  'the claimant files an appeal'
);
select is(
  (select status::text from public.appeals where claim_decision_id = '33000000-0000-0000-0000-000000000001'),
  'submitted',
  'a filed appeal starts as submitted'
);
select is(
  (select appellant_id from public.appeals where claim_decision_id = '33000000-0000-0000-0000-000000000001'),
  '00000000-0000-0000-0000-0000000000b1'::uuid,
  'the appellant is the claimant'
);
select throws_ok(
  $$select public.submit_contribution_appeal('33000000-0000-0000-0000-000000000001', 'Again.')$$,
  '23505', null, 'a second appeal on the same decision is refused'
);
select throws_ok(
  $$select public.submit_contribution_appeal('33000000-0000-0000-0000-000000000003', 'Late.')$$,
  'P0001', null, 'an appeal outside the filing window is refused'
);

-- The window holds for a direct insert too, not only through the command.
select throws_ok(
  $$insert into public.appeals (claim_id, claim_decision_id, appellant_id, grounds, status)
    values ('32000000-0000-0000-0000-000000000003', '33000000-0000-0000-0000-000000000003',
            '00000000-0000-0000-0000-0000000000b1', 'Direct late write.', 'submitted')$$,
  'P0001', null, 'a direct insert outside the window is refused'
);

-- Another member cannot appeal someone else's decision.
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000b2", "role": "authenticated"}';
select is(
  (select count(*)::integer from public.my_claim_decisions()),
  1,
  'another member sees only their own decision'
);
select throws_ok(
  $$select public.submit_contribution_appeal('33000000-0000-0000-0000-000000000001', 'Not mine.')$$,
  '42501', null, 'a member cannot appeal a decision that is not theirs'
);

-- Grounds are required.
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000b2", "role": "authenticated"}';
select throws_ok(
  $$select public.submit_contribution_appeal('33000000-0000-0000-0000-000000000002', '   ')$$,
  '22023', null, 'blank grounds are refused'
);

select * from pgtap.finish();
rollback;
