alter policy "offer terms: members read approved terms" on public.reward_offer_terms
using (status='approved' and (
  benefit_item_id is null or exists (
    select 1 from public.reward_items i
    where i.id=benefit_item_id and i.status='published' and i.offer_terms_id=reward_offer_terms.id
  )
));

-- The shared terms command continues to manage only the programme-wide version.
create or replace function public.approve_offer_terms(p_terms_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := private.require_role(array['governance','finance_lead']::public.app_role[]);
  v_terms public.reward_offer_terms;
begin
  perform pg_advisory_xact_lock(hashtextextended('reward-offer-terms-approval',0));
  select * into v_terms from public.reward_offer_terms where id=p_terms_id for update;
  if v_terms.id is null or v_terms.status <> 'draft' or v_terms.benefit_item_id is not null then
    raise exception 'Offer terms % are not a programme-wide draft', p_terms_id;
  end if;
  if v_terms.drafted_by = v_actor then
    raise exception 'Separation of duties: the drafter cannot approve these terms' using errcode='42501';
  end if;
  update public.reward_offer_terms set status='superseded' where status='approved' and benefit_item_id is null;
  update public.reward_offer_terms set status='approved',approved_by=v_actor,approved_at=now() where id=p_terms_id;
  perform private.record_audit('rewards.terms.approved','reward_offer_terms',p_terms_id);
end;
$$;

create function private.guard_benefit_terms_insert()
returns trigger language plpgsql set search_path='' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('reward-offer-terms-version',0));
  if new.benefit_item_id is not null and private.is_api_write() then
    raise exception 'Use the benefit terms command' using errcode='42501';
  end if;
  return new;
end;
$$;
revoke all on function private.guard_benefit_terms_insert() from public,anon,authenticated;
create trigger benefit_terms_guard_insert before insert on public.reward_offer_terms
  for each row execute function private.guard_benefit_terms_insert();

create function public.draft_benefit_offer_terms(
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
  if v_item.status not in ('proposed','confirmed') then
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

create function public.approve_benefit_offer_terms(p_id uuid,p_expected jsonb)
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
  if v_terms.status <> 'draft' or v_item.status not in ('proposed','confirmed') then
    raise exception 'Benefit terms unavailable' using errcode='P3701';
  end if;
  update public.reward_offer_terms set status='approved',approved_by=v_actor,approved_at=now() where id=p_id;
  perform private.record_audit('rewards.benefit.terms.approved','reward_offer_terms',p_id);
end;
$$;
revoke all on function public.draft_benefit_offer_terms(uuid,uuid,integer,text,text,text),
  public.approve_benefit_offer_terms(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.draft_benefit_offer_terms(uuid,uuid,integer,text,text,text),
  public.approve_benefit_offer_terms(uuid,jsonb) to authenticated;

-- Require the same failure outcome and reason on replay and keep the receipt
-- private. The original release and finance reversal commands remain authoritative.
alter function public.process_benefit_provider_failure(uuid,text) set schema private;
revoke all on function private.process_benefit_provider_failure(uuid,text)
  from public,anon,authenticated,service_role;

create table private.benefit_provider_failures (
  reservation_id uuid primary key references public.reward_reservations(id),
  recorded_by uuid not null references public.profiles(id),
  expected_status public.reservation_status not null,
  reason text not null,
  result jsonb not null
);
alter table private.benefit_provider_failures enable row level security;
revoke all on private.benefit_provider_failures from public,anon,authenticated;
create trigger benefit_provider_failure_immutable before update or delete on private.benefit_provider_failures
  for each row execute function private.forbid_change();

create function public.process_benefit_provider_failure(
  p_reservation_id uuid,p_reason text,p_expected_status public.reservation_status
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_actor uuid := private.require_role(array['rewards_custodian','finance_lead']::public.app_role[]);
  v_reservation public.reward_reservations;
  v_previous private.benefit_provider_failures;
  v_reason text := btrim(p_reason);
  v_result jsonb;
begin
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
    if (v_previous.recorded_by,v_previous.reason,v_previous.expected_status) is distinct from (v_actor,v_reason,p_expected_status) then
      raise exception 'Provider failure was already recorded' using errcode='P3701';
    end if;
    return v_previous.result;
  end if;
  if v_reservation.status <> p_expected_status then
    raise exception 'Reservation changed; review the provider failure again' using errcode='P3701';
  end if;
  v_result := private.process_benefit_provider_failure(p_reservation_id,v_reason);
  insert into private.benefit_provider_failures values (p_reservation_id,v_actor,p_expected_status,v_reason,v_result);
  return v_result;
end;
$$;
revoke all on function public.process_benefit_provider_failure(uuid,text,public.reservation_status) from public,anon,authenticated;
grant execute on function public.process_benefit_provider_failure(uuid,text,public.reservation_status) to authenticated;

create function private.guard_offer_terms_benefit_scope()
returns trigger language plpgsql set search_path='' as $$
begin
  if exists (select 1 from public.reward_offer_terms t where t.id=new.offer_terms_id
    and t.benefit_item_id is not null and (t.benefit_item_id<>new.id or new.kind<>'benefit')) then
    raise exception 'Terms belong to another benefit' using errcode='22023';
  end if;
  return new;
end;
$$;
revoke all on function private.guard_offer_terms_benefit_scope() from public,anon,authenticated;
create trigger offer_terms_benefit_scope before insert or update of offer_terms_id,kind on public.reward_items
  for each row execute function private.guard_offer_terms_benefit_scope();

-- Staff can confirm a separately documented replacement option before the offer
-- is published. Publishing and member consent still use their normal commands.
create function public.confirm_additional_benefit_option(
  p_id uuid,p_item_id uuid,p_sku text,p_label text,p_price integer,p_quantity integer,p_notes text
) returns uuid language plpgsql security definer set search_path='' as $$
declare
  v_actor uuid := private.require_role(array['rewards_custodian','finance_lead']::public.app_role[]);
  v_item public.reward_items;
  v_audit public.audit_events;
  v_sku text := upper(btrim(p_sku));
  v_label text := btrim(p_label);
  v_notes text := btrim(p_notes);
  v_intent jsonb;
begin
  if p_id is null or p_item_id is null or v_sku is null or v_sku !~ '^[A-Z0-9_-]{1,64}$'
    or coalesce(length(v_label),0) not between 1 and 200
    or p_price is null or p_price<=0 or p_quantity is null or p_quantity<=0
    or coalesce(length(v_notes),0) not between 3 and 2000 then
    raise exception 'Complete option and confirmation evidence are required' using errcode='22023';
  end if;
  select * into v_item from public.reward_items where id=p_item_id and kind='benefit' for update;
  if not found then raise exception 'Benefit unavailable' using errcode='P0002'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_id::text,3709));
  v_intent := jsonb_build_object('item_id',p_item_id,'sku',v_sku,'label',v_label,'vc_price',p_price,'quantity',p_quantity);
  select * into v_audit from public.audit_events
    where action='rewards.benefit.option.confirmed' and entity_id=p_id;
  if found then
    if (v_audit.actor_id,v_audit.reason,v_audit.metadata) is distinct from (v_actor,v_notes,v_intent) then
      raise exception 'Option request changed' using errcode='P3701';
    end if;
    return p_id;
  end if;
  if v_item.status <> 'confirmed' or v_item.provider_confirmed_at is null then
    raise exception 'Confirm the initial provider allotment before adding options' using errcode='P3701';
  end if;
  insert into public.reward_variants(id,item_id,sku,label,vc_price,status,received_qty)
    values(p_id,p_item_id,v_sku,v_label,p_price,'confirmed',p_quantity);
  insert into public.stock_movements(variant_id,movement,quantity,actor_id)
    values(p_id,'receipt',p_quantity,v_actor);
  perform private.record_audit('rewards.benefit.option.confirmed','reward_variants',p_id,null,v_notes,null,v_intent,p_id::text);
  return p_id;
end;
$$;
revoke all on function public.confirm_additional_benefit_option(uuid,uuid,text,text,integer,integer,text)
  from public,anon,authenticated;
grant execute on function public.confirm_additional_benefit_option(uuid,uuid,text,text,integer,integer,text)
  to authenticated;

-- Benefit holds must go through F19 reviewed confirmation. Other rewards keep
-- their existing entry point and all hold/accounting logic stays in one command.
alter function public.reserve_reward(uuid,text) set schema private;
revoke all on function private.reserve_reward(uuid,text) from public,anon,authenticated,service_role;

create function public.reserve_reward(p_variant_id uuid,p_request_id text)
returns uuid language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode='42501';
  end if;
  if exists (select 1 from public.reward_variants v join public.reward_items i on i.id=v.item_id
    where v.id=p_variant_id and i.kind='benefit') then
    raise exception 'This reward is not available for reservation through this command' using errcode='P1901';
  end if;
  return private.reserve_reward(p_variant_id,p_request_id);
end;
$$;
revoke all on function public.reserve_reward(uuid,text) from public,anon,authenticated;
grant execute on function public.reserve_reward(uuid,text) to authenticated,service_role;

create or replace function private.reserve_reward_confirmed(
  p_variant_id uuid, p_request_id text, p_expected_snapshot jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_existing public.reward_reservations;
  v_variant public.reward_variants;
  v_item public.reward_items;
  v_terms public.reward_offer_terms;
  v_snapshot jsonb;
begin
  if v_actor is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_request_id is null or char_length(p_request_id) not between 8 and 128
    or p_variant_id is null or p_expected_snapshot is null
    or jsonb_typeof(p_expected_snapshot) <> 'object'
    or octet_length(p_expected_snapshot::text) > 65536 then
    raise exception 'Invalid reservation confirmation' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('reward-confirm:' || p_request_id, 0));
  select * into v_existing from public.reward_reservations where request_id = p_request_id;
  if v_existing.id is not null then
    if v_existing.user_id <> v_actor then
      raise exception 'Request unavailable' using errcode = '42501';
    end if;
    if v_existing.variant_id <> p_variant_id or v_existing.terms_snapshot <> p_expected_snapshot then
      raise exception 'Request intent changed' using errcode = 'P1902';
    end if;
    return v_existing.id;
  end if;

  -- Same stock-first ordering as reserve_reward. Shared locks keep the exact
  -- item/terms reviewed here stable until the delegated command completes.
  select * into v_variant from public.reward_variants where id = p_variant_id for update;
  select * into v_item from public.reward_items where id = v_variant.item_id for share;
  select * into v_terms from public.reward_offer_terms where id = v_item.offer_terms_id for share;
  if v_variant.id is null or v_variant.status <> 'published'
    or v_item.status <> 'published' or v_terms.id is null or v_terms.status <> 'approved'
    or (v_item.kind = 'benefit' and v_item.provider_confirmed_by is null) then
    raise exception 'Reward unavailable' using errcode = 'P1901';
  end if;
  v_snapshot := jsonb_build_object(
    'item', v_item.name, 'variant', v_variant.label, 'vc_price', v_variant.vc_price,
    'terms_version', v_terms.version_number, 'hold_duration', v_terms.hold_duration::text,
    'collection_window', v_terms.collection_window, 'cancellation_terms', v_terms.cancellation_terms,
    'exchange_rules', v_terms.exchange_rules
  );
  if v_snapshot <> p_expected_snapshot then
    raise exception 'Reward details changed' using errcode = 'P1901';
  end if;
  perform 1 from public.policy_decisions where code = 'D05' for share;
  perform private.assert_decision_resolved('D05');
  return private.reserve_reward(p_variant_id, p_request_id);
end;
$$;
