-- F11 per-repository classification resolution & paginated history regression suite:
--
-- Reproduces Qodo's PR #14 finding (older still-effective classification on Repo A
-- buried behind >1,000 newer classification records across other repositories) and
-- verifies temporal correctness, future-scheduled vs current vs expired vs revoked
-- semantics, empty history, stable pagination ordering past row 1,000, SECURITY
-- INVOKER posture, and anon execution denial.
begin;

create extension if not exists pgtap with schema extensions;

select plan(21);

-- ---------------------------------------------------------------------------
-- Isolated test fixtures (rolled back at end of transaction)
-- ---------------------------------------------------------------------------

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000017a1', 'techlead-f17@test.local'),
  ('00000000-0000-0000-0000-0000000017b1', 'student-f17@test.local');

insert into public.repositories (id, github_repo_id, full_name, html_url) values
  ('17000000-0000-0000-0000-000000001701', 917001, 'vedam-qodo/repo-a-older-verified', 'https://github.com/vedam-qodo/repo-a-older-verified'),
  ('17000000-0000-0000-0000-000000001702', 917002, 'vedam-qodo/repo-b-high-volume', 'https://github.com/vedam-qodo/repo-b-high-volume'),
  ('17000000-0000-0000-0000-000000001703', 917003, 'vedam-qodo/repo-c-future-only', 'https://github.com/vedam-qodo/repo-c-future-only'),
  ('17000000-0000-0000-0000-000000001704', 917004, 'vedam-qodo/repo-d-current-plus-futures', 'https://github.com/vedam-qodo/repo-d-current-plus-futures'),
  ('17000000-0000-0000-0000-000000001705', 917005, 'vedam-qodo/repo-e-expired-revoked', 'https://github.com/vedam-qodo/repo-e-expired-revoked'),
  ('17000000-0000-0000-0000-000000001706', 917006, 'vedam-qodo/repo-f-empty-history', 'https://github.com/vedam-qodo/repo-f-empty-history'),
  ('17000000-0000-0000-0000-000000001707', 917007, 'vedam-qodo/repo-g-expired-non-revoked', 'https://github.com/vedam-qodo/repo-g-expired-non-revoked');

-- Repo A: older created_at (30 days ago) with still-effective open-ended verified period
insert into public.repository_classifications (
  id, repository_id, category, effective_period, reason, decided_by, created_at
) values (
  '17000000-0000-0000-0000-0000000017a1',
  '17000000-0000-0000-0000-000000001701',
  'verified',
  tstzrange(now() - interval '4 minutes', null),
  'Long-standing verified repository',
  '00000000-0000-0000-0000-0000000017a1',
  now() - interval '30 days'
);

-- Repo B: 1,200 newer expired historical records (created AFTER Repo A) + 1 current practice row
-- All start >= now() - 4 minutes so every row passes repository_classifications_guard cleanly.
insert into public.repository_classifications (
  repository_id, category, effective_period, reason, decided_by, ended_by, end_reason, is_revocation, created_at
)
select
  '17000000-0000-0000-0000-000000001702',
  case when gs % 2 = 0 then 'listed'::public.repository_category else 'practice'::public.repository_category end,
  tstzrange(
    now() - interval '4 minutes' + (gs * interval '10 milliseconds'),
    now() - interval '4 minutes' + ((gs + 1) * interval '10 milliseconds')
  ),
  'Bulk historical entry #' || gs,
  '00000000-0000-0000-0000-0000000017a1',
  '00000000-0000-0000-0000-0000000017a1',
  'Superseded by next entry',
  false,
  now() + (gs * interval '1 microsecond')
from generate_series(0, 1199) as gs;

insert into public.repository_classifications (
  id, repository_id, category, effective_period, reason, decided_by, created_at
) values (
  '17000000-0000-0000-0000-0000000017b1',
  '17000000-0000-0000-0000-000000001702',
  'practice',
  tstzrange(now() - interval '4 minutes' + (1200 * interval '10 milliseconds'), null),
  'Current practice classification after 1,200 prior changes',
  '00000000-0000-0000-0000-0000000017a1',
  now() + interval '5 seconds'
);

-- Repo C: future-scheduled ONLY (must NOT become current prematurely)
insert into public.repository_classifications (
  id, repository_id, category, effective_period, reason, decided_by, created_at
) values (
  '17000000-0000-0000-0000-0000000017c1',
  '17000000-0000-0000-0000-000000001703',
  'verified',
  tstzrange(now() + interval '2 days', null),
  'Scheduled future verification',
  '00000000-0000-0000-0000-0000000017a1',
  now() + interval '10 seconds'
);

-- Repo D: current verified with scheduled revocation + two future periods (listed then practice)
insert into public.repository_classifications (
  id, repository_id, category, effective_period, reason, decided_by, ended_by, end_reason, is_revocation, created_at
) values
  (
    '17000000-0000-0000-0000-0000000017d1',
    '17000000-0000-0000-0000-000000001704',
    'verified',
    tstzrange(now() - interval '3 minutes', now() + interval '3 days'),
    'Verified until scheduled transition',
    '00000000-0000-0000-0000-0000000017a1',
    '00000000-0000-0000-0000-0000000017a1',
    'Scheduled downgrade to listed',
    true,
    now() - interval '15 days'
  ),
  (
    '17000000-0000-0000-0000-0000000017d2',
    '17000000-0000-0000-0000-000000001704',
    'listed',
    tstzrange(now() + interval '3 days', now() + interval '10 days'),
    'Scheduled interim listed period',
    '00000000-0000-0000-0000-0000000017a1',
    '00000000-0000-0000-0000-0000000017a1',
    'Planned transition to practice',
    false,
    now() + interval '15 seconds'
  ),
  (
    '17000000-0000-0000-0000-0000000017d3',
    '17000000-0000-0000-0000-000000001704',
    'practice',
    tstzrange(now() + interval '10 days', null),
    'Later scheduled practice period',
    '00000000-0000-0000-0000-0000000017a1',
    null,
    null,
    false,
    now() + interval '20 seconds'
  );

-- Repo E: expired + revoked only (no current or scheduled period)
insert into public.repository_classifications (
  id, repository_id, category, effective_period, reason, decided_by, ended_by, end_reason, is_revocation, created_at
) values (
  '17000000-0000-0000-0000-0000000017e1',
  '17000000-0000-0000-0000-000000001705',
  'verified',
  tstzrange(now() - interval '4 minutes', now() - interval '2 minutes'),
  'Previously verified',
  '00000000-0000-0000-0000-0000000017a1',
  '00000000-0000-0000-0000-0000000017a1',
  'Revoked due to license change',
  true,
  now() - interval '5 days'
);

-- Repo G: expired non-revoked period only (listed period ended in past)
insert into public.repository_classifications (
  id, repository_id, category, effective_period, reason, decided_by, ended_by, end_reason, is_revocation, created_at
) values (
  '17000000-0000-0000-0000-0000000017f1',
  '17000000-0000-0000-0000-000000001707',
  'listed',
  tstzrange(now() - interval '4 minutes', now() - interval '1 minute'),
  'Temporary listing',
  '00000000-0000-0000-0000-0000000017a1',
  '00000000-0000-0000-0000-0000000017a1',
  'Listing window ended',
  false,
  now() - interval '2 days'
);

-- ---------------------------------------------------------------------------
-- 1. Security posture checks (SECURITY INVOKER, authenticated only, anon denied)
-- ---------------------------------------------------------------------------

select ok(
  not (
    select p.prosecdef
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'resolve_repository_classifications'
  ),
  'resolve_repository_classifications is SECURITY INVOKER (never bypasses RLS)'
);

select ok(
  has_function_privilege('authenticated', 'public.resolve_repository_classifications(uuid[], timestamptz)', 'execute')
  and not has_function_privilege('anon', 'public.resolve_repository_classifications(uuid[], timestamptz)', 'execute'),
  'resolve_repository_classifications is executable by authenticated only, not anon'
);

set local role anon;
select throws_ok(
  $$ select * from public.resolve_repository_classifications(array['17000000-0000-0000-0000-000000001701'::uuid]) $$,
  '42501',
  null,
  'anon role cannot execute resolve_repository_classifications'
);
reset role;

-- ---------------------------------------------------------------------------
-- 2. Authenticated execution: Qodo 1,200+ row regression & multi-repo semantics
-- ---------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000017b1", "role": "authenticated"}';

-- Qodo scenario: Repo A has older created_at behind 1,201 newer rows on Repo B
select is(
  (
    select current_category::text
    from public.resolve_repository_classifications(
      array[
        '17000000-0000-0000-0000-000000001701'::uuid,
        '17000000-0000-0000-0000-000000001702'::uuid,
        '17000000-0000-0000-0000-000000001703'::uuid,
        '17000000-0000-0000-0000-000000001704'::uuid,
        '17000000-0000-0000-0000-000000001705'::uuid,
        '17000000-0000-0000-0000-000000001706'::uuid,
        '17000000-0000-0000-0000-000000001707'::uuid
      ],
      now()
    )
    where repository_id = '17000000-0000-0000-0000-000000001701'
  ),
  'verified',
  'Qodo regression: Repo A older still-effective verified classification survives >1,200 newer rows on other repos'
);

select is(
  (
    select history_count
    from public.resolve_repository_classifications(
      array['17000000-0000-0000-0000-000000001701'::uuid, '17000000-0000-0000-0000-000000001702'::uuid],
      now()
    )
    where repository_id = '17000000-0000-0000-0000-000000001701'
  ),
  1::bigint,
  'Repo A reports exact per-repository history_count = 1'
);

select ok(
  exists (
    select 1
    from public.resolve_repository_classifications(
      array['17000000-0000-0000-0000-000000001701'::uuid, '17000000-0000-0000-0000-000000001702'::uuid],
      now()
    )
    where repository_id = '17000000-0000-0000-0000-000000001702'
      and current_category = 'practice'
      and current_id = '17000000-0000-0000-0000-0000000017b1'
      and scheduled_id is null
      and history_count = 1201
      and revocation_count = 0
  ),
  'Repo B resolves current practice classification and exact 1,201 history_count'
);

-- Future-only repo must NOT promote future period to current
select ok(
  exists (
    select 1
    from public.resolve_repository_classifications(array['17000000-0000-0000-0000-000000001703'::uuid], now())
    where repository_id = '17000000-0000-0000-0000-000000001703'
      and current_id is null
      and current_category is null
      and scheduled_id = '17000000-0000-0000-0000-0000000017c1'
      and scheduled_category = 'verified'
      and history_count = 1
  ),
  'Repo C future-only classification stays scheduled and is never promoted to current prematurely'
);

-- Repo C once future effective_from is reached becomes current
select ok(
  exists (
    select 1
    from public.resolve_repository_classifications(
      array['17000000-0000-0000-0000-000000001703'::uuid],
      now() + interval '2 days'
    )
    where repository_id = '17000000-0000-0000-0000-000000001703'
      and current_id = '17000000-0000-0000-0000-0000000017c1'
      and current_category = 'verified'
      and scheduled_id is null
  ),
  'Repo C becomes current at exact lower bound (now + 2 days) and clears scheduled slot'
);

-- Repo D at now(): current verified (revocation scheduled) + earliest scheduled listed (NOT later practice)
select ok(
  exists (
    select 1
    from public.resolve_repository_classifications(array['17000000-0000-0000-0000-000000001704'::uuid], now())
    where repository_id = '17000000-0000-0000-0000-000000001704'
      and current_id = '17000000-0000-0000-0000-0000000017d1'
      and current_category = 'verified'
      and current_is_revocation = true
      and scheduled_id = '17000000-0000-0000-0000-0000000017d2'
      and scheduled_category = 'listed'
      and history_count = 3
      and revocation_count = 1
  ),
  'Repo D distinguishes current period (with scheduled revocation) from earliest of multiple future periods'
);

-- Repo D at exact transition boundary now() + 3 days: half-open [start, end) excludes ended verified, includes listed
select ok(
  exists (
    select 1
    from public.resolve_repository_classifications(
      array['17000000-0000-0000-0000-000000001704'::uuid],
      now() + interval '3 days'
    )
    where repository_id = '17000000-0000-0000-0000-000000001704'
      and current_id = '17000000-0000-0000-0000-0000000017d2'
      and current_category = 'listed'
      and scheduled_id = '17000000-0000-0000-0000-0000000017d3'
      and scheduled_category = 'practice'
  ),
  'Repo D transitions accurately at half-open boundary (now + 3 days) to listed with next scheduled practice'
);

-- Repo D at now() + 11 days: final open-ended practice is current, no scheduled period left
select ok(
  exists (
    select 1
    from public.resolve_repository_classifications(
      array['17000000-0000-0000-0000-000000001704'::uuid],
      now() + interval '11 days'
    )
    where repository_id = '17000000-0000-0000-0000-000000001704'
      and current_id = '17000000-0000-0000-0000-0000000017d3'
      and current_category = 'practice'
      and scheduled_id is null
  ),
  'Repo D resolves final practice period at now + 11 days with no scheduled period'
);

-- Repo E: expired + revoked only
select ok(
  exists (
    select 1
    from public.resolve_repository_classifications(array['17000000-0000-0000-0000-000000001705'::uuid], now())
    where repository_id = '17000000-0000-0000-0000-000000001705'
      and current_id is null
      and scheduled_id is null
      and history_count = 1
      and revocation_count = 1
  ),
  'Repo E expired revoked period yields no current/scheduled classification and revocation_count = 1'
);

-- Repo G: expired non-revoked only
select ok(
  exists (
    select 1
    from public.resolve_repository_classifications(array['17000000-0000-0000-0000-000000001707'::uuid], now())
    where repository_id = '17000000-0000-0000-0000-000000001707'
      and current_id is null
      and scheduled_id is null
      and history_count = 1
      and revocation_count = 0
  ),
  'Repo G expired non-revoked period yields no current/scheduled classification and revocation_count = 0'
);

-- Repo F: empty history
select ok(
  exists (
    select 1
    from public.resolve_repository_classifications(array['17000000-0000-0000-0000-000000001706'::uuid], now())
    where repository_id = '17000000-0000-0000-0000-000000001706'
      and current_id is null
      and scheduled_id is null
      and history_count = 0
      and revocation_count = 0
  ),
  'Repo F with empty history returns null current/scheduled and zero counts'
);

-- Deduplication, empty array, and deterministic ordering by repository_id asc
select is(
  (
    select count(*)
    from public.resolve_repository_classifications(
      array[
        '17000000-0000-0000-0000-000000001702'::uuid,
        '17000000-0000-0000-0000-000000001701'::uuid,
        '17000000-0000-0000-0000-000000001701'::uuid
      ],
      now()
    )
  ),
  2::bigint,
  'resolve_repository_classifications deduplicates repeated repository IDs'
);

select is(
  (select count(*) from public.resolve_repository_classifications(array[]::uuid[], now())),
  0::bigint,
  'resolve_repository_classifications handles empty UUID array cleanly'
);

select is(
  (
    select array_agg(repository_id)
    from public.resolve_repository_classifications(
      array[
        '17000000-0000-0000-0000-000000001703'::uuid,
        '17000000-0000-0000-0000-000000001701'::uuid,
        '17000000-0000-0000-0000-000000001702'::uuid
      ],
      now()
    )
  ),
  array[
    '17000000-0000-0000-0000-000000001701'::uuid,
    '17000000-0000-0000-0000-000000001702'::uuid,
    '17000000-0000-0000-0000-000000001703'::uuid
  ],
  'resolve_repository_classifications returns rows in stable deterministic repository_id order'
);

-- ---------------------------------------------------------------------------
-- 3. Repository-scoped paginated history ordering & deep pagination (>1,000 rows)
-- ---------------------------------------------------------------------------

-- Page 1 (top 20) starts with the current open-ended practice classification
select is(
  (
    select id
    from public.repository_classifications
    where repository_id = '17000000-0000-0000-0000-000000001702'
    order by effective_period desc, created_at desc, id desc
    limit 1 offset 0
  ),
  '17000000-0000-0000-0000-0000000017b1'::uuid,
  'Repository-scoped history page 1 starts with the latest effective_period record'
);

-- Page 1 and Page 2 are strictly non-overlapping and monotonically descending
select ok(
  (
    with p1 as (
      select id, effective_period
      from public.repository_classifications
      where repository_id = '17000000-0000-0000-0000-000000001702'
      order by effective_period desc, created_at desc, id desc
      limit 20 offset 0
    ),
    p2 as (
      select id, effective_period
      from public.repository_classifications
      where repository_id = '17000000-0000-0000-0000-000000001702'
      order by effective_period desc, created_at desc, id desc
      limit 20 offset 20
    )
    select
      (select count(*) from p1) = 20
      and (select count(*) from p2) = 20
      and not exists (select 1 from p1 join p2 on p1.id = p2.id)
      and (select min(lower(effective_period)) from p1) > (select max(lower(effective_period)) from p2)
  ),
  'History page 1 and page 2 are non-overlapping and strictly ordered by effective_period desc'
);

-- Deep page past row 1,000 (offset 1190, limit 20) returns the exact final 11 oldest records
select is(
  (
    select count(*)
    from (
      select id
      from public.repository_classifications
      where repository_id = '17000000-0000-0000-0000-000000001702'
      order by effective_period desc, created_at desc, id desc
      limit 20 offset 1190
    ) tail_page
  ),
  11::bigint,
  'Repository-scoped history pagination cleanly reads deep pages beyond row 1,000'
);

-- Composite B-tree index exists on repository_classifications
select ok(
  exists (
    select 1
    from pg_indexes
    where schemaname = 'public'
      and tablename = 'repository_classifications'
      and indexname = 'repository_classifications_repo_period_idx'
  ),
  'Composite B-tree index repository_classifications_repo_period_idx exists for paginated history queries'
);

reset role;

select * from finish();

rollback;
