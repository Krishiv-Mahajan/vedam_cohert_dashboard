-- PR5 follow-up to PR4 review: audit and receipt retain identical normalized notes.
-- Existing command ABI, privileges, independent checker and stock semantics unchanged.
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
 perform private.record_audit('inventory.receipt.'||v_status::text,'inventory_receipts',p_receipt_id,null,nullif(btrim(p_notes),''));
end;
$$;
