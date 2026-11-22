-- F11 Gap 2 hardening: protect public.issue_claims against mutation of
-- immutable identity/timing fields, reactivation of ended claims, and
-- client-spoofed ended_at timestamps while preserving owner release/completion
-- and trusted expiration inside public.claim_issue.
--
-- Security note: preserves 20261115120000_security_private_execute.sql by
-- granting EXECUTE only on this single SECURITY INVOKER trigger function.

create or replace function private.guard_issue_claim_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.id, new.issue_id, new.membership_id, new.claimed_at, new.expires_at)
     is distinct from
     (old.id, old.issue_id, old.membership_id, old.claimed_at, old.expires_at) then
    raise exception 'Issue claim identity and timing fields are immutable'
      using errcode = '42501';
  end if;

  if old.status <> 'active' then
    raise exception 'Ended issue claims cannot be modified or reactivated'
      using errcode = '42501';
  end if;

  if private.is_api_write() then
    if new.status not in ('released', 'completed') then
      raise exception 'Claimants can only release or complete an active claim'
        using errcode = '42501';
    end if;

    if new.ended_at is not null then
      raise exception 'ended_at is server-managed and cannot be set directly'
        using errcode = '42501';
    end if;

    new.ended_at := now();
  else
    if new.status <> 'active' and new.ended_at is null then
      new.ended_at := now();
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists issue_claims_guard_update on public.issue_claims;

create trigger issue_claims_guard_update
before update on public.issue_claims
for each row execute function private.guard_issue_claim_update();

grant execute on function private.guard_issue_claim_update() to authenticated, service_role;
