-- Enforce the transition for every evidence command, including later reattempts.
create or replace function private.guard_assessment_submission()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and (new.definition_id, new.membership_id, new.attempt_number)
     is distinct from (old.definition_id, old.membership_id, old.attempt_number) then
    raise exception 'Submission identity cannot change';
  end if;

  if new.status = 'withdrawn' and (
    new.submitted_at is null
    or (tg_op = 'UPDATE' and old.status not in ('submitted', 'withdrawn'))
  ) then
    raise exception 'Submit evidence before withdrawing it' using errcode = 'P2407';
  end if;

  if private.is_api_write() then
    if tg_op = 'UPDATE' and old.status <> 'draft' and not (old.status = 'submitted' and new.status = 'withdrawn') then
      raise exception 'Submitted assessments are immutable';
    end if;
    if new.status not in ('draft', 'submitted', 'withdrawn') then
      raise exception 'Learners cannot set status %', new.status;
    end if;
  end if;

  if new.status = 'submitted' and new.submitted_at is null then
    new.submitted_at := now();
  end if;

  return new;
end;
$$;

-- Repair first attempts that the old command withdrew before submitting.
-- Keep the original evidence and record the correction without rewriting audit history.
do $$
declare
  v_restored record;
begin
  for v_restored in
    update public.assessment_submissions s
    set status = 'draft'
    from public.assessment_definitions d
    where s.definition_id = d.id and d.kind <> 'graduation_review'
      and s.attempt_number = 1 and s.status = 'withdrawn' and s.submitted_at is null
    returning s.id, d.cohort_id
  loop
    perform private.record_audit(
      'assessment.evidence.draft_restored', 'assessment_submissions', v_restored.id,
      v_restored.cohort_id, 'First attempt withdrawn before submission'
    );
  end loop;
end;
$$;
