-- Keep retirement independent of member reconciliation. Both entry points
-- lock variants before the offer, matching reservation and handover commands.
create function private.cancel_benefit_offer(
  p_item_id uuid, p_reason text, p_reservation_id uuid default null
)
returns uuid language plpgsql set search_path = '' as $$
declare
  v_status public.reward_item_status;
begin
  if p_reason is null or p_reason !~ '[^[:space:]]' or char_length(p_reason) not between 5 and 982 then
    raise exception 'A provider cancellation reason of 5 to 982 characters is required' using errcode = '22023';
  end if;

  select i.status into v_status from public.reward_items i
    where i.id = p_item_id and i.kind = 'benefit';
  if not found then
    raise exception 'Benefit unavailable' using errcode = 'P0002';
  end if;
  if v_status not in ('published', 'retired') then
    raise exception 'Only a published benefit can be cancelled' using errcode = 'P3701';
  end if;

  perform 1 from public.reward_variants where item_id = p_item_id order by id for update;
  select i.status into v_status from public.reward_items i
    where i.id = p_item_id and i.kind = 'benefit' for update;

  if v_status = 'retired' and exists (
    select 1 from public.audit_events where action = 'rewards.benefit.provider_cancelled'
      and entity_table = 'reward_items' and entity_id = p_item_id
  ) then
    return p_item_id;
  end if;
  if v_status is distinct from 'published' then
    raise exception 'Only a published benefit can be cancelled' using errcode = 'P3701';
  end if;

  update public.reward_items set status = 'retired' where id = p_item_id;
  update public.reward_variants set reconciliation_blocked = true
    where item_id = p_item_id and not reconciliation_blocked;
  perform private.record_audit('rewards.benefit.provider_cancelled', 'reward_items', p_item_id,
    null, p_reason, null, jsonb_strip_nulls(jsonb_build_object('reservation_id', p_reservation_id)));
  return p_item_id;
end;
$$;
revoke all on function private.cancel_benefit_offer(uuid, text, uuid) from public, anon, authenticated;

create function public.cancel_benefit_offer(p_item_id uuid, p_reason text)
returns uuid language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_role(array['rewards_custodian','finance_lead']::public.app_role[]);
  return private.cancel_benefit_offer(p_item_id, regexp_replace(p_reason, '^[[:space:]]+|[[:space:]]+$', '', 'g'));
end;
$$;
revoke all on function public.cancel_benefit_offer(uuid, text) from public, anon, authenticated;
grant execute on function public.cancel_benefit_offer(uuid, text) to authenticated;

alter table private.benefit_provider_failures
  add column failure_scope text not null default 'reservation' check (failure_scope in ('reservation','event'));

drop function public.process_benefit_provider_failure(uuid,text,public.reservation_status);

create function public.process_benefit_provider_failure(
  p_reservation_id uuid,p_reason text,p_expected_status public.reservation_status,
  p_scope text default 'reservation'
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_actor uuid := private.require_role(array['rewards_custodian','finance_lead']::public.app_role[]);
  v_reservation public.reward_reservations;
  v_previous private.benefit_provider_failures;
  v_reason text := btrim(p_reason);
  v_result jsonb;
  v_item_id uuid;
begin
  if p_scope is null or p_scope not in ('reservation','event') then
    raise exception 'Invalid provider failure scope' using errcode='22023';
  end if;
  if p_expected_status is null or p_expected_status not in ('reserved','ready_for_collection','fulfilled')
    or coalesce(length(v_reason),0) not between 5 and 982 then
    raise exception 'A provider failure reason of 5 to 982 characters is required' using errcode='22023';
  end if;
  select r.* into v_reservation from public.reward_reservations r
    join public.reward_variants v on v.id=r.variant_id
    join public.reward_items i on i.id=v.item_id
    where r.id=p_reservation_id and i.kind='benefit' for update of r;
  if not found then raise exception 'Benefit reservation unavailable' using errcode='P0002'; end if;
  select * into v_previous from private.benefit_provider_failures where reservation_id=p_reservation_id;
  if found then
    if (v_previous.recorded_by,v_previous.reason,v_previous.expected_status,v_previous.failure_scope)
      is distinct from (v_actor,v_reason,p_expected_status,p_scope) then
      raise exception 'Provider failure was already recorded' using errcode='P3701';
    end if;
    return v_previous.result;
  end if;
  if v_reservation.status <> p_expected_status then
    raise exception 'Reservation changed; review the provider failure again' using errcode='P3701';
  end if;
  select item_id into v_item_id from public.reward_variants where id=v_reservation.variant_id;
  if p_scope='event' then
    perform private.cancel_benefit_offer(v_item_id,v_reason,p_reservation_id);
  end if;

  v_result := private.process_benefit_provider_failure(p_reservation_id,v_reason);
  if p_expected_status in ('reserved','ready_for_collection') then
    -- The shared release returns the original held unit. Quarantine that unit
    -- in the same transaction so provider failure cannot reoffer capacity.
    update public.reward_variants set quarantined_qty=quarantined_qty+1 where id=v_reservation.variant_id;
    insert into public.stock_movements(variant_id,movement,quantity,reservation_id,actor_id)
      values(v_reservation.variant_id,'quarantine',1,p_reservation_id,v_actor);
  end if;

  insert into private.benefit_provider_failures(reservation_id,recorded_by,expected_status,reason,result,failure_scope)
    values(p_reservation_id,v_actor,p_expected_status,v_reason,v_result,p_scope);
  return v_result;
end;
$$;
revoke all on function public.process_benefit_provider_failure(uuid,text,public.reservation_status,text) from public,anon,authenticated;
grant execute on function public.process_benefit_provider_failure(uuid,text,public.reservation_status,text) to authenticated;

create or replace function public.draft_benefit_offer_terms(
  p_id uuid,p_item_id uuid,p_hold_hours integer,p_collection text,p_cancellation text,p_exchange text
) returns uuid language plpgsql security definer set search_path='' as $$
declare
  v_actor uuid := private.require_role(array['rewards_custodian','finance_lead']::public.app_role[]);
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

create or replace function public.approve_benefit_offer_terms(p_id uuid,p_expected jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare
  v_actor uuid := private.require_role(array['governance','finance_lead']::public.app_role[]);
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

create function public.rollover_future_benefit_terms(
  p_item_id uuid,p_previous_terms_id uuid,p_offer_terms_id uuid
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_item public.reward_items;
  v_previous public.reward_offer_terms;
  v_next public.reward_offer_terms;
begin
  perform private.require_role(array['rewards_custodian','finance_lead']::public.app_role[]);
  perform private.assert_decision_resolved('D05');
  if p_previous_terms_id is null or p_offer_terms_id is null or p_previous_terms_id=p_offer_terms_id then
    raise exception 'Review the current and replacement terms' using errcode='22023';
  end if;
  select * into v_item from public.reward_items where id=p_item_id and kind='benefit' for update;
  if v_item.status is distinct from 'published' or v_item.provider_confirmed_at is null
    or v_item.offer_terms_id is null or v_item.offer_terms_id not in (p_previous_terms_id,p_offer_terms_id) then
    raise exception 'Benefit or current terms changed; refresh and review' using errcode='P3701';
  end if;
  select * into v_previous from public.reward_offer_terms where id=p_previous_terms_id for share;
  select * into v_next from public.reward_offer_terms where id=p_offer_terms_id for share;
  if v_previous.status is null or v_previous.status='draft'
    or v_next.status is distinct from 'approved' or v_next.version_number<=v_previous.version_number
    or (v_previous.benefit_item_id is not null and v_previous.benefit_item_id<>p_item_id)
    or (v_next.benefit_item_id is not null and v_next.benefit_item_id<>p_item_id)
    or btrim(v_next.collection_window)='' or btrim(v_next.cancellation_terms)='' or btrim(v_next.exchange_rules)='' then
    raise exception 'A newer set of complete approved terms for this benefit is required' using errcode='22023';
  end if;
  if v_item.offer_terms_id=p_previous_terms_id then
    update public.reward_items set offer_terms_id=p_offer_terms_id where id=p_item_id;
    perform private.record_audit('rewards.benefit.terms.rolled_over','reward_items',p_item_id,
      null,null,null,jsonb_build_object('previous_terms_id',p_previous_terms_id,'terms_id',p_offer_terms_id));
  end if;
  return jsonb_build_object('item_id',p_item_id,'status','published','terms_id',p_offer_terms_id);
end;
$$;
revoke all on function public.rollover_future_benefit_terms(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.rollover_future_benefit_terms(uuid,uuid,uuid) to authenticated;
