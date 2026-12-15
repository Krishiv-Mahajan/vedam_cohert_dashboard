alter table public.reward_offer_terms
  add column benefit_item_id uuid references public.reward_items(id);
create index reward_offer_terms_benefit_idx on public.reward_offer_terms(benefit_item_id)
  where benefit_item_id is not null;

-- Preserve the underlying F37 command while requiring reviewed options at API entry.
alter function public.publish_future_benefit(uuid,uuid) set schema private;
revoke all on function private.publish_future_benefit(uuid,uuid)
  from public, anon, authenticated, service_role;

create function public.publish_future_benefit(
  p_item_id uuid, p_offer_terms_id uuid, p_expected_options jsonb
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_item public.reward_items;
  v_terms public.reward_offer_terms;
  v_options jsonb;
  v_ready boolean;
begin
  perform private.require_role(array['rewards_custodian','finance_lead']::public.app_role[]);
  perform private.assert_decision_resolved('D05');

  select * into v_item from public.reward_items where id = p_item_id and kind = 'benefit' for update;
  if not found then raise exception 'Benefit unavailable' using errcode = 'P0002'; end if;
  select * into v_terms from public.reward_offer_terms where id = p_offer_terms_id for update;
  if v_terms.benefit_item_id is not null and v_terms.benefit_item_id <> p_item_id then
    raise exception 'Terms belong to another benefit' using errcode='22023';
  end if;
  if v_terms.status is distinct from 'approved' or btrim(v_terms.collection_window) = ''
    or btrim(v_terms.cancellation_terms) = '' or btrim(v_terms.exchange_rules) = '' then
    raise exception 'Publication requires complete, approved offer terms' using errcode = '22023';
  end if;

  -- Reservation confirmation locks the variant first. Fail promptly if it is
  -- already held, rather than waiting while holding the item/terms locks.
  perform 1 from public.reward_variants where item_id = p_item_id order by id for update nowait;
  select jsonb_object_agg(id,jsonb_build_object(
    'sku',sku,'label',label,'vc_price',vc_price,'available_qty',available_qty)),
    bool_and(status = 'confirmed' and available_qty > 0 and not reconciliation_blocked and vc_price > 0 and vc_price is not null)
  into v_options,v_ready
  from public.reward_variants where item_id = p_item_id;

  if v_options is null or v_options is distinct from p_expected_options then
    raise exception 'Benefit options changed; refresh and review' using errcode = 'P3701';
  end if;
  if v_item.status = 'published' and v_item.offer_terms_id = p_offer_terms_id then
    return jsonb_build_object('item_id',p_item_id,'status','published','terms_id',p_offer_terms_id);
  end if;
  if v_item.status <> 'confirmed' or v_item.provider_confirmed_at is null or v_ready is distinct from true then
    raise exception 'Publication requires confirmed provider rights and available options' using errcode = '22023';
  end if;
  return private.publish_future_benefit(p_item_id,p_offer_terms_id);
end;
$$;
revoke all on function public.publish_future_benefit(uuid,uuid,jsonb) from public, anon, authenticated;
grant execute on function public.publish_future_benefit(uuid,uuid,jsonb) to authenticated;

-- The legacy Rewards RLS grants staff broad row access. Benefits must still
-- transition through the F37 commands when staff use the API.
create function private.guard_benefit_api_write()
returns trigger language plpgsql set search_path = '' as $$
begin
  if not private.is_api_write() then return new; end if;
  if tg_table_name = 'reward_items' then
    if new.kind = 'benefit' or (tg_op = 'UPDATE' and old.kind = 'benefit') then
      raise exception 'Use the benefit commands' using errcode = '42501';
    end if;
  elsif exists (
    select 1 from public.reward_items
    where kind = 'benefit' and (id = new.item_id or (tg_op = 'UPDATE' and id = old.item_id))
  ) then
    raise exception 'Use the benefit commands' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function private.guard_benefit_api_write() from public, anon, authenticated;
create trigger benefit_items_command_only before insert or update on public.reward_items
  for each row execute function private.guard_benefit_api_write();
create trigger benefit_variants_command_only before insert or update on public.reward_variants
  for each row execute function private.guard_benefit_api_write();
