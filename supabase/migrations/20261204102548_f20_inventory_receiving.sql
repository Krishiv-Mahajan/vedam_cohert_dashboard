-- PR5: physical merchandise drafting/planning/receiving through scoped commands.
-- Proposals add no stock; only the independent receipt checker posts units.
create function private.create_inventory_draft(
 p_request_id uuid,p_sku text,p_label text,p_item_id uuid default null,
 p_name text default null,p_description text default null,p_vc_price integer default null
) returns jsonb language plpgsql security definer set search_path=''
as $$
declare
 v_actor uuid:=private.require_role(array['rewards_custodian','finance_lead']::public.app_role[]);
 v_item public.reward_items; v_variant public.reward_variants; v_audit public.audit_events; v_intent jsonb;
begin
 if p_request_id is null or p_sku is null or char_length(btrim(p_sku)) not between 1 and 64
   or p_label is null or char_length(btrim(p_label)) not between 1 and 100
   or (p_vc_price is not null and p_vc_price<=0)
   or (p_description is not null and char_length(p_description)>4000)
   or (p_item_id is null and (p_name is null or char_length(btrim(p_name)) not between 1 and 200))
   or (p_item_id is not null and (p_name is not null or p_description is not null)) then
   raise exception 'Invalid merchandise draft' using errcode='22023';
 end if;
 v_intent:=jsonb_build_object('sku',btrim(p_sku),'label',btrim(p_label),'item',p_item_id,
   'name',btrim(p_name),'description',nullif(btrim(p_description),''),'vc_price',p_vc_price);
 perform pg_advisory_xact_lock(hashtextextended('inventory-draft:'||p_request_id::text,0));
 select * into v_variant from public.reward_variants where id=p_request_id;
 if v_variant.id is not null then
   select * into v_audit from public.audit_events where action='inventory.variant.drafted' and entity_id=p_request_id limit 1;
   if v_audit.id is null or v_audit.actor_id is distinct from v_actor or v_audit.metadata->'intent' is distinct from v_intent then
     raise exception 'Draft request already used' using errcode='P5002';
   end if;
   return jsonb_build_object('variant_id',v_variant.id,'item_id',v_variant.item_id);
 end if;
 if p_item_id is null then
   insert into public.reward_items(name,description,kind,status,created_by)
   values(btrim(p_name),nullif(btrim(p_description),''),'merchandise','draft',v_actor) returning * into v_item;
 else
   select * into v_item from public.reward_items where id=p_item_id for share;
   if v_item.id is null or v_item.kind<>'merchandise' or v_item.status='retired' then
     raise exception 'Merchandise item unavailable' using errcode='P5001';
   end if;
 end if;
 insert into public.reward_variants(id,item_id,sku,label,vc_price,status)
 values(p_request_id,v_item.id,btrim(p_sku),btrim(p_label),p_vc_price,'draft');
 perform private.record_audit('inventory.variant.drafted','reward_variants',p_request_id,null,null,null,
   jsonb_build_object('intent',v_intent,'item_id',v_item.id),p_request_id::text);
 return jsonb_build_object('variant_id',p_request_id,'item_id',v_item.id);
end;
$$;

create function private.record_inventory_plan(p_request_id uuid,p_variant_id uuid,p_quantity integer,p_unit_cost numeric default null,p_notes text default null)
returns uuid language plpgsql security definer set search_path=''
as $$
declare
 v_actor uuid:=private.require_role(array['rewards_custodian','finance_lead']::public.app_role[]);
 v_plan public.inventory_plans;
begin
 if p_request_id is null or p_variant_id is null or p_quantity is null or p_quantity<0
   or (p_unit_cost is not null and (p_unit_cost not between 0 and 9999999999.99 or p_unit_cost*100<>trunc(p_unit_cost*100)))
   or char_length(coalesce(p_notes,''))>2000 then
   raise exception 'Invalid inventory proposal' using errcode='22023';
 end if;
 perform pg_advisory_xact_lock(hashtextextended('inventory-plan:'||p_request_id::text,0));
 select * into v_plan from public.inventory_plans where id=p_request_id;
 if v_plan.id is not null then
   if v_plan.created_by is distinct from v_actor or v_plan.variant_id<>p_variant_id
     or v_plan.proposed_quantity<>p_quantity or v_plan.proposed_unit_cost is distinct from p_unit_cost
     or v_plan.notes is distinct from nullif(btrim(p_notes),'') or v_plan.source_import_job_id is not null then
     raise exception 'Proposal request already used' using errcode='P5002';
   end if;
   return v_plan.id;
 end if;
 if not exists(select 1 from public.reward_variants v join public.reward_items i on i.id=v.item_id
   where v.id=p_variant_id and i.kind='merchandise' and i.status<>'retired' and v.status<>'retired') then
   raise exception 'Merchandise variant unavailable' using errcode='P5001';
 end if;
 insert into public.inventory_plans(id,variant_id,proposed_quantity,proposed_unit_cost,notes,created_by)
 values(p_request_id,p_variant_id,p_quantity,p_unit_cost,nullif(btrim(p_notes),''),v_actor);
 perform private.record_audit('inventory.plan.recorded','inventory_plans',p_request_id,null,null,null,
   jsonb_build_object('variant_id',p_variant_id,'proposed_quantity',p_quantity),p_request_id::text);
 return p_request_id;
end;
$$;

create function private.record_inventory_delivery(p_request_id uuid,p_variant_id uuid,p_delivered integer,p_accepted integer,p_damaged integer,p_inspection_notes text)
returns uuid language plpgsql security definer set search_path=''
as $$
declare
 v_actor uuid:=private.require_role(array['rewards_custodian']::public.app_role[]);
 v_receipt public.inventory_receipts;
begin
 if p_request_id is null or p_variant_id is null or p_delivered is null or p_accepted is null or p_damaged is null
   or least(p_delivered,p_accepted,p_damaged)<0 or p_accepted::bigint+p_damaged>p_delivered
   or p_inspection_notes is null or char_length(btrim(p_inspection_notes)) not between 1 and 2000 then
   raise exception 'Invalid delivery inspection' using errcode='22023';
 end if;
 perform pg_advisory_xact_lock(hashtextextended('inventory-delivery:'||p_request_id::text,0));
 select * into v_receipt from public.inventory_receipts where id=p_request_id;
 if v_receipt.id is not null then
   if v_receipt.received_by is distinct from v_actor or v_receipt.variant_id<>p_variant_id
     or (v_receipt.quantity_delivered,v_receipt.quantity_accepted,v_receipt.quantity_damaged)
       is distinct from (p_delivered,p_accepted,p_damaged)
     or v_receipt.inspection_notes is distinct from btrim(p_inspection_notes) then
     raise exception 'Delivery request already used' using errcode='P5002';
   end if;
   return v_receipt.id;
 end if;
 if not exists(select 1 from public.reward_variants v join public.reward_items i on i.id=v.item_id
   where v.id=p_variant_id and i.kind='merchandise' and i.status<>'retired' and v.status<>'retired') then
   raise exception 'Merchandise variant unavailable' using errcode='P5001';
 end if;
 insert into public.inventory_receipts(id,variant_id,quantity_delivered,quantity_accepted,quantity_damaged,inspection_notes,received_by)
 values(p_request_id,p_variant_id,p_delivered,p_accepted,p_damaged,btrim(p_inspection_notes),v_actor);
 perform private.record_audit('inventory.delivery.recorded','inventory_receipts',p_request_id,null,null,null,
   jsonb_build_object('variant_id',p_variant_id),p_request_id::text);
 return p_request_id;
end;
$$;

create function private.price_inventory_variant(p_variant_id uuid,p_vc_price integer)
returns void language plpgsql security definer set search_path=''
as $$
declare
 v_actor uuid:=private.require_role(array['rewards_custodian','finance_lead']::public.app_role[]);
 v_variant public.reward_variants;
begin
 if p_vc_price is null or p_vc_price<=0 then raise exception 'Positive VC price required' using errcode='22023'; end if;
 select * into v_variant from public.reward_variants where id=p_variant_id for update;
 if v_variant.id is null or v_variant.status not in ('draft','confirmed')
   or not exists(select 1 from public.reward_items where id=v_variant.item_id and kind='merchandise' and status<>'retired') then
   raise exception 'Only draft merchandise can be priced' using errcode='P5001';
 end if;
 if v_variant.vc_price=p_vc_price then return; end if;
 update public.reward_variants set vc_price=p_vc_price where id=p_variant_id;
 perform private.record_audit('inventory.variant.priced','reward_variants',p_variant_id,null,null,null,
   jsonb_build_object('vc_price',p_vc_price));
end;
$$;

create function private.publish_received_merchandise(p_variant_id uuid,p_terms_id uuid)
returns void language plpgsql security definer set search_path=''
as $$
declare
 v_actor uuid:=private.require_role(array['rewards_custodian','finance_lead']::public.app_role[]);
 v_variant public.reward_variants; v_item public.reward_items; v_terms public.reward_offer_terms;
begin
 select * into v_variant from public.reward_variants where id=p_variant_id for update;
 select * into v_item from public.reward_items where id=v_variant.item_id for update;
 if v_variant.id is null or v_item.kind<>'merchandise' or v_item.status='retired' or v_variant.status='retired' then
   raise exception 'Merchandise unavailable' using errcode='P5001';
 end if;
 if v_item.status='published' and v_item.offer_terms_id is distinct from p_terms_id then
   raise exception 'Published item uses different terms' using errcode='P5001';
 end if;
 if v_item.status='published' and v_variant.status='published' then return; end if;
 select * into v_terms from public.reward_offer_terms where id=p_terms_id and status='approved' for share;
 if v_terms.id is null then raise exception 'Approved terms required' using errcode='P5003'; end if;
 perform private.assert_decision_resolved('D05');
 if v_variant.vc_price is null or v_variant.vc_price<=0 or v_variant.available_qty<1
   or not exists(select 1 from public.inventory_receipts where variant_id=p_variant_id and status='confirmed' and quantity_accepted>0) then
   raise exception 'Checked accepted stock and price required' using errcode='P5003';
 end if;
 update public.reward_items set status='published',offer_terms_id=p_terms_id where id=v_item.id;
 update public.reward_variants set status='published' where id=p_variant_id;
 perform private.record_audit('inventory.merchandise.published','reward_variants',p_variant_id,null,null,null,
   jsonb_build_object('item_id',v_item.id,'terms_id',p_terms_id));
end;
$$;

-- Reuse the canonical independent checker, now with safe concurrent retries.
create or replace function public.confirm_inventory_receipt(p_receipt_id uuid,p_confirm boolean,p_notes text default null)
returns void language plpgsql security definer set search_path=''
as $$
declare
 v_actor uuid:=private.require_role(array['rewards_custodian']::public.app_role[]);
 v_receipt public.inventory_receipts; v_variant public.reward_variants; v_total bigint;
 v_status public.receipt_status;
begin
 select * into v_receipt from public.inventory_receipts where id=p_receipt_id for update;
 if v_receipt.id is null then raise exception 'Receipt unavailable' using errcode='P5001'; end if;
 if v_receipt.received_by=v_actor then raise exception 'Receiver cannot check own receipt' using errcode='42501'; end if;
 if p_confirm is null or char_length(coalesce(p_notes,''))>2000 then raise exception 'Explicit check decision required' using errcode='22023'; end if;
 v_status:=case when p_confirm then 'confirmed' else 'rejected' end::public.receipt_status;
 if v_receipt.status<>'pending_check' then
   if v_receipt.status=v_status and v_receipt.checked_by=v_actor and v_receipt.check_notes is not distinct from nullif(btrim(p_notes),'') then return; end if;
   raise exception 'Receipt already checked differently' using errcode='P5001';
 end if;
 select * into v_variant from public.reward_variants where id=v_receipt.variant_id for update;
 v_total:=v_receipt.quantity_accepted::bigint+v_receipt.quantity_damaged;
 if p_confirm and (v_variant.received_qty::bigint+v_total>2147483647 or v_variant.quarantined_qty::bigint+v_receipt.quantity_damaged>2147483647) then
   raise exception 'Stock counter capacity exceeded' using errcode='22003';
 end if;
 update public.inventory_receipts set status=v_status,checked_by=v_actor,checked_at=now(),check_notes=nullif(btrim(p_notes),'') where id=p_receipt_id;
 if p_confirm and v_total>0 then
   update public.reward_variants set received_qty=received_qty+v_total::integer,
     quarantined_qty=quarantined_qty+v_receipt.quantity_damaged where id=v_receipt.variant_id;
   insert into public.stock_movements(variant_id,movement,quantity,receipt_id,actor_id)
     values(v_receipt.variant_id,'receipt',v_total::integer,p_receipt_id,v_actor);
   if v_receipt.quantity_damaged>0 then
     insert into public.stock_movements(variant_id,movement,quantity,receipt_id,actor_id)
       values(v_receipt.variant_id,'quarantine',v_receipt.quantity_damaged,p_receipt_id,v_actor);
   end if;
 end if;
 perform private.record_audit('inventory.receipt.'||v_status::text,'inventory_receipts',p_receipt_id,null,p_notes);
end;
$$;

create function public.create_inventory_draft(p_request_id uuid,p_sku text,p_label text,p_item_id uuid default null,p_name text default null,p_description text default null,p_vc_price integer default null) returns jsonb
language sql security invoker set search_path='' as $$ select private.create_inventory_draft(p_request_id,p_sku,p_label,p_item_id,p_name,p_description,p_vc_price); $$;
revoke all on function private.create_inventory_draft(uuid,text,text,uuid,text,text,integer) from public,anon;
grant execute on function private.create_inventory_draft(uuid,text,text,uuid,text,text,integer) to authenticated;
revoke all on function public.create_inventory_draft(uuid,text,text,uuid,text,text,integer) from public,anon;
grant execute on function public.create_inventory_draft(uuid,text,text,uuid,text,text,integer) to authenticated;

create function public.record_inventory_plan(p_request_id uuid,p_variant_id uuid,p_quantity integer,p_unit_cost numeric default null,p_notes text default null) returns uuid
language sql security invoker set search_path='' as $$ select private.record_inventory_plan(p_request_id,p_variant_id,p_quantity,p_unit_cost,p_notes); $$;
revoke all on function private.record_inventory_plan(uuid,uuid,integer,numeric,text) from public,anon;
grant execute on function private.record_inventory_plan(uuid,uuid,integer,numeric,text) to authenticated;
revoke all on function public.record_inventory_plan(uuid,uuid,integer,numeric,text) from public,anon;
grant execute on function public.record_inventory_plan(uuid,uuid,integer,numeric,text) to authenticated;

create function public.record_inventory_delivery(p_request_id uuid,p_variant_id uuid,p_delivered integer,p_accepted integer,p_damaged integer,p_inspection_notes text) returns uuid
language sql security invoker set search_path='' as $$ select private.record_inventory_delivery(p_request_id,p_variant_id,p_delivered,p_accepted,p_damaged,p_inspection_notes); $$;
revoke all on function private.record_inventory_delivery(uuid,uuid,integer,integer,integer,text) from public,anon;
grant execute on function private.record_inventory_delivery(uuid,uuid,integer,integer,integer,text) to authenticated;
revoke all on function public.record_inventory_delivery(uuid,uuid,integer,integer,integer,text) from public,anon;
grant execute on function public.record_inventory_delivery(uuid,uuid,integer,integer,integer,text) to authenticated;

create function public.price_inventory_variant(p_variant_id uuid,p_vc_price integer) returns void
language sql security invoker set search_path='' as $$ select private.price_inventory_variant(p_variant_id,p_vc_price); $$;
revoke all on function private.price_inventory_variant(uuid,integer) from public,anon;
grant execute on function private.price_inventory_variant(uuid,integer) to authenticated;
revoke all on function public.price_inventory_variant(uuid,integer) from public,anon;
grant execute on function public.price_inventory_variant(uuid,integer) to authenticated;

create function public.publish_received_merchandise(p_variant_id uuid,p_terms_id uuid) returns void
language sql security invoker set search_path='' as $$ select private.publish_received_merchandise(p_variant_id,p_terms_id); $$;
revoke all on function private.publish_received_merchandise(uuid,uuid) from public,anon;
grant execute on function private.publish_received_merchandise(uuid,uuid) to authenticated;
revoke all on function public.publish_received_merchandise(uuid,uuid) from public,anon;
grant execute on function public.publish_received_merchandise(uuid,uuid) to authenticated;

revoke all on function public.confirm_inventory_receipt(uuid,boolean,text) from public,anon;
grant execute on function public.confirm_inventory_receipt(uuid,boolean,text) to authenticated,service_role;
