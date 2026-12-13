create or replace function public.process_benefit_provider_failure(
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
  v_failed_variant_id uuid;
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

  if p_expected_status in ('reserved','ready_for_collection') then
    v_failed_variant_id := coalesce(v_reservation.substitute_variant_id,v_reservation.variant_id);
    -- Consent does not move the held unit. Lock both options before release,
    -- in the same order used by consent and handover.
    perform 1 from public.reward_variants
      where id in (v_reservation.variant_id,v_failed_variant_id)
      order by id for update;
  end if;

  v_result := private.process_benefit_provider_failure(p_reservation_id,v_reason);
  if v_failed_variant_id is not null then
    update public.reward_variants set quarantined_qty=quarantined_qty+1
      where id=v_failed_variant_id and item_id=v_item_id and available_qty>0;
    if found then
      insert into public.stock_movements(variant_id,movement,quantity,reservation_id,actor_id)
        values(v_failed_variant_id,'quarantine',1,p_reservation_id,v_actor);
    else
      -- A different reservation may have taken the available substitute since
      -- consent. Block new bookings and handovers without touching other holds
      -- or manufacturing a stock movement when no free unit can be quarantined.
      update public.reward_variants set reconciliation_blocked=true
        where id=v_failed_variant_id and item_id=v_item_id;
      if not found then
        raise exception 'Benefit option unavailable' using errcode='P0002';
      end if;
      perform private.record_audit('rewards.benefit.capacity.reconciliation_required',
        'reward_variants',v_failed_variant_id,null,v_reason,null,
        jsonb_build_object('reservation_id',p_reservation_id));
    end if;
  end if;

  insert into private.benefit_provider_failures(reservation_id,recorded_by,expected_status,reason,result,failure_scope)
    values(p_reservation_id,v_actor,p_expected_status,v_reason,v_result,p_scope);
  return v_result;
end;
$$;
revoke all on function public.process_benefit_provider_failure(uuid,text,public.reservation_status,text) from public,anon,authenticated;
grant execute on function public.process_benefit_provider_failure(uuid,text,public.reservation_status,text) to authenticated;
