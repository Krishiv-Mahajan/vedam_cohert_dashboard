-- The per-member ingestion quota.
--
-- Run against a database with every migration applied:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/pull-requests/ingestion_quota.sql
--
-- One transaction, rolled back.

\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000f1', 'ingester@test.local'),
  ('00000000-0000-0000-0000-0000000000f2', 'stranger@test.local'),
  ('00000000-0000-0000-0000-0000000000f3', 'chair@test.local');

insert into public.role_grants (user_id, role, scope_type, status, reason, requested_by, decided_by, decided_at)
values ('00000000-0000-0000-0000-0000000000f1', 'verification_lead', 'global', 'active', 'fixture',
        '00000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-0000000000f3', now());

set local role service_role;

do $$
declare
  v_allowed integer := 0;
  v_refused integer := 0;
  v_result boolean;
  i integer;
begin
  -- Ten reservations succeed, the eleventh does not, and no contribution claim
  -- exists at any point: this endpoint records evidence, not claims.
  for i in 1..10 loop
    v_result := public.reserve_github_ingestion_slot('00000000-0000-0000-0000-0000000000f1'::uuid, 10, 60);
    if v_result then
      v_allowed := v_allowed + 1;
    end if;
  end loop;

  if v_allowed <> 10 then
    raise exception 'Test 1 failed: only % of ten reservations were allowed', v_allowed;
  end if;

  v_result := public.reserve_github_ingestion_slot('00000000-0000-0000-0000-0000000000f1'::uuid, 10, 60);
  if v_result then
    v_refused := 1;
  end if;

  if v_refused <> 0 then
    raise exception 'Test 1 failed: an eleventh reservation was allowed in the same window';
  end if;

  if (select coalesce(sum(requests), 0) from public.github_ingestion_requests
      where user_id = '00000000-0000-0000-0000-0000000000f1') <> 10 then
    raise exception 'Test 1 failed: the reserved count is not ten';
  end if;

  if exists (select 1 from public.contribution_claims) then
    raise exception 'Test 1 failed: a claim was created by reserving a slot';
  end if;

  raise notice 'ok: ten reservations are allowed, the eleventh is refused, and no claim is involved';

  -- A different window starts fresh.
  if not public.reserve_github_ingestion_slot('00000000-0000-0000-0000-0000000000f1'::uuid, 10, 1) then
    raise exception 'Test 2 failed: a fresh window was already full';
  end if;
  raise notice 'ok: a new window starts with its own allowance';

  -- An actor with no authority cannot reserve at all.
  begin
    perform public.reserve_github_ingestion_slot('00000000-0000-0000-0000-0000000000f2'::uuid, 10, 60);
    raise exception 'Test 3 failed: an actor with no authority reserved a slot';
  exception
    when insufficient_privilege then
      null;
  end;
  raise notice 'ok: an actor without authority cannot reserve a slot';
end $$;

reset role;

-- The local harness grants execute on every function to authenticated in one
-- blanket statement after the migrations, which the real project does not, so
-- the function's own revoke is re-applied here before the permission check.
revoke all on function public.reserve_github_ingestion_slot(uuid, integer, integer) from anon, authenticated;
grant execute on function public.reserve_github_ingestion_slot(uuid, integer, integer) to service_role;

-- A member session cannot reserve directly either.
set local role authenticated;

do $$
begin
  begin
    perform public.reserve_github_ingestion_slot('00000000-0000-0000-0000-0000000000f1'::uuid, 10, 60);
    raise exception 'Test 4 failed: a member session reserved a slot directly';
  exception
    when insufficient_privilege then
      null;
  end;
  raise notice 'ok: a member session cannot reserve a slot directly';
end $$;

reset role;

rollback;
