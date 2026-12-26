-- The appeal filing-window guard must resolve the decision the same way the
-- existing appeals guard does.
--
-- Both triggers are BEFORE INSERT on appeals, and this one runs first. The
-- existing guard is what fills claim_decision_id from the claim's latest decision
-- when the caller does not supply one, so the window guard saw a null decision and
-- raised "Unknown decision" on writes that were valid before it existed. It now
-- resolves the latest decision itself, and leaves a claim with no decision to the
-- existing guard, which already refuses that case with its own message.

create or replace function private.guard_appeal_filing_window()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_decision_id uuid;
  v_decided_at timestamptz;
  v_window integer;
begin
  v_decision_id := coalesce(new.claim_decision_id, private.latest_claim_decision(new.claim_id));

  select created_at into v_decided_at from public.claim_decisions where id = v_decision_id;

  -- No decision yet: the existing guard refuses this, with a better message.
  if v_decided_at is null then
    return new;
  end if;

  v_window := private.appeal_filing_window();

  if now() > v_decided_at + make_interval(days => v_window) then
    raise exception 'The % day filing window closed on %',
      v_window,
      to_char(v_decided_at + make_interval(days => v_window), 'YYYY-MM-DD')
      using errcode = 'P0001';
  end if;

  return new;
end;
$$;

comment on function private.guard_appeal_filing_window() is
  'Refuses an appeal filed after the window the contribution_appeals policy sets, whichever path writes the row. Resolves the claim''s latest decision when the caller does not supply one.';
