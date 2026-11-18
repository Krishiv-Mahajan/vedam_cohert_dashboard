-- Migration: 20261118180000_role_grants_reason_validation.sql
-- Description: Enforce non-empty trimmed reasons and maximum length constraints (<= 1000 chars)
-- on public.decide_role_grant, public.revoke_role_grant, and public.role_grants table check constraint.
-- This closes the database-level audit gap where empty or whitespace-only revocation reasons
-- could be recorded in role_grants.

-- 1. Table check constraint on decision_reason and revoke_reason
alter table public.role_grants
  add constraint role_grants_reasons_length_check
  check (
    (decision_reason is null or (char_length(trim(decision_reason)) >= 1 and char_length(decision_reason) <= 1000))
    and
    (revoke_reason is null or (char_length(trim(revoke_reason)) >= 1 and char_length(revoke_reason) <= 1000))
  );

-- 2. Update public.decide_role_grant to enforce trimmed non-empty reason and length <= 1000
create or replace function public.decide_role_grant(p_grant_id uuid, p_approve boolean, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_role(array['governance']::public.app_role[]);
  v_grant public.role_grants;
  v_trimmed_reason text;
begin
  if p_reason is null or char_length(trim(p_reason)) = 0 then
    raise exception 'A decision reason is required';
  end if;

  v_trimmed_reason := trim(p_reason);

  if char_length(v_trimmed_reason) > 1000 then
    raise exception 'Decision reason cannot exceed 1000 characters';
  end if;

  select * into v_grant from public.role_grants where id = p_grant_id for update;

  if v_grant.id is null or v_grant.status <> 'pending_approval' then
    raise exception 'Role grant % is not awaiting approval', p_grant_id;
  end if;

  if v_actor in (v_grant.user_id, v_grant.requested_by) then
    raise exception 'Separation of duties: the grantee or requester cannot decide this grant'
      using errcode = '42501';
  end if;

  update public.role_grants
  set status = case when p_approve then 'active' else 'rejected' end::public.role_grant_status,
      decided_by = v_actor,
      decided_at = now(),
      decision_reason = v_trimmed_reason
  where id = p_grant_id;
end;
$$;

-- 3. Update public.revoke_role_grant to enforce trimmed non-empty reason and length <= 1000
create or replace function public.revoke_role_grant(p_grant_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_role(array['governance', 'platform_admin']::public.app_role[]);
  v_grant public.role_grants;
  v_trimmed_reason text;
begin
  if p_reason is null or char_length(trim(p_reason)) = 0 then
    raise exception 'A revocation reason is required';
  end if;

  v_trimmed_reason := trim(p_reason);

  if char_length(v_trimmed_reason) > 1000 then
    raise exception 'Revocation reason cannot exceed 1000 characters';
  end if;

  select * into v_grant from public.role_grants where id = p_grant_id for update;

  if v_grant.id is null or v_grant.status <> 'active' then
    raise exception 'Role grant % is not active', p_grant_id;
  end if;

  if v_grant.user_id = v_actor then
    raise exception 'Separation of duties: revoke your own grant through another approver'
      using errcode = '42501';
  end if;

  update public.role_grants
  set status = 'revoked', revoked_by = v_actor, revoked_at = now(), revoke_reason = v_trimmed_reason
  where id = p_grant_id;
end;
$$;
