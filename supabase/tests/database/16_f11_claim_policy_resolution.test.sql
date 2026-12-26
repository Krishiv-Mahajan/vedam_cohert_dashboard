-- F11 claim policy resolution tests:
-- Verifies private.resolve_issue_claim_days() and public.claim_issue() enforce
-- effective-dated approved and still-effective superseded policy versions,
-- reject invalid/non-integer/unresolved/missing claim_days values, and derive
-- exact claim expiry from the effective policy.
begin;

create extension if not exists pgtap with schema extensions;

select plan(9);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000016a1', 'gov1-f16@test.local'),
  ('00000000-0000-0000-0000-0000000016a2', 'gov2-f16@test.local'),
  ('00000000-0000-0000-0000-0000000016b1', 'student1-f16@test.local');

insert into public.cohorts (id, code, name, intake_number, status, eligible_academic_years) values
  ('16000000-0000-0000-0000-000000001601', 'C16P', 'Cohort F11 Policy Test', 1, 'active', array[1, 2]::smallint[]);

insert into public.policies (id, key, title) values
  ('16000000-0000-0000-0000-000000001650', 'consent', 'Consent Policy Test Fixture'),
  ('16000000-0000-0000-0000-000000001651', 'issue_claims', 'Issue Claims Policy Test Fixture')
on conflict (key) do update set id = excluded.id, title = excluded.title;

insert into public.policy_versions (
  id, policy_id, version_number, status, config, unresolved_keys, effective_from, effective_to, drafted_by, approved_by, approved_at
) values
  -- Consent policy so application + membership fixtures satisfy constraints
  ('16000000-0000-0000-0000-000000001659', '16000000-0000-0000-0000-000000001650', 1, 'approved', '{}'::jsonb, '{}',
   now() - interval '1 day', null, '00000000-0000-0000-0000-0000000016a1', '00000000-0000-0000-0000-0000000016a2', now() - interval '1 day'),
  -- v1: non-positive integer 0
  ('16000000-0000-0000-0000-000000001671', '16000000-0000-0000-0000-000000001651', 1, 'superseded', '{"claim_days": 0}'::jsonb, '{}',
   now() - interval '10 days', now() - interval '8 days', '00000000-0000-0000-0000-0000000016a1', '00000000-0000-0000-0000-0000000016a2', now() - interval '10 days'),
  -- v2: string "7" (wrong JSON type)
  ('16000000-0000-0000-0000-000000001672', '16000000-0000-0000-0000-000000001651', 2, 'superseded', '{"claim_days": "7"}'::jsonb, '{}',
   now() - interval '8 days', now() - interval '6 days', '00000000-0000-0000-0000-0000000016a1', '00000000-0000-0000-0000-0000000016a2', now() - interval '8 days'),
  -- v3: non-integer float 7.5
  ('16000000-0000-0000-0000-000000001673', '16000000-0000-0000-0000-000000001651', 3, 'superseded', '{"claim_days": 7.5}'::jsonb, '{}',
   now() - interval '6 days', now() - interval '4 days', '00000000-0000-0000-0000-0000000016a1', '00000000-0000-0000-0000-0000000016a2', now() - interval '6 days'),
  -- v4: marked unresolved in unresolved_keys
  ('16000000-0000-0000-0000-000000001674', '16000000-0000-0000-0000-000000001651', 4, 'superseded', '{"claim_days": 7}'::jsonb, array['claim_days'],
   now() - interval '4 days', now() - interval '2 days', '00000000-0000-0000-0000-0000000016a1', '00000000-0000-0000-0000-0000000016a2', now() - interval '4 days'),
  -- v5: superseded but still within [now - 2d, now + 1d) -> 7 days active now
  ('16000000-0000-0000-0000-000000001675', '16000000-0000-0000-0000-000000001651', 5, 'superseded', '{"claim_days": 7}'::jsonb, '{}',
   now() - interval '2 days', now() + interval '1 day', '00000000-0000-0000-0000-0000000016a1', '00000000-0000-0000-0000-0000000016a2', now() - interval '2 days'),
  -- v6: scheduled approved version [now + 1d, null) -> 14 days
  ('16000000-0000-0000-0000-000000001676', '16000000-0000-0000-0000-000000001651', 6, 'approved', '{"claim_days": 14}'::jsonb, '{}',
   now() + interval '1 day', null, '00000000-0000-0000-0000-0000000016a1', '00000000-0000-0000-0000-0000000016a2', now() - interval '1 hour');

insert into public.applications (
  id, applicant_id, cohort_id, academic_year, status,
  consent_policy_version_id, consent_given_at, decided_by, decided_at
) values (
  '16000000-0000-0000-0000-000000001661', '00000000-0000-0000-0000-0000000016b1', '16000000-0000-0000-0000-000000001601',
  1, 'accepted', '16000000-0000-0000-0000-000000001659', now(), '00000000-0000-0000-0000-0000000016a1', now()
);

insert into public.cohort_memberships (id, cohort_id, user_id, application_id, academic_year, status, graduated_at) values
  ('16000000-0000-0000-0000-000000001621', '16000000-0000-0000-0000-000000001601', '00000000-0000-0000-0000-0000000016b1', '16000000-0000-0000-0000-000000001661', 1, 'active', null);

insert into public.repositories (id, github_repo_id, full_name, html_url) values
  ('16000000-0000-0000-0000-000000001631', 916001, 'vedam-policy/repo-1', 'https://github.com/vedam-policy/repo-1');

insert into public.curated_issues (id, repository_id, github_issue_number, title, html_url, status) values
  ('16000000-0000-0000-0000-000000001641', '16000000-0000-0000-0000-000000001631', 1, 'Policy test issue', 'https://github.com/vedam-policy/repo-1/issues/1', 'open');

-- 1-5: Fail-closed checks on missing, invalid, and unresolved policy versions
select throws_like(
  $$ select private.resolve_issue_claim_days(now() - interval '11 days') $$,
  '%no approved issue_claims policy%',
  'rejects timestamp before any effective issue_claims version'
);

select throws_ok(
  $$ select private.resolve_issue_claim_days(now() - interval '9 days') $$,
  'P0001',
  'issue_claims.claim_days must be a positive integer',
  'rejects non-positive integer claim_days = 0'
);

select throws_ok(
  $$ select private.resolve_issue_claim_days(now() - interval '7 days') $$,
  'P0001',
  'issue_claims.claim_days must be a positive integer',
  'rejects string-encoded claim_days = "7"'
);

select throws_ok(
  $$ select private.resolve_issue_claim_days(now() - interval '5 days') $$,
  'P0001',
  'issue_claims.claim_days must be a positive integer',
  'rejects fractional claim_days = 7.5'
);

select throws_like(
  $$ select private.resolve_issue_claim_days(now() - interval '3 days') $$,
  '%is unresolved%',
  'rejects version where claim_days is listed in unresolved_keys'
);

-- 6-7: Superseded-but-still-effective and future approved resolution
select is(
  private.resolve_issue_claim_days(now()),
  7,
  'uses superseded version that is still within its effective window'
);

select is(
  private.resolve_issue_claim_days(now() + interval '2 days'),
  14,
  'transitions to scheduled approved version once effective_from is reached'
);

-- 8-9: Authenticated claim_issue uses superseded-but-effective policy (7 days)
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000016b1", "role": "authenticated"}';

select lives_ok(
  $$ select public.claim_issue('16000000-0000-0000-0000-000000001641', '16000000-0000-0000-0000-000000001621', 'superseded window claim') $$,
  'authenticated claim_issue succeeds while superseded policy version is still effective'
);

select ok(
  exists (
    select 1 from public.issue_claims
    where issue_id = '16000000-0000-0000-0000-000000001641'
      and status = 'active'
      and expires_at = claimed_at + interval '7 days'
  ),
  'claim_issue computes expires_at from effective policy claim_days'
);

select * from finish();

rollback;
