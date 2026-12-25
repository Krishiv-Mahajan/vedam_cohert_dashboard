-- Fix #252: Align benefit offer terms RPC role gates and read RLS with /rewards
-- (canDraftTerms / canApproveTerms) and Journey 7 admin migrations
-- (20261224175500, 20261224190000). Separation of duties (drafted_by <> v_actor)
-- remains strictly enforced on approval.

alter policy "offer terms: reward staff read all"
on public.reward_offer_terms
using (private.has_role(array['rewards_custodian', 'finance_lead', 'governance', 'platform_admin']::public.app_role[]));

create or replace function public.draft_benefit_offer_terms(
  p_id uuid,p_item_id uuid,p_hold_hours integer,p_collection text,p_cancellation text,p_exchange text
) returns uuid language plpgsql security definer set search_path='' as $$
declare
  v_actor uuid := private.require_role(
    array['rewards_custodian','finance_lead','platform_admin','governance']::public.app_role[]
  );
  v_item public.reward_items;
  v_existing public.reward_offer_terms;
  v_version integer;
begin
  if p_id is null or p_item_id is null or p_hold_hours is null or p_hold_hours not between 1 and 596523
    or coalesce(length(btrim(p_collection)),0) not between 1 and 2000
    or coalesce(length(btrim(p_cancellation)),0) not between 1 and 2000
    or coalesce(length(btrim(p_exchange)),0) not between 1 and 2000 then
    raise exception 'Complete offer terms are required' using errcode='22023';
  end if;
  select * into v_item from public.reward_items where id=p_item_id and kind='benefit' for update;
  if not found then raise exception 'Benefit unavailable' using errcode='P0002'; end if;
  perform pg_advisory_xact_lock(hashtextextended('reward-offer-terms-version',0));
  select * into v_existing from public.reward_offer_terms where id=p_id;
  if found then
    if (v_existing.benefit_item_id,v_existing.drafted_by,v_existing.hold_duration,
        v_existing.collection_window,v_existing.cancellation_terms,v_existing.exchange_rules)
      is distinct from (p_item_id,v_actor,make_interval(hours=>p_hold_hours),
        btrim(p_collection),btrim(p_cancellation),btrim(p_exchange)) then
      raise exception 'Terms request changed' using errcode='P3701';
    end if;
    return p_id;
  end if;
  if v_item.status not in ('proposed','confirmed','published') then
    raise exception 'Benefit is unavailable for new terms' using errcode='P3701';
  end if;
  select coalesce(max(version_number),0)+1 into v_version from public.reward_offer_terms;
  insert into public.reward_offer_terms
    (id,benefit_item_id,version_number,hold_duration,collection_window,cancellation_terms,exchange_rules,drafted_by)
  values (p_id,p_item_id,v_version,make_interval(hours=>p_hold_hours),btrim(p_collection),btrim(p_cancellation),btrim(p_exchange),v_actor);
  perform private.record_audit('rewards.benefit.terms.drafted','reward_offer_terms',p_id);
  return p_id;
end;
$$;
revoke all on function public.draft_benefit_offer_terms(uuid,uuid,integer,text,text,text) from public,anon,authenticated;
grant execute on function public.draft_benefit_offer_terms(uuid,uuid,integer,text,text,text) to authenticated;

create or replace function public.approve_benefit_offer_terms(p_id uuid,p_expected jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare
  v_actor uuid := private.require_role(
    array['governance','finance_lead','platform_admin']::public.app_role[]
  );
  v_terms public.reward_offer_terms;
  v_item public.reward_items;
begin
  select * into v_terms from public.reward_offer_terms where id=p_id;
  select * into v_item from public.reward_items where id=v_terms.benefit_item_id and kind='benefit' for update;
  if not found then raise exception 'Benefit terms unavailable' using errcode='P0002'; end if;
  select * into v_terms from public.reward_offer_terms where id=p_id for update;
  if v_terms.drafted_by=v_actor then
    raise exception 'An independent reviewer is required' using errcode='42501';
  end if;
  if p_expected is distinct from jsonb_build_object(
    'item_id',v_terms.benefit_item_id,'version',v_terms.version_number,'hold',v_terms.hold_duration::text,
    'collection',v_terms.collection_window,'cancellation',v_terms.cancellation_terms,'exchange',v_terms.exchange_rules) then
    raise exception 'Terms changed; refresh and review' using errcode='P3701';
  end if;
  if v_terms.status='approved' and v_terms.approved_by=v_actor then return; end if;
  if v_terms.status <> 'draft' or v_item.status not in ('proposed','confirmed','published') then
    raise exception 'Benefit terms unavailable' using errcode='P3701';
  end if;
  update public.reward_offer_terms set status='approved',approved_by=v_actor,approved_at=now() where id=p_id;
  perform private.record_audit('rewards.benefit.terms.approved','reward_offer_terms',p_id);
end;
$$;
revoke all on function public.approve_benefit_offer_terms(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.approve_benefit_offer_terms(uuid,jsonb) to authenticated;
