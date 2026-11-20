-- ============================================================================
-- Migration: 20261119210000_f35_graduation_and_alumni_hardening.sql
-- Domain: F35 Continue after graduation (S16 / A01)
-- Purpose:
--   1. Harden complete_graduation command RPC with handover validation,
--      substantive outcome checks, D12 assertion, and enriched audit recording.
--   2. Ensure scoped programme staff (governance, curriculum_lead) can read
--      alumni memberships within their cohort scope.
--   3. Add performance and constraint indexes for graduation & alumni tables.
-- ============================================================================

-- 1. Performance and lookup indexes
create index if not exists graduation_records_signed_by_idx
  on public.graduation_records (signed_by);

create index if not exists graduation_records_policy_version_idx
  on public.graduation_records (policy_version_id);

create index if not exists alumni_memberships_user_status_idx
  on public.alumni_memberships (user_id, status);

create index if not exists alumni_memberships_directory_opt_in_idx
  on public.alumni_memberships (directory_opt_in)
  where directory_opt_in = true and status = 'active';

-- 2. Scoped RLS read policy on alumni_memberships for programme staff
drop policy if exists "alumni: governance reads" on public.alumni_memberships;
drop policy if exists "alumni: programme staff read scoped" on public.alumni_memberships;

create policy "alumni: programme staff read scoped"
on public.alumni_memberships for select to authenticated
using (
  exists (
    select 1 from public.cohort_memberships m
    where m.id = alumni_memberships.membership_id
      and private.has_role(array['governance', 'curriculum_lead']::public.app_role[], m.cohort_id)
  )
  or private.holds_any_role(array['governance']::public.app_role[])
);

-- 3. Hardened complete_graduation procedure
create or replace function public.complete_graduation(
  p_membership_id uuid,
  p_learning_outcome text,
  p_handover_completed_at timestamptz,
  p_transcript_summary text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_membership public.cohort_memberships;
  v_actor uuid;
  v_policy public.policy_versions;
  v_id uuid;
begin
  -- 1. Row locking to prevent concurrent graduation attempts
  select * into v_membership
  from public.cohort_memberships
  where id = p_membership_id
  for update;

  if v_membership.id is null then
    raise exception 'Cohort membership % does not exist', p_membership_id
      using errcode = 'P0002';
  end if;

  if v_membership.status = 'graduated' then
    raise exception 'Member is already graduated'
      using errcode = '23505';
  end if;

  if v_membership.status <> 'active' then
    raise exception 'Only active members can graduate (current status: %)', v_membership.status
      using errcode = '22023';
  end if;

  -- 2. Authorization: governance or curriculum_lead scoped to cohort
  v_actor := private.require_role(
    array['governance', 'curriculum_lead']::public.app_role[],
    v_membership.cohort_id
  );

  -- 3. Self-graduation prevention
  if v_actor = v_membership.user_id then
    raise exception 'Members cannot sign their own graduation'
      using errcode = '42501';
  end if;

  -- 4. Handover validation
  if p_handover_completed_at is null then
    raise exception 'Handover completion timestamp is required'
      using errcode = '22023';
  end if;

  if p_handover_completed_at > now() then
    raise exception 'Handover completion timestamp cannot be in the future'
      using errcode = '22023';
  end if;

  if p_handover_completed_at < v_membership.joined_at then
    raise exception 'Handover completion timestamp cannot precede cohort enrollment date'
      using errcode = '22023';
  end if;

  -- 5. Learning outcome validation
  if p_learning_outcome is null or trim(p_learning_outcome) = '' or char_length(trim(p_learning_outcome)) < 10 then
    raise exception 'Learning outcome must be substantive (at least 10 characters)'
      using errcode = '22023';
  end if;

  if char_length(p_learning_outcome) > 2000 then
    raise exception 'Learning outcome cannot exceed 2000 characters'
      using errcode = '22023';
  end if;

  -- 6. D12 assertion and active policy version binding
  perform private.assert_decision_resolved('D12');
  v_policy := private.active_policy_version('graduate_terms');

  -- 7. Insert graduation record (triggers graduation_records_create_alumni)
  insert into public.graduation_records (
    membership_id,
    learning_outcome,
    handover_completed_at,
    transcript_summary,
    signed_by,
    policy_version_id
  )
  values (
    p_membership_id,
    trim(p_learning_outcome),
    p_handover_completed_at,
    nullif(trim(p_transcript_summary), ''),
    v_actor,
    v_policy.id
  )
  returning id into v_id;

  -- 8. Transition cohort membership status to graduated
  perform set_config('app.status_reason', 'Graduated', true);
  update public.cohort_memberships
  set status = 'graduated', graduated_at = now()
  where id = p_membership_id;

  -- 9. Record enriched audit trail event
  perform private.record_audit(
    'membership.graduated',
    'graduation_records',
    v_id,
    v_membership.cohort_id,
    null,
    v_policy.id,
    jsonb_build_object(
      'student_user_id', v_membership.user_id,
      'learning_outcome', trim(p_learning_outcome),
      'handover_completed_at', p_handover_completed_at,
      'transcript_summary', nullif(trim(p_transcript_summary), '')
    )
  );

  return v_id;
end;
$$;

grant execute on function public.complete_graduation(uuid, text, timestamptz, text) to authenticated;
