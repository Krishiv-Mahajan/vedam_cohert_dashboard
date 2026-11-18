-- Operational Approvals Hardening
-- 1. Subject reference integrity check on public.approval_requests
-- 2. Standardized withdraw_approval_request RPC with audit logging
-- 3. Update private.guard_approval_request to route withdrawal through withdraw_approval_request

-- Subject references must be paired (both null or both non-null)
alter table public.approval_requests
  add constraint approval_requests_subject_check
  check ((subject_table is null) = (subject_id is null));

-- Standardize withdrawal through dedicated RPC with audit logging
create or replace function public.withdraw_approval_request(
  p_request_id uuid,
  p_reason text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request public.approval_requests;
  v_actor uuid;
begin
  if p_reason is null or char_length(trim(p_reason)) = 0 then
    raise exception 'Withdrawal reason is required';
  end if;

  select * into v_request
  from public.approval_requests
  where id = p_request_id
  for update;

  if v_request.id is null then
    raise exception 'Approval request % not found', p_request_id;
  end if;

  if v_request.status in ('approved', 'declined', 'withdrawn') then
    raise exception 'Approval request % is already % and cannot be withdrawn', p_request_id, v_request.status;
  end if;

  v_actor := (select auth.uid());
  if v_actor is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if v_actor <> v_request.requested_by and not private.holds_any_role(array['governance', 'platform_admin']::public.app_role[]) then
    raise exception 'Not authorized to withdraw this approval request' using errcode = '42501';
  end if;

  update public.approval_requests
  set status = 'withdrawn'
  where id = p_request_id;

  perform private.record_audit(
    'approval.withdrawn',
    'approval_requests',
    p_request_id,
    v_request.cohort_id,
    p_reason,
    null,
    jsonb_build_object('kind', v_request.kind, 'request_version', v_request.request_version)
  );

  return p_request_id;
end;
$$;

revoke execute on function public.withdraw_approval_request(uuid, text) from public;
grant execute on function public.withdraw_approval_request(uuid, text) to authenticated;

-- Update guard_approval_request to require withdraw_approval_request for status change
create or replace function private.guard_approval_request()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.kind, new.requested_by, new.approver_role, new.cohort_id)
     is distinct from (old.kind, old.requested_by, old.approver_role, old.cohort_id) then
    raise exception 'Approval request routing cannot change';
  end if;

  if old.status in ('approved', 'declined', 'withdrawn') and to_jsonb(new) - 'updated_at' <> to_jsonb(old) - 'updated_at' then
    raise exception 'Decided approval requests are immutable';
  end if;

  if (new.payload, new.title, new.summary, new.subject_table, new.subject_id)
     is distinct from (old.payload, old.title, old.summary, old.subject_table, old.subject_id) then
    new.request_version := old.request_version + 1;
    new.status := 'submitted';
  end if;

  if private.is_api_write() and new.status <> old.status and new.status <> 'submitted' then
    raise exception 'Use decide_approval_request to decide or withdraw_approval_request to withdraw';
  end if;

  return new;
end;
$$;
