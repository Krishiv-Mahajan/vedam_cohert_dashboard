-- Manual proposal rows are the permanent replay record. F33 can still upsert
-- imported rows through its existing restricted, definer-owned command.
drop policy "inventory plans: reward staff manage" on public.inventory_plans;
create policy "inventory plans: reward staff read"
on public.inventory_plans for select to authenticated
using (private.has_role(array['rewards_custodian', 'finance_lead']::public.app_role[]));

create trigger inventory_plans_manual_forbid_change
before update or delete on public.inventory_plans
for each row when (old.source_import_job_id is null)
execute function private.forbid_change();

-- Keep the explicit, audited rollover path authoritative at the Data API.
create function private.guard_merchandise_review_write()
returns trigger language plpgsql set search_path = '' as $$
begin
  if not private.is_api_write() then return new; end if;
  if new.kind = 'merchandise' and new.status = 'published' then
    if tg_op = 'INSERT' or old.status is distinct from 'published'
      or old.kind is distinct from new.kind then
      raise exception 'Use the inventory publication command' using errcode = '42501';
    end if;
  end if;
  if tg_op = 'UPDATE' and old.kind = 'merchandise' and old.status = 'published'
    and (new.offer_terms_id is distinct from old.offer_terms_id or new.kind <> old.kind) then
    raise exception 'Use the inventory terms rollover command' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger reward_items_guard_inventory_rollover
before insert or update of offer_terms_id, status, kind on public.reward_items
for each row execute function private.guard_merchandise_review_write();
revoke all on function private.guard_merchandise_review_write() from public, anon, authenticated;

create function private.guard_merchandise_variant_publication()
returns trigger language plpgsql set search_path = '' as $$
begin
  if not private.is_api_write() then return new; end if;
  if new.status = 'published'
    and (tg_op = 'INSERT' or old.status <> 'published' or new.item_id <> old.item_id)
    and exists (select 1 from public.reward_items where id = new.item_id and kind = 'merchandise') then
    raise exception 'Use the inventory publication command' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and old.status = 'published' and new.item_id <> old.item_id
    and exists (select 1 from public.reward_items where id = old.item_id and kind = 'merchandise') then
    raise exception 'Published merchandise must stay with its item' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger reward_variants_guard_inventory_publication
before insert or update of status, item_id on public.reward_variants
for each row execute function private.guard_merchandise_variant_publication();
revoke all on function private.guard_merchandise_variant_publication() from public, anon, authenticated;

create function private.rollover_merchandise_terms(
  p_item_id uuid, p_previous_terms_id uuid, p_terms_id uuid
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_item public.reward_items;
  v_previous public.reward_offer_terms;
  v_next public.reward_offer_terms;
begin
  perform private.require_role(array['rewards_custodian','finance_lead']::public.app_role[]);
  if p_item_id is null or p_previous_terms_id is null or p_terms_id is null
    or p_previous_terms_id = p_terms_id then
    raise exception 'Review both terms versions' using errcode = '22023';
  end if;
  -- Serialize item changes with publishing and reservation confirmation.
  select * into v_item from public.reward_items where id = p_item_id for update;
  if v_item.id is null or v_item.kind <> 'merchandise' or v_item.status <> 'published'
    or v_item.offer_terms_id is null
    or v_item.offer_terms_id not in (p_previous_terms_id, p_terms_id) then
    raise exception 'Item or reviewed terms changed' using errcode = 'P5001';
  end if;
  select * into v_previous from public.reward_offer_terms
    where id = p_previous_terms_id and status = 'superseded' for share;
  select * into v_next from public.reward_offer_terms
    where id = p_terms_id and status = 'approved' for share;
  if v_previous.id is null or v_next.id is null then
    raise exception 'A superseded source and current approved terms are required' using errcode = 'P5003';
  end if;
  if v_item.offer_terms_id = p_terms_id then
    if exists (
      select 1 from public.audit_events
      where action = 'inventory.merchandise.terms_rolled_over' and entity_id = p_item_id
        and metadata @> jsonb_build_object('previous_terms_id',p_previous_terms_id,'terms_id',p_terms_id)
    ) then return; end if;
    raise exception 'Item or reviewed terms changed' using errcode = 'P5001';
  end if;
  perform private.assert_decision_resolved('D05');
  update public.reward_items set offer_terms_id = p_terms_id where id = p_item_id;
  perform private.record_audit(
    'inventory.merchandise.terms_rolled_over', 'reward_items', p_item_id, null, null, null,
    jsonb_build_object('previous_terms_id',p_previous_terms_id,'terms_id',p_terms_id)
  );
end;
$$;

create function public.rollover_merchandise_terms(
  p_item_id uuid, p_previous_terms_id uuid, p_terms_id uuid
)
returns void language sql security invoker set search_path = '' as $$
  select private.rollover_merchandise_terms(p_item_id,p_previous_terms_id,p_terms_id);
$$;
revoke all on function private.rollover_merchandise_terms(uuid,uuid,uuid) from public, anon;
revoke all on function public.rollover_merchandise_terms(uuid,uuid,uuid) from public, anon;
grant execute on function private.rollover_merchandise_terms(uuid,uuid,uuid) to authenticated;
grant execute on function public.rollover_merchandise_terms(uuid,uuid,uuid) to authenticated;

-- Remove the old entry point so clients cannot publish without a reviewed price.
drop function public.publish_received_merchandise(uuid,uuid);
drop function private.publish_received_merchandise(uuid,uuid);

create function private.publish_received_merchandise(
  p_variant_id uuid, p_terms_id uuid, p_expected_vc_price integer
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_variant public.reward_variants;
  v_item public.reward_items;
  v_terms public.reward_offer_terms;
begin
  perform private.require_role(array['rewards_custodian','finance_lead']::public.app_role[]);
  if p_expected_vc_price is null or p_expected_vc_price <= 0 then
    raise exception 'Positive reviewed VC price required' using errcode = '22023';
  end if;
  select * into v_variant from public.reward_variants where id = p_variant_id for update;
  select * into v_item from public.reward_items where id = v_variant.item_id for update;
  if v_variant.id is null or v_item.kind <> 'merchandise'
    or v_item.status = 'retired' or v_variant.status = 'retired' then
    raise exception 'Merchandise unavailable' using errcode = 'P5001';
  end if;
  if v_variant.vc_price is null then
    raise exception 'Checked accepted stock and price required' using errcode = 'P5003';
  end if;
  if v_variant.vc_price is distinct from p_expected_vc_price then
    raise exception 'Reviewed VC price changed' using errcode = 'P5004';
  end if;
  if v_item.status = 'published' and v_item.offer_terms_id is distinct from p_terms_id then
    raise exception 'Review and update the item terms before publishing' using errcode = 'P5001';
  end if;
  select * into v_terms from public.reward_offer_terms
    where id = p_terms_id and status = 'approved' for share;
  if v_terms.id is null then
    raise exception 'Approved terms required' using errcode = 'P5003';
  end if;
  if v_item.status = 'published' and v_variant.status = 'published' then return; end if;
  perform private.assert_decision_resolved('D05');
  if v_variant.available_qty < 1 or not exists (
    select 1 from public.inventory_receipts
    where variant_id = p_variant_id and status = 'confirmed' and quantity_accepted > 0
  ) then
    raise exception 'Checked accepted stock and price required' using errcode = 'P5003';
  end if;
  update public.reward_items set status = 'published', offer_terms_id = p_terms_id where id = v_item.id;
  update public.reward_variants set status = 'published' where id = p_variant_id;
  perform private.record_audit(
    'inventory.merchandise.published', 'reward_variants', p_variant_id, null, null, null,
    jsonb_build_object('item_id',v_item.id,'terms_id',p_terms_id,'vc_price',p_expected_vc_price)
  );
end;
$$;

create function public.publish_received_merchandise(
  p_variant_id uuid, p_terms_id uuid, p_expected_vc_price integer
)
returns void language sql security invoker set search_path = '' as $$
  select private.publish_received_merchandise(p_variant_id,p_terms_id,p_expected_vc_price);
$$;
revoke all on function private.publish_received_merchandise(uuid,uuid,integer) from public, anon;
revoke all on function public.publish_received_merchandise(uuid,uuid,integer) from public, anon;
grant execute on function private.publish_received_merchandise(uuid,uuid,integer) to authenticated;
grant execute on function public.publish_received_merchandise(uuid,uuid,integer) to authenticated;
