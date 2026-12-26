-- F25 & F26: portfolio invalidation triggers on item revision / award
-- correction, and recognition period lifecycle command RPCs.
--
-- Keeps all append-only history rules intact:
-- - Revising public_title or public_summary on a portfolio_item immediately
--   ends any active (pending_approval or published) publication as 'withdrawn'
--   so edited wording cannot stay public without fresh consent and review.
-- - Reversing or correcting a contribution award immediately ends any active
--   publication referencing that award as 'removed'.
-- - Recognition periods move through draft -> approved (independent actor) ->
--   published -> withdrawn via SECURITY DEFINER RPCs with audit events.

-- ---------------------------------------------------------------------------
-- F25: Invalidate active publications when an item is revised
-- ---------------------------------------------------------------------------

create or replace function private.invalidate_publication_on_item_revision()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pub record;
  v_actor uuid;
  v_reason text := 'Portfolio item revised; fresh consent and review required';
begin
  if (new.public_title, new.public_summary)
     is not distinct from (old.public_title, old.public_summary) then
    return new;
  end if;

  v_actor := coalesce((select auth.uid()), private.portfolio_item_owner(new.id));

  for v_pub in
    select id
    from public.portfolio_publications
    where portfolio_item_id = new.id
      and status in ('pending_approval', 'published')
    for update
  loop
    update public.portfolio_publications
    set status = 'withdrawn',
        ended_at = now(),
        ended_by = v_actor,
        end_reason = v_reason
    where id = v_pub.id;

    perform private.record_audit(
      'portfolio.consent.withdrawn',
      'portfolio_publications',
      v_pub.id,
      null,
      v_reason,
      null,
      jsonb_build_object('portfolio_item_id', new.id, 'trigger', 'item_revision')
    );
  end loop;

  return new;
end;
$$;

create trigger portfolio_items_invalidate_publication
after update of public_title, public_summary on public.portfolio_items
for each row execute function private.invalidate_publication_on_item_revision();

-- ---------------------------------------------------------------------------
-- F25: Invalidate active publications when a backing award is corrected/reversed
-- ---------------------------------------------------------------------------

create or replace function private.invalidate_publication_on_award_correction()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pub record;
  v_reason text;
begin
  v_reason := case
    when new.new_tier is null then 'Underlying contribution award reversed'
    else 'Underlying contribution award corrected; re-consent required'
  end;

  for v_pub in
    select pp.id, pp.portfolio_item_id
    from public.portfolio_publications pp
    join public.portfolio_items pi on pi.id = pp.portfolio_item_id
    where pi.contribution_award_id = new.award_id
      and pp.status in ('pending_approval', 'published')
    for update of pp
  loop
    update public.portfolio_publications
    set status = 'removed',
        ended_at = now(),
        ended_by = new.created_by,
        end_reason = v_reason
    where id = v_pub.id;

    perform private.record_audit(
      'portfolio.publication.removed',
      'portfolio_publications',
      v_pub.id,
      null,
      v_reason,
      null,
      jsonb_build_object(
        'portfolio_item_id', v_pub.portfolio_item_id,
        'award_id', new.award_id,
        'correction_id', new.id,
        'new_tier', new.new_tier
      )
    );
  end loop;

  return new;
end;
$$;

create trigger award_corrections_invalidate_portfolio_publication
after insert on public.award_corrections
for each row execute function private.invalidate_publication_on_award_correction();

-- ---------------------------------------------------------------------------
-- F26: Recognition period lifecycle RPCs
-- ---------------------------------------------------------------------------

create or replace function public.draft_recognition_period(
  p_name text,
  p_audience public.recognition_audience,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_cohort_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_role(
    array['community_publisher', 'governance']::public.app_role[],
    p_cohort_id
  );
  v_name text;
  v_id uuid;
begin
  v_name := trim(coalesce(p_name, ''));
  if char_length(v_name) < 1 or char_length(v_name) > 200 then
    raise exception 'Recognition period name must be between 1 and 200 characters'
      using errcode = '22023';
  end if;

  if p_starts_at is null or p_ends_at is null or p_ends_at <= p_starts_at then
    raise exception 'Recognition period end time must be after its start time'
      using errcode = '22023';
  end if;

  insert into public.recognition_periods (
    cohort_id, name, audience, starts_at, ends_at, status, drafted_by
  )
  values (
    p_cohort_id, v_name, p_audience, p_starts_at, p_ends_at, 'draft', v_actor
  )
  returning id into v_id;

  perform private.record_audit(
    'recognition.period.drafted',
    'recognition_periods',
    v_id,
    p_cohort_id,
    null,
    null,
    jsonb_build_object('name', v_name, 'audience', p_audience)
  );

  return v_id;
end;
$$;

create or replace function public.approve_recognition_period(
  p_period_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_period public.recognition_periods;
  v_actor uuid;
begin
  select * into v_period
  from public.recognition_periods
  where id = p_period_id
  for update;

  if v_period.id is null then
    raise exception 'Recognition period % not found', p_period_id;
  end if;

  v_actor := private.require_role(
    array['community_publisher', 'governance']::public.app_role[],
    v_period.cohort_id
  );

  if v_period.status <> 'draft' then
    raise exception 'Only draft recognition periods can be approved';
  end if;

  if v_period.drafted_by = v_actor then
    raise exception 'Separation of duties: the drafter cannot approve this recognition period'
      using errcode = '42501';
  end if;

  update public.recognition_periods
  set status = 'approved',
      approved_by = v_actor
  where id = p_period_id;

  perform private.record_audit(
    'recognition.period.approved',
    'recognition_periods',
    p_period_id,
    v_period.cohort_id,
    null,
    v_period.policy_version_id,
    jsonb_build_object('name', v_period.name, 'audience', v_period.audience)
  );
end;
$$;

create or replace function public.publish_recognition_period(
  p_period_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_period public.recognition_periods;
  v_actor uuid;
begin
  select * into v_period
  from public.recognition_periods
  where id = p_period_id
  for update;

  if v_period.id is null then
    raise exception 'Recognition period % not found', p_period_id;
  end if;

  v_actor := private.require_role(
    array['community_publisher', 'governance']::public.app_role[],
    v_period.cohort_id
  );

  if v_period.status <> 'approved' then
    raise exception 'Only approved recognition periods can be published';
  end if;

  update public.recognition_periods
  set status = 'published',
      published_by = v_actor,
      published_at = now()
  where id = p_period_id;

  perform private.record_audit(
    'recognition.period.published',
    'recognition_periods',
    p_period_id,
    v_period.cohort_id,
    null,
    v_period.policy_version_id,
    jsonb_build_object('name', v_period.name, 'audience', v_period.audience)
  );
end;
$$;

create or replace function public.withdraw_recognition_period(
  p_period_id uuid,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_period public.recognition_periods;
  v_actor uuid;
begin
  select * into v_period
  from public.recognition_periods
  where id = p_period_id
  for update;

  if v_period.id is null then
    raise exception 'Recognition period % not found', p_period_id;
  end if;

  v_actor := private.require_role(
    array['community_publisher', 'governance']::public.app_role[],
    v_period.cohort_id
  );

  if v_period.status not in ('draft', 'approved', 'published') then
    raise exception 'Recognition period % is already withdrawn', p_period_id;
  end if;

  update public.recognition_periods
  set status = 'withdrawn'
  where id = p_period_id;

  perform private.record_audit(
    'recognition.period.withdrawn',
    'recognition_periods',
    p_period_id,
    v_period.cohort_id,
    nullif(trim(coalesce(p_reason, '')), ''),
    v_period.policy_version_id,
    jsonb_build_object('name', v_period.name, 'audience', v_period.audience)
  );
end;
$$;

revoke all on function public.draft_recognition_period(text, public.recognition_audience, timestamptz, timestamptz, uuid) from public, anon;
grant execute on function public.draft_recognition_period(text, public.recognition_audience, timestamptz, timestamptz, uuid) to authenticated;

revoke all on function public.approve_recognition_period(uuid) from public, anon;
grant execute on function public.approve_recognition_period(uuid) to authenticated;

revoke all on function public.publish_recognition_period(uuid) from public, anon;
grant execute on function public.publish_recognition_period(uuid) to authenticated;

revoke all on function public.withdraw_recognition_period(uuid, text) from public, anon;
grant execute on function public.withdraw_recognition_period(uuid, text) to authenticated;
