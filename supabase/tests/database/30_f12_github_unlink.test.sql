-- F12 GitHub account unlink. Fixtures exist only within this rollback transaction.
begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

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

update public.policy_decisions
set status = 'resolved',
    resolved_by_version_id = '11000000-0000-0000-0000-000000000001',
    resolved_by = '00000000-0000-0000-0000-0000000000a1',
    resolved_at = now()
where code = 'D08';

-- Linking records the handle, and the guard refuses a change of identity.
insert into public.github_accounts (id, user_id, github_user_id, login, status) values
  ('40000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000b1', 700000001, 'student1', 'active')
on conflict (id) do nothing;

select is(
  (select count(*)::integer from public.github_login_history where github_account_id = '40000000-0000-0000-0000-000000000001'),
  1,
  'linking records the handle in the login history'
);

select throws_ok(
  $$update public.github_accounts set github_user_id = 700000002 where id = '40000000-0000-0000-0000-000000000001'$$,
  'P0001', null, 'the GitHub identity cannot be edited in place'
);

-- Unlinking ends the row and keeps it, so earlier awards still resolve.
select lives_ok(
  $$update public.github_accounts
    set status = 'unlinked', unlinked_at = now(), unlink_reason = 'Member disconnected the GitHub account.'
    where id = '40000000-0000-0000-0000-000000000001'$$,
  'the account can be unlinked'
);

select is(
  (select status::text from public.github_accounts where id = '40000000-0000-0000-0000-000000000001'),
  'unlinked',
  'the row stays and is marked unlinked rather than deleted'
);

insert into public.github_accounts (id, user_id, github_user_id, login, status) values
  ('40000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000a1', 700000002, 'gov1', 'active')
on conflict (id) do nothing;

select throws_ok(
  $$update public.github_accounts set status = 'unlinked' where id = '40000000-0000-0000-0000-000000000002'$$,
  '23514', null, 'an unlink must say when and why'
);

select * from pgtap.finish();
rollback;
