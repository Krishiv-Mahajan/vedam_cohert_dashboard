-- F11 curated issue integrity: keep repository_id and github_issue_number
-- immutable after creation so historical issue claims and future PR
-- attribution never drift across repositories or issue numbers.
--
-- Security note: preserves 20261115120000_security_private_execute.sql by
-- granting EXECUTE only on this single SECURITY INVOKER trigger function.

create or replace function private.guard_curated_issue_identity()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.repository_id, new.github_issue_number)
     is distinct from
     (old.repository_id, old.github_issue_number) then
    raise exception 'Curated issue repository and issue number are immutable';
  end if;

  return new;
end;
$$;

drop trigger if exists curated_issues_guard_identity on public.curated_issues;

create trigger curated_issues_guard_identity
before update on public.curated_issues
for each row execute function private.guard_curated_issue_identity();

grant execute on function private.guard_curated_issue_identity() to authenticated, service_role;
