-- A member can challenge a contribution decision, within a window the policy
-- sets.
--
-- The appeals tables, the panel assignment and the decision command already
-- exist, and a member can already insert their own appeal row. What was missing
-- was the window: nothing stopped an appeal years after the decision, because the
-- filing deadline was never written down anywhere. This adds the deadline as a
-- policy value, enforces it on every insert rather than only on the command, and
-- adds the read the member needs to see which decisions they may still appeal.
--
-- The filing window is a policy value, not a constant. The council's answer on
-- 23 December was fourteen days from the decision, recorded here as a draft so
-- governance approves it like every other policy value; until that version is
-- approved, filing fails closed rather than assuming a number.

insert into public.policies (key, title, description)
values (
  'contribution_appeals',
  'Contribution appeals',
  'How long a member has to appeal a contribution decision.'
)
on conflict (key) do nothing;

do $$
declare
  v_drafter uuid := nullif(current_setting('vedam.policy_drafted_by', true), '')::uuid;
  v_policy uuid;
begin
  select id into v_policy from public.policies where key = 'contribution_appeals';

  if v_drafter is null or not exists (select 1 from public.profiles where id = v_drafter) then
    raise notice 'Skipped drafting the contribution appeals policy: set vedam.policy_drafted_by to a profile id to record the fourteen day window.';
    return;
  end if;

  if exists (select 1 from public.policy_versions where policy_id = v_policy) then
    return;
  end if;

  insert into public.policy_versions (
    policy_id, version_number, status, config, public_summary, drafted_by
  )
  values (
    v_policy,
    1,
    'draft',
    '{"filing_window_days": 14}'::jsonb,
    'A member may appeal a contribution decision within fourteen days of it.',
    v_drafter
  );
end;
$$;

-- The window applies to the table, not just to the command: a member who inserts
-- an appeal row directly is refused on the same terms.
create function private.guard_appeal_filing_window()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_decided_at timestamptz;
  v_window integer;
begin
  select created_at into v_decided_at from public.claim_decisions where id = new.claim_decision_id;

  if v_decided_at is null then
    raise exception 'Unknown decision' using errcode = '22023';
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
  'Refuses an appeal filed after the window the contribution_appeals policy sets, whichever path writes the row.';

create trigger appeals_filing_window_guard
before insert on public.appeals
for each row execute function private.guard_appeal_filing_window();

comment on table public.appeals is
  'A member''s challenge to a contribution decision. Filed through submit_contribution_appeal, which enforces the filing window from the contribution_appeals policy.';

create function private.appeal_filing_window()
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_policy public.policy_versions;
  v_days integer;
begin
  v_policy := private.active_policy_version('contribution_appeals');
  v_days := (private.policy_value(v_policy.id, array['filing_window_days']))::integer;

  if v_days is null or v_days < 0 then
    raise exception 'Blocked: the contribution appeals policy names no filing window'
      using errcode = 'P0001';
  end if;

  return v_days;
end;
$$;

comment on function private.appeal_filing_window() is
  'The filing window in days, read from the approved contribution_appeals policy. Raises rather than assuming a number.';

create function public.my_claim_decisions()
returns table (
  decision_id uuid,
  claim_id uuid,
  decision public.claim_decision,
  tier public.contribution_tier,
  safe_explanation text,
  decided_at timestamptz,
  filing_deadline timestamptz,
  appeal_id uuid,
  appeal_status public.appeal_status,
  can_appeal boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_window integer;
begin
  if v_actor is null then
    raise exception 'Sign in to see your decisions' using errcode = '42501';
  end if;

  -- A missing approved policy leaves the window unknown, which is reported as
  -- "cannot appeal yet" rather than as an error the member cannot act on.
  begin
    v_window := private.appeal_filing_window();
  exception
    when others then
      v_window := null;
  end;

  return query
  select
    d.id,
    d.claim_id,
    d.decision,
    d.tier,
    d.safe_explanation,
    d.created_at,
    case when v_window is null then null else d.created_at + make_interval(days => v_window) end,
    a.id,
    a.status,
    v_window is not null
      and a.id is null
      and now() <= d.created_at + make_interval(days => v_window)
  from public.claim_decisions d
  join public.contribution_claims c on c.id = d.claim_id
  join public.cohort_memberships m on m.id = c.claimant_membership_id
  left join public.appeals a on a.claim_decision_id = d.id and a.appellant_id = v_actor
  where m.user_id = v_actor
  order by d.created_at desc;
end;
$$;

comment on function public.my_claim_decisions() is
  'The caller''s own contribution decisions, with the filing deadline and whether an appeal can still be filed. Read through the claimant membership, so a member never needs a staff read on claim_decisions.';

create function public.submit_contribution_appeal(
  p_claim_decision_id uuid,
  p_grounds text,
  p_additional_evidence text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_decision public.claim_decisions;
  v_claim public.contribution_claims;
  v_window integer;
  v_appeal uuid;
begin
  if v_actor is null then
    raise exception 'Sign in to appeal a decision' using errcode = '42501';
  end if;

  select * into v_decision from public.claim_decisions where id = p_claim_decision_id;

  if v_decision.id is null then
    raise exception 'Unknown decision' using errcode = '22023';
  end if;

  select * into v_claim from public.contribution_claims where id = v_decision.claim_id;

  if not exists (
    select 1
    from public.cohort_memberships m
    where m.id = v_claim.claimant_membership_id and m.user_id = v_actor
  ) then
    raise exception 'Only the member whose claim it is can appeal this decision'
      using errcode = '42501';
  end if;

  if p_grounds is null or char_length(btrim(p_grounds)) = 0 then
    raise exception 'Give the grounds for the appeal' using errcode = '22023';
  end if;

  if char_length(p_grounds) > 20000 or coalesce(char_length(p_additional_evidence), 0) > 20000 then
    raise exception 'Grounds and evidence must each be under 20000 characters'
      using errcode = '22023';
  end if;

  if exists (select 1 from public.appeals a where a.claim_decision_id = v_decision.id and a.appellant_id = v_actor) then
    raise exception 'This decision already has your appeal' using errcode = '23505';
  end if;

  v_window := private.appeal_filing_window();

  if now() > v_decision.created_at + make_interval(days => v_window) then
    raise exception 'The % day filing window closed on %',
      v_window,
      to_char(v_decision.created_at + make_interval(days => v_window), 'YYYY-MM-DD')
      using errcode = 'P0001';
  end if;

  insert into public.appeals (
    claim_id, claim_decision_id, appellant_id, grounds, additional_evidence, status, submitted_at
  )
  values (
    v_claim.id,
    v_decision.id,
    v_actor,
    btrim(p_grounds),
    nullif(btrim(coalesce(p_additional_evidence, '')), ''),
    'submitted',
    now()
  )
  returning id into v_appeal;

  return v_appeal;
end;
$$;

comment on function public.submit_contribution_appeal(uuid, text, text) is
  'Files an appeal on the caller''s own contribution decision, inside the filing window from the approved contribution_appeals policy.';

revoke all on function public.my_claim_decisions() from public, anon;
revoke all on function public.submit_contribution_appeal(uuid, text, text) from public, anon;
grant execute on function public.my_claim_decisions() to authenticated;
grant execute on function public.submit_contribution_appeal(uuid, text, text) to authenticated;
