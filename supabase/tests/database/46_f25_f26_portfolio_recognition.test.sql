begin;
select plan(16);

-- Test actors
insert into auth.users (id, email) values
  ('f2500000-0000-4000-8000-000000000001', 'student-a@f25f26.test'),
  ('f2500000-0000-4000-8000-000000000002', 'student-b@f25f26.test'),
  ('f2500000-0000-4000-8000-000000000003', 'publisher-1@f25f26.test'),
  ('f2500000-0000-4000-8000-000000000004', 'publisher-2@f25f26.test');

update public.profiles set display_name = 'Student Alpha'
where id = 'f2500000-0000-4000-8000-000000000001';
update public.profiles set display_name = 'Student Beta'
where id = 'f2500000-0000-4000-8000-000000000002';

-- Cohort & memberships
insert into public.cohorts (id, code, name, intake_number, eligible_academic_years, status)
values ('f2500000-0000-4000-8000-000000000010', 'F25F26-01', 'F25F26 Test Cohort', 901, array[1]::smallint[], 'active');

insert into public.allowed_students (id, email, academic_year, cohort_id) values
  ('f2500000-0000-4000-8000-000000000011', 'student-a@f25f26.test', 1, 'f2500000-0000-4000-8000-000000000010'),
  ('f2500000-0000-4000-8000-000000000012', 'student-b@f25f26.test', 1, 'f2500000-0000-4000-8000-000000000010');

insert into public.cohort_memberships (id, cohort_id, user_id, academic_year, status, roster_entry_id) values
  ('f2500000-0000-4000-8000-000000000021', 'f2500000-0000-4000-8000-000000000010', 'f2500000-0000-4000-8000-000000000001', 1, 'active', 'f2500000-0000-4000-8000-000000000011'),
  ('f2500000-0000-4000-8000-000000000022', 'f2500000-0000-4000-8000-000000000010', 'f2500000-0000-4000-8000-000000000002', 1, 'active', 'f2500000-0000-4000-8000-000000000012');

-- Role grants (two independent publishers + verification_lead for reversal)
insert into public.role_grants (user_id, role, scope_type, scope_id, status, reason, requested_by, decided_by, decided_at) values
  ('f2500000-0000-4000-8000-000000000003', 'community_publisher', 'global', null, 'active', 'test pub 1', 'f2500000-0000-4000-8000-000000000001', 'f2500000-0000-4000-8000-000000000004', now()),
  ('f2500000-0000-4000-8000-000000000004', 'community_publisher', 'global', null, 'active', 'test pub 2', 'f2500000-0000-4000-8000-000000000001', 'f2500000-0000-4000-8000-000000000003', now()),
  ('f2500000-0000-4000-8000-000000000003', 'verification_lead', 'cohort', 'f2500000-0000-4000-8000-000000000010', 'active', 'test vlead', 'f2500000-0000-4000-8000-000000000001', 'f2500000-0000-4000-8000-000000000004', now());

-- Consent policy & D07 resolution
insert into public.policies (id, key, title, description)
values ('f2500000-0000-4000-8000-000000000030', 'consent', 'Consent Policy', 'Test consent policy')
on conflict (key) do nothing;

insert into public.policy_versions (id, policy_id, version_number, status, config, effective_from, drafted_by, approved_by, approved_at)
values (
  'f2500000-0000-4000-8000-000000000031',
  (select id from public.policies where key = 'consent'),
  999,
  'approved',
  '{"retention_days": 365}'::jsonb,
  now() - interval '1 hour',
  'f2500000-0000-4000-8000-000000000003',
  'f2500000-0000-4000-8000-000000000004',
  now()
);

insert into public.policy_decisions (code, title, description, required_control, status, resolved_by_version_id, resolved_by, resolved_at)
values
  ('D07', 'Consent and data retention', 'Test consent policy resolution', 'Approve before pilot data collection', 'resolved', 'f2500000-0000-4000-8000-000000000031', 'f2500000-0000-4000-8000-000000000004', now()),
  ('D08', 'Authentication and GitHub access', 'Test GitHub access resolution', 'Required before integration build', 'resolved', 'f2500000-0000-4000-8000-000000000031', 'f2500000-0000-4000-8000-000000000004', now())
on conflict (code) do update
  set status = 'resolved',
      resolved_by_version_id = 'f2500000-0000-4000-8000-000000000031',
      resolved_by = 'f2500000-0000-4000-8000-000000000004',
      resolved_at = now();

-- Repository, merged PRs, claims, awards, shares, wallets, XP & VC
insert into public.repositories (id, github_repo_id, full_name, html_url, is_public)
values ('f2500000-0000-4000-8000-000000000040', 99001122, 'org/f25f26-repo', 'https://github.com/org/f25f26-repo', true);

insert into public.github_accounts (user_id, github_user_id, login) values
  ('f2500000-0000-4000-8000-000000000001', 1001, 'student-alpha-f25'),
  ('f2500000-0000-4000-8000-000000000002', 1002, 'student-beta-f25');

insert into public.pull_requests (id, repository_id, github_pr_id, number, title, html_url, author_github_user_id, state, merged_at, closed_at, merge_commit_sha) values
  ('f2500000-0000-4000-8000-000000000041', 'f2500000-0000-4000-8000-000000000040', 9901, 1, 'PR Alpha', 'https://github.com/org/f25f26-repo/pull/1', 1001, 'merged', now() - interval '2 days', now() - interval '2 days', repeat('a', 40)),
  ('f2500000-0000-4000-8000-000000000042', 'f2500000-0000-4000-8000-000000000040', 9902, 2, 'PR Beta', 'https://github.com/org/f25f26-repo/pull/2', 1002, 'merged', now() - interval '1 day', now() - interval '1 day', repeat('b', 40));

insert into public.contribution_claims (id, cohort_id, claimant_membership_id, pull_request_id, status, submitted_at) values
  ('f2500000-0000-4000-8000-000000000051', 'f2500000-0000-4000-8000-000000000010', 'f2500000-0000-4000-8000-000000000021', 'f2500000-0000-4000-8000-000000000041', 'submitted', now() - interval '2 days'),
  ('f2500000-0000-4000-8000-000000000052', 'f2500000-0000-4000-8000-000000000010', 'f2500000-0000-4000-8000-000000000022', 'f2500000-0000-4000-8000-000000000042', 'submitted', now() - interval '1 day');

update public.contribution_claims set status = 'approved'
where id in ('f2500000-0000-4000-8000-000000000051', 'f2500000-0000-4000-8000-000000000052');

insert into public.policies (id, key, title, description)
values ('f2500000-0000-4000-8000-000000000035', 'contribution_awards', 'Contribution Awards', 'Test awards policy')
on conflict (key) do nothing;

insert into public.policy_versions (id, policy_id, version_number, status, config, effective_from, drafted_by, approved_by, approved_at)
values (
  'f2500000-0000-4000-8000-000000000036',
  (select id from public.policies where key = 'contribution_awards'),
  999,
  'approved',
  '{"tiers":{"B2":{"xp":100,"vc":50},"B3":{"xp":200,"vc":100}}}'::jsonb,
  now() - interval '3 days',
  'f2500000-0000-4000-8000-000000000003',
  'f2500000-0000-4000-8000-000000000004',
  now() - interval '3 days'
);

insert into public.claim_decisions (id, claim_id, decision, tier, policy_version_id, decided_by, rationale, safe_explanation) values
  ('f2500000-0000-4000-8000-000000000055', 'f2500000-0000-4000-8000-000000000051', 'approved', 'B3', 'f2500000-0000-4000-8000-000000000036', 'f2500000-0000-4000-8000-000000000003', 'Verified PR alpha', 'Approved'),
  ('f2500000-0000-4000-8000-000000000056', 'f2500000-0000-4000-8000-000000000052', 'approved', 'B2', 'f2500000-0000-4000-8000-000000000036', 'f2500000-0000-4000-8000-000000000003', 'Verified PR beta', 'Approved');

insert into public.contribution_awards (id, claim_id, claim_decision_id, pull_request_id, tier, total_xp, total_vc, policy_version_id, issued_by, issued_at) values
  ('f2500000-0000-4000-8000-000000000061', 'f2500000-0000-4000-8000-000000000051', 'f2500000-0000-4000-8000-000000000055', 'f2500000-0000-4000-8000-000000000041', 'B3', 200, 100, 'f2500000-0000-4000-8000-000000000036', 'f2500000-0000-4000-8000-000000000003', now() - interval '1 day'),
  ('f2500000-0000-4000-8000-000000000062', 'f2500000-0000-4000-8000-000000000052', 'f2500000-0000-4000-8000-000000000056', 'f2500000-0000-4000-8000-000000000042', 'B2', 100, 50, 'f2500000-0000-4000-8000-000000000036', 'f2500000-0000-4000-8000-000000000003', now() - interval '1 day');

insert into public.contribution_award_shares (award_id, user_id, share_bps, xp_amount, vc_amount) values
  ('f2500000-0000-4000-8000-000000000061', 'f2500000-0000-4000-8000-000000000001', 10000, 200, 100),
  ('f2500000-0000-4000-8000-000000000062', 'f2500000-0000-4000-8000-000000000002', 10000, 100, 50);

insert into public.wallets (id, user_id) values
  ('f2500000-0000-4000-8000-000000000071', 'f2500000-0000-4000-8000-000000000001'),
  ('f2500000-0000-4000-8000-000000000072', 'f2500000-0000-4000-8000-000000000002');

insert into public.xp_transactions (wallet_id, amount, kind, award_id, policy_version_id, reason, created_by) values
  ('f2500000-0000-4000-8000-000000000071', 200, 'contribution_award', 'f2500000-0000-4000-8000-000000000061', 'f2500000-0000-4000-8000-000000000036', 'award alpha', 'f2500000-0000-4000-8000-000000000003'),
  ('f2500000-0000-4000-8000-000000000072', 100, 'contribution_award', 'f2500000-0000-4000-8000-000000000062', 'f2500000-0000-4000-8000-000000000036', 'award beta', 'f2500000-0000-4000-8000-000000000003');

-- Portfolio + item for Student Alpha
insert into public.portfolios (id, user_id, public_slug, public_display_name, headline)
values ('f2500000-0000-4000-8000-000000000081', 'f2500000-0000-4000-8000-000000000001', 'student-alpha-f25', 'Student Alpha', 'Systems builder');

insert into public.portfolio_items (id, portfolio_id, source_type, contribution_award_id, public_title, public_summary)
values ('f2500000-0000-4000-8000-000000000082', 'f2500000-0000-4000-8000-000000000081', 'contribution_award', 'f2500000-0000-4000-8000-000000000061', 'Original PR title', 'Original summary');

-- 1. Before consent/approval, anon cannot see portfolio item
set local role anon;
select is(
  (select count(*) from public.portfolio_items where id = 'f2500000-0000-4000-8000-000000000082'),
  0::bigint,
  'Unconsented portfolio item is hidden from anon'
);
reset role;

-- 2. Owner consents -> pending_approval (still hidden from anon)
select set_config('request.jwt.claims', '{"sub":"f2500000-0000-4000-8000-000000000001","role":"authenticated"}', true);
set local role authenticated;
insert into public.portfolio_publications (id, portfolio_item_id, status, consent_policy_version_id)
values ('f2500000-0000-4000-8000-000000000091', 'f2500000-0000-4000-8000-000000000082', 'pending_approval', 'f2500000-0000-4000-8000-000000000031');
reset role;

set local role anon;
select is(
  (select count(*) from public.portfolio_items where id = 'f2500000-0000-4000-8000-000000000082'),
  0::bigint,
  'Pending approval portfolio item is still hidden from anon'
);
reset role;

-- 3. Independent publisher approves -> visible to anon with allow-listed columns only
select set_config('request.jwt.claims', '{"sub":"f2500000-0000-4000-8000-000000000003","role":"authenticated"}', true);
set local role authenticated;
select public.approve_portfolio_publication('f2500000-0000-4000-8000-000000000091', true, 'Approved for showcase');
reset role;

set local role anon;
select is(
  (select count(*) from public.portfolio_items where id = 'f2500000-0000-4000-8000-000000000082'),
  1::bigint,
  'Published portfolio item is visible to anon'
);
select throws_ok(
  $$select contribution_award_id from public.portfolio_items$$,
  '42501',
  'permission denied for table portfolio_items',
  'Private evidence foreign keys are denied to anon'
);
select throws_ok(
  $$select * from public.wallets$$,
  '42501',
  'permission denied for table wallets',
  'Wallets are denied to anon'
);
reset role;

-- 4. Owner withdraws consent -> hidden immediately, history preserved
select set_config('request.jwt.claims', '{"sub":"f2500000-0000-4000-8000-000000000001","role":"authenticated"}', true);
set local role authenticated;
select public.end_portfolio_publication('f2500000-0000-4000-8000-000000000091', 'Owner withdrew');
reset role;

set local role anon;
select is(
  (select count(*) from public.portfolio_items where id = 'f2500000-0000-4000-8000-000000000082'),
  0::bigint,
  'Withdrawn portfolio item disappears from anon immediately'
);
reset role;

select is(
  (select status::text from public.portfolio_publications where id = 'f2500000-0000-4000-8000-000000000091'),
  'withdrawn',
  'Withdrawal preserves publication history row'
);

-- 5. Re-consent + approve, then revise item wording -> auto-withdrawn
select set_config('request.jwt.claims', '{"sub":"f2500000-0000-4000-8000-000000000001","role":"authenticated"}', true);
set local role authenticated;
insert into public.portfolio_publications (id, portfolio_item_id, status, consent_policy_version_id)
values ('f2500000-0000-4000-8000-000000000092', 'f2500000-0000-4000-8000-000000000082', 'pending_approval', 'f2500000-0000-4000-8000-000000000031');
reset role;

select set_config('request.jwt.claims', '{"sub":"f2500000-0000-4000-8000-000000000003","role":"authenticated"}', true);
set local role authenticated;
select public.approve_portfolio_publication('f2500000-0000-4000-8000-000000000092', true, 'Re-approved');
reset role;

select set_config('request.jwt.claims', '{"sub":"f2500000-0000-4000-8000-000000000001","role":"authenticated"}', true);
set local role authenticated;
update public.portfolio_items set public_title = 'Revised PR title' where id = 'f2500000-0000-4000-8000-000000000082';
reset role;

select is(
  (select status::text from public.portfolio_publications where id = 'f2500000-0000-4000-8000-000000000092'),
  'withdrawn',
  'Revising portfolio item title invalidates active publication'
);

-- 6. Re-consent + approve, then reverse underlying award -> auto-removed
select set_config('request.jwt.claims', '{"sub":"f2500000-0000-4000-8000-000000000001","role":"authenticated"}', true);
set local role authenticated;
insert into public.portfolio_publications (id, portfolio_item_id, status, consent_policy_version_id)
values ('f2500000-0000-4000-8000-000000000093', 'f2500000-0000-4000-8000-000000000082', 'pending_approval', 'f2500000-0000-4000-8000-000000000031');
reset role;

select set_config('request.jwt.claims', '{"sub":"f2500000-0000-4000-8000-000000000003","role":"authenticated"}', true);
set local role authenticated;
select public.approve_portfolio_publication('f2500000-0000-4000-8000-000000000093', true, 'Approved before reversal');
reset role;

-- 7. Recognition period lifecycle (draft -> self-approve rejected -> independent approve -> publish)
select set_config('request.jwt.claims', '{"sub":"f2500000-0000-4000-8000-000000000003","role":"authenticated"}', true);
set local role authenticated;
select public.draft_recognition_period(
  'F25F26 Test Period',
  'public',
  now() - interval '7 days',
  now() + interval '1 day',
  'f2500000-0000-4000-8000-000000000010'
) as period_id \gset

select throws_ok(
  format($$select public.approve_recognition_period('%s')$$, :'period_id'),
  '42501',
  'Separation of duties: the drafter cannot approve this recognition period',
  'Drafter cannot self-approve a recognition period'
);
reset role;

select set_config('request.jwt.claims', '{"sub":"f2500000-0000-4000-8000-000000000004","role":"authenticated"}', true);
set local role authenticated;
select public.approve_recognition_period(:'period_id');
select public.publish_recognition_period(:'period_id');
reset role;

-- Student Alpha consents to public name; Student Beta stays opted out
insert into public.recognition_preferences (user_id, public_identity_consent, consent_policy_version_id, consented_at)
values ('f2500000-0000-4000-8000-000000000001', true, 'f2500000-0000-4000-8000-000000000031', now());

-- VC balance changes (credit + full debit reversal) must NOT change verified XP rank
insert into public.vc_transactions (id, wallet_id, amount, kind, award_id, policy_version_id, reason, created_by)
values ('f2500000-0000-4000-8000-000000000075', 'f2500000-0000-4000-8000-000000000071', 100, 'contribution_award', 'f2500000-0000-4000-8000-000000000061', 'f2500000-0000-4000-8000-000000000036', 'VC credit fixture', 'f2500000-0000-4000-8000-000000000003');
insert into public.vc_transactions (wallet_id, amount, kind, reverses_transaction_id, reason, created_by)
values ('f2500000-0000-4000-8000-000000000071', -100, 'reversal', 'f2500000-0000-4000-8000-000000000075', 'Simulated VC reduction', 'f2500000-0000-4000-8000-000000000003');

set local role anon;
select is(
  (select display_name from public.recognition_leaderboard(:'period_id') where rank = 1),
  'Student Alpha',
  'Student Alpha remains rank #1 with consented name despite VC spend'
);
select is(
  (select xp from public.recognition_leaderboard(:'period_id') where rank = 1),
  200::bigint,
  'Verified XP is unchanged by VC spend'
);
select is(
  (select display_name from public.recognition_leaderboard(:'period_id') where rank = 2),
  null,
  'Opted-out member name is hidden from public leaderboard'
);
reset role;

-- Student Alpha opts out -> name immediately hidden
select set_config('request.jwt.claims', '{"sub":"f2500000-0000-4000-8000-000000000001","role":"authenticated"}', true);
set local role authenticated;
update public.recognition_preferences
set public_identity_consent = false
where user_id = 'f2500000-0000-4000-8000-000000000001';
reset role;

set local role anon;
select is(
  (select display_name from public.recognition_leaderboard(:'period_id') where rank = 1),
  null,
  'Opting out immediately masks display name on recognition leaderboard'
);
reset role;

-- Reverse Student Alpha's award -> portfolio publication auto-removed AND leaderboard drops Alpha
select set_config('request.jwt.claims', '{"sub":"f2500000-0000-4000-8000-000000000003","role":"authenticated"}', true);
set local role authenticated;
select public.correct_contribution_award('f2500000-0000-4000-8000-000000000061', 'Reversed in test', null, null);
reset role;

select is(
  (select status::text from public.portfolio_publications where id = 'f2500000-0000-4000-8000-000000000093'),
  'removed',
  'Reversing an award removes the backing portfolio publication'
);

set local role anon;
select is(
  (select count(*) from public.portfolio_items where id = 'f2500000-0000-4000-8000-000000000082'),
  0::bigint,
  'Portfolio item removed by award reversal disappears from anon'
);
select is(
  (select xp from public.recognition_leaderboard(:'period_id') where rank = 1),
  100::bigint,
  'Reversing Student Alpha award updates leaderboard ranking'
);
reset role;

select * from finish();
rollback;
