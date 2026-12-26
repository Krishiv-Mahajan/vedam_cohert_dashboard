-- Fix Journey 7 (#216): Add public.draft_offer_terms RPC for programme-wide
-- merchandise offer terms (benefit_item_id IS NULL) and allow platform_admin
-- alongside governance/finance_lead in approve_offer_terms (preserving 2-person rule).

create or replace function public.draft_offer_terms(
  p_id uuid,
  p_hold_hours integer,
  p_collection text,
  p_cancellation text,
  p_exchange text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_role(
    array['rewards_custodian', 'finance_lead', 'governance', 'platform_admin']::public.app_role[]
  );
  v_existing public.reward_offer_terms;
  v_version integer;
begin
  if p_id is null
    or p_hold_hours is null
    or p_hold_hours not between 1 and 596523
    or coalesce(length(btrim(p_collection)), 0) not between 1 and 2000
    or coalesce(length(btrim(p_cancellation)), 0) not between 1 and 2000
    or coalesce(length(btrim(p_exchange)), 0) not between 1 and 2000 then
    raise exception 'Complete offer terms are required' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('reward-offer-terms-version', 0));
  select * into v_existing from public.reward_offer_terms where id = p_id;
  if found then
    if v_existing.benefit_item_id is not null
      or (v_existing.drafted_by, v_existing.hold_duration, v_existing.collection_window,
          v_existing.cancellation_terms, v_existing.exchange_rules)
         is distinct from (v_actor, make_interval(hours => p_hold_hours),
          btrim(p_collection), btrim(p_cancellation), btrim(p_exchange)) then
      raise exception 'Terms request changed' using errcode = 'P3701';
    end if;
    return p_id;
  end if;

  select coalesce(max(version_number), 0) + 1
  into v_version
  from public.reward_offer_terms;

  insert into public.reward_offer_terms (
    id, benefit_item_id, version_number, hold_duration,
    collection_window, cancellation_terms, exchange_rules, drafted_by
  ) values (
    p_id, null, v_version, make_interval(hours => p_hold_hours),
    btrim(p_collection), btrim(p_cancellation), btrim(p_exchange), v_actor
  );

  perform private.record_audit('rewards.terms.drafted', 'reward_offer_terms', p_id);
  return p_id;
end;
$$;

revoke all on function public.draft_offer_terms(uuid, integer, text, text, text) from public, anon, authenticated;
grant execute on function public.draft_offer_terms(uuid, integer, text, text, text) to authenticated;

create or replace function public.approve_offer_terms(p_terms_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := private.require_role(array['governance', 'finance_lead', 'platform_admin']::public.app_role[]);
  v_terms public.reward_offer_terms;
begin
  perform pg_advisory_xact_lock(hashtextextended('reward-offer-terms-approval', 0));
  select * into v_terms from public.reward_offer_terms where id = p_terms_id for update;
  if v_terms.id is null or v_terms.status <> 'draft' or v_terms.benefit_item_id is not null then
    raise exception 'Offer terms % are not a programme-wide draft', p_terms_id;
  end if;
  if v_terms.drafted_by = v_actor then
    raise exception 'Separation of duties: the drafter cannot approve these terms' using errcode = '42501';
  end if;
  update public.reward_offer_terms set status = 'superseded' where status = 'approved' and benefit_item_id is null;
  update public.reward_offer_terms set status = 'approved', approved_by = v_actor, approved_at = now() where id = p_terms_id;
  perform private.record_audit('rewards.terms.approved', 'reward_offer_terms', p_terms_id);
end;
$$;
