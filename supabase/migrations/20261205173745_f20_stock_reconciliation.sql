-- PR6: module-owned physical counts and stock exceptions. F38 remains authoritative.
alter table public.reward_variants add column reconciliation_blocked boolean not null default false;
create type public.inventory_count_status as enum ('pending_check','superseded','reconciled');
create table public.inventory_counts(
 id uuid primary key, variant_id uuid not null references public.reward_variants(id),
 observed_quantity integer not null check(observed_quantity>=0),
 stock_snapshot jsonb not null, reason text not null check(char_length(reason) between 1 and 2000),
 status public.inventory_count_status not null default 'pending_check',
 supersedes_id uuid unique references public.inventory_counts(id),
 counted_by uuid not null references public.profiles(id), counted_at timestamptz not null default now(),
 checked_by uuid references public.profiles(id), checked_at timestamptz, check_notes text,
 check((status='reconciled')=(checked_by is not null and checked_at is not null)),
 check(checked_by is null or checked_by<>counted_by)
);
create unique index inventory_counts_open_variant on public.inventory_counts(variant_id) where status='pending_check';
create index inventory_counts_history on public.inventory_counts(variant_id,counted_at desc,id);
alter table public.inventory_counts enable row level security;
grant select on public.inventory_counts to authenticated;
create policy "inventory counts: global reward staff read" on public.inventory_counts for select to authenticated
 using(private.has_role(array['rewards_custodian','finance_lead']::public.app_role[]));
create trigger inventory_counts_no_delete before delete on public.inventory_counts for each row execute function private.forbid_delete();
alter table public.stock_adjustments
 add column count_id uuid references public.inventory_counts(id),
 add column approval_request_id uuid unique references public.approval_requests(id),
 add column stock_snapshot jsonb;
drop policy "stock adjustments: custodians request" on public.stock_adjustments;

create function private.stock_snapshot(p_variant public.reward_variants) returns jsonb
language sql immutable set search_path='' as $$
 select jsonb_build_object('received_qty',p_variant.received_qty,'reserved_qty',p_variant.reserved_qty,
 'fulfilled_qty',p_variant.fulfilled_qty,'quarantined_qty',p_variant.quarantined_qty);
$$;
create function private.stock_exception_intent(p_adjustment public.stock_adjustments) returns jsonb
language sql immutable set search_path='' as $$
 select jsonb_build_object('variant_id',p_adjustment.variant_id,'adjustment_type',p_adjustment.adjustment_type,
 'quantity',p_adjustment.quantity,'reason',p_adjustment.reason,'count_id',p_adjustment.count_id,'stock_snapshot',p_adjustment.stock_snapshot);
$$;
-- Detect receipts/refunds or other external counter changes after a physical count.
-- Reservation releases are allowed: reserved units remain physically on hand.
create function private.assert_count_current(p_count public.inventory_counts,p_variant public.reward_variants)
returns void language plpgsql set search_path='' as $$
declare v_received bigint;v_quarantined bigint;
begin
 select coalesce(sum(case adjustment_type when 'count_correction' then quantity when 'write_off_quarantined' then -quantity else 0 end),0),
 coalesce(sum(case adjustment_type when 'quarantine' then quantity when 'release_quarantine' then -quantity when 'write_off_quarantined' then -quantity else 0 end),0)
 into v_received,v_quarantined from public.stock_adjustments where count_id=p_count.id and status='approved';
 if p_variant.received_qty<>(p_count.stock_snapshot->>'received_qty')::bigint+v_received
 or p_variant.fulfilled_qty<>(p_count.stock_snapshot->>'fulfilled_qty')::bigint
 or p_variant.quarantined_qty<>(p_count.stock_snapshot->>'quarantined_qty')::bigint+v_quarantined then
 raise exception 'Stock changed after count; record a refreshed physical count' using errcode='P6002';end if;
end;$$;

create function private.record_stock_count(p_request_id uuid,p_variant_id uuid,p_observed integer,p_reason text,p_expected_snapshot jsonb,p_supersedes_id uuid default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=private.require_role(array['rewards_custodian']::public.app_role[]);
 v_variant public.reward_variants;v_count public.inventory_counts;v_open public.inventory_counts;
begin
 if p_request_id is null or p_variant_id is null or p_observed is null or p_observed<0 or p_reason is null or char_length(btrim(p_reason)) not between 1 and 2000 then
 raise exception 'Invalid physical count' using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtextextended('stock-count:'||p_request_id::text,0));
 select * into v_count from public.inventory_counts where id=p_request_id;
 if v_count.id is not null then
 if (v_count.counted_by,v_count.variant_id,v_count.observed_quantity,v_count.reason,v_count.stock_snapshot,v_count.supersedes_id)
 is distinct from (v_actor,p_variant_id,p_observed,btrim(p_reason),p_expected_snapshot,p_supersedes_id) then
 raise exception 'Count request already used' using errcode='P6003';end if;return v_count.id;end if;
 select * into v_variant from public.reward_variants where id=p_variant_id for update;
 if v_variant.id is null or not exists(select 1 from public.reward_items where id=v_variant.item_id and kind='merchandise') then
 raise exception 'Merchandise variant unavailable' using errcode='P6001';end if;
 if p_expected_snapshot is distinct from private.stock_snapshot(v_variant) then raise exception 'Stock changed; refresh' using errcode='P6002';end if;
 select * into v_open from public.inventory_counts where variant_id=p_variant_id and status='pending_check' for update;
 if v_open.id is distinct from p_supersedes_id then raise exception 'Review the current physical count before superseding it' using errcode='P6002';end if;
 if v_open.id is not null then update public.inventory_counts set status='superseded' where id=v_open.id;end if;
 insert into public.inventory_counts(id,variant_id,observed_quantity,stock_snapshot,reason,supersedes_id,counted_by)
 values(p_request_id,p_variant_id,p_observed,p_expected_snapshot,btrim(p_reason),p_supersedes_id,v_actor);
 -- A replacement count never silently removes a prior mismatch suspension.
 if p_observed<>v_variant.received_qty-v_variant.fulfilled_qty then
 update public.reward_variants set reconciliation_blocked=true where id=p_variant_id;end if;
 perform private.record_audit('inventory.count.recorded','inventory_counts',p_request_id,null,btrim(p_reason),null,
 jsonb_build_object('variant_id',p_variant_id,'observed_quantity',p_observed,'supersedes_id',p_supersedes_id),p_request_id::text);
 return p_request_id;
end;$$;

create function private.request_stock_adjustment(p_request_id uuid,p_variant_id uuid,p_kind public.stock_adjustment_type,p_quantity integer,p_reason text,p_expected_snapshot jsonb,p_count_id uuid default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=private.require_role(array['rewards_custodian']::public.app_role[]);
 v_variant public.reward_variants;v_adjustment public.stock_adjustments;v_count public.inventory_counts;v_approval uuid;
begin
 if p_request_id is null or p_variant_id is null or p_kind is null or p_quantity is null or p_quantity=0 or (p_kind<>'count_correction' and p_quantity<0)
 or p_reason is null or char_length(btrim(p_reason)) not between 1 and 2000 then raise exception 'Invalid stock adjustment' using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtextextended('stock-adjustment:'||p_request_id::text,0));
 select * into v_adjustment from public.stock_adjustments where id=p_request_id;
 if v_adjustment.id is not null then
 if (v_adjustment.requested_by,v_adjustment.variant_id,v_adjustment.adjustment_type,v_adjustment.quantity,v_adjustment.reason,v_adjustment.stock_snapshot,v_adjustment.count_id)
 is distinct from (v_actor,p_variant_id,p_kind,p_quantity,btrim(p_reason),p_expected_snapshot,p_count_id) then
 raise exception 'Adjustment request already used' using errcode='P6003';end if;return v_adjustment.id;end if;
 select * into v_variant from public.reward_variants where id=p_variant_id for update;
 if v_variant.id is null or not exists(select 1 from public.reward_items where id=v_variant.item_id and kind='merchandise') then
 raise exception 'Merchandise variant unavailable' using errcode='P6001';end if;
 if p_expected_snapshot is distinct from private.stock_snapshot(v_variant) then raise exception 'Stock changed; refresh' using errcode='P6002';end if;
 select * into v_count from public.inventory_counts where variant_id=p_variant_id and status='pending_check' for update;
 if v_count.id is distinct from p_count_id or (p_kind='count_correction' and p_count_id is null) then
 raise exception 'The current physical count must be linked' using errcode='P6002';end if;
 if v_count.id is not null then perform private.assert_count_current(v_count,v_variant);end if;
 if p_kind='count_correction' and p_quantity::bigint<>v_count.observed_quantity::bigint-(v_variant.received_qty::bigint-v_variant.fulfilled_qty) then
 raise exception 'Correction must match the recorded count difference' using errcode='22023';end if;
 insert into public.stock_adjustments(id,variant_id,adjustment_type,quantity,reason,requested_by,count_id,stock_snapshot)
 values(p_request_id,p_variant_id,p_kind,p_quantity,btrim(p_reason),v_actor,p_count_id,p_expected_snapshot) returning * into v_adjustment;
 v_approval:=public.submit_approval_request('stock_exception','Stock exception: '||p_kind::text,
 'Review the linked stock adjustment and its recorded snapshot.',null,private.stock_exception_intent(v_adjustment),'stock_adjustments',p_request_id);
 update public.stock_adjustments set approval_request_id=v_approval where id=p_request_id;
 perform private.record_audit('inventory.adjustment.requested','stock_adjustments',p_request_id,null,btrim(p_reason),null,
 jsonb_build_object('approval_request_id',v_approval,'count_id',p_count_id),p_request_id::text);
 return p_request_id;
end;$$;

create function private.decide_stock_adjustment(p_adjustment_id uuid,p_approve boolean,p_notes text default null)
returns void language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=private.require_role(array['rewards_custodian','finance_lead']::public.app_role[]);
 v_adjustment public.stock_adjustments;v_variant public.reward_variants;v_count public.inventory_counts;v_request public.approval_requests;
 v_received bigint;v_quarantined bigint;v_status public.adjustment_status;
begin
 select * into v_adjustment from public.stock_adjustments where id=p_adjustment_id;
 if v_adjustment.id is null then raise exception 'Adjustment unavailable' using errcode='P6001';end if;
 select * into v_variant from public.reward_variants where id=v_adjustment.variant_id for update;
 select * into v_adjustment from public.stock_adjustments where id=p_adjustment_id for update;
 if v_actor=v_adjustment.requested_by then raise exception 'Independent checker required' using errcode='42501';end if;
 if p_approve is null or p_notes is null or char_length(btrim(p_notes)) not between 1 and 2000 then raise exception 'Explicit check and notes required' using errcode='22023';end if;
 v_status:=case when p_approve then 'approved' else 'rejected' end::public.adjustment_status;
 if v_adjustment.status<>'pending_check' then
 if v_adjustment.status=v_status and v_adjustment.checked_by=v_actor and v_adjustment.check_notes=btrim(p_notes) then return;end if;
 raise exception 'Adjustment already checked differently' using errcode='P6001';end if;
 if p_approve then
 if v_adjustment.stock_snapshot is distinct from private.stock_snapshot(v_variant) then raise exception 'Stock changed; request fresh approval' using errcode='P6002';end if;
 select * into v_count from public.inventory_counts where variant_id=v_variant.id and status='pending_check' for update;
 if v_count.id is distinct from v_adjustment.count_id then raise exception 'Physical count changed' using errcode='P6002';end if;
 if v_count.id is not null then
 if v_actor=v_count.counted_by then raise exception 'Count author cannot check its adjustment' using errcode='42501';end if;
 perform private.assert_count_current(v_count,v_variant);end if;
 select * into v_request from public.approval_requests where id=v_adjustment.approval_request_id for share;
 if not private.is_approved_request(v_request.id,'stock_exception') or v_request.subject_table is distinct from 'stock_adjustments'
 or v_request.subject_id is distinct from v_adjustment.id or v_request.requested_by is distinct from v_adjustment.requested_by
 or v_request.approver_role<>'rewards_custodian' or v_request.cohort_id is not null
 or v_request.payload is distinct from private.stock_exception_intent(v_adjustment) then
 raise exception 'Matching independent F38 stock-exception approval required' using errcode='P6004';end if;
 v_received:=v_variant.received_qty;v_quarantined:=v_variant.quarantined_qty;
 case v_adjustment.adjustment_type
 when 'quarantine' then v_quarantined:=v_quarantined+v_adjustment.quantity;
 when 'release_quarantine' then v_quarantined:=v_quarantined-v_adjustment.quantity;
 when 'write_off_quarantined' then v_quarantined:=v_quarantined-v_adjustment.quantity;v_received:=v_received-v_adjustment.quantity;
 when 'count_correction' then
 if v_count.id is null or v_adjustment.quantity::bigint<>v_count.observed_quantity::bigint-(v_variant.received_qty::bigint-v_variant.fulfilled_qty) then raise exception 'Count difference changed' using errcode='P6002';end if;
 v_received:=v_received+v_adjustment.quantity;
 end case;
 if v_received not between 0 and 2147483647 or v_quarantined not between 0 and 2147483647
 or v_received-v_variant.reserved_qty-v_variant.fulfilled_qty-v_quarantined<0 then
 raise exception 'Adjustment would consume held or unavailable stock' using errcode='P6005';end if;
 update public.reward_variants set received_qty=v_received::integer,quarantined_qty=v_quarantined::integer where id=v_variant.id;
 insert into public.stock_movements(variant_id,movement,quantity,adjustment_id,actor_id)
 values(v_variant.id,case v_adjustment.adjustment_type when 'quarantine' then 'quarantine' when 'release_quarantine' then 'quarantine_release'
 when 'write_off_quarantined' then 'write_off' else 'count_correction' end::public.stock_movement_type,v_adjustment.quantity,v_adjustment.id,v_actor);
 end if;
 update public.stock_adjustments set status=v_status,checked_by=v_actor,checked_at=now(),check_notes=btrim(p_notes) where id=p_adjustment_id;
 perform private.record_audit('inventory.adjustment.'||v_status::text,'stock_adjustments',p_adjustment_id,null,btrim(p_notes),null,
 jsonb_build_object('approval_request_id',v_adjustment.approval_request_id,'count_id',v_adjustment.count_id));
end;$$;

create function private.reconcile_stock_count(p_count_id uuid,p_notes text)
returns void language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=private.require_role(array['rewards_custodian','finance_lead']::public.app_role[]);
 v_count public.inventory_counts;v_variant public.reward_variants;
begin
 select * into v_count from public.inventory_counts where id=p_count_id;
 if v_count.id is null then raise exception 'Physical count unavailable' using errcode='P6001';end if;
 select * into v_variant from public.reward_variants where id=v_count.variant_id for update;
 select * into v_count from public.inventory_counts where id=p_count_id for update;
 if v_actor=v_count.counted_by then raise exception 'Independent count checker required' using errcode='42501';end if;
 if p_notes is null or char_length(btrim(p_notes)) not between 1 and 2000 then raise exception 'Check notes required' using errcode='22023';end if;
 if v_count.status='reconciled' and v_count.checked_by=v_actor and v_count.check_notes=btrim(p_notes) then return;end if;
 if v_count.status<>'pending_check' then raise exception 'Physical count changed' using errcode='P6001';end if;
 perform private.assert_count_current(v_count,v_variant);
 if v_count.observed_quantity::bigint<>v_variant.received_qty::bigint-v_variant.fulfilled_qty then
 raise exception 'Physical count remains unresolved' using errcode='P6005';end if;
 update public.inventory_counts set status='reconciled',checked_by=v_actor,checked_at=now(),check_notes=btrim(p_notes) where id=p_count_id;
 update public.reward_variants set reconciliation_blocked=false where id=v_variant.id;
 perform private.record_audit('inventory.count.reconciled','inventory_counts',p_count_id,null,btrim(p_notes));
end;$$;

-- Gate only new reservations, substitution, preparation and issue. Existing holds
-- remain real; cancellation/expiry/failure can still release them explicitly.
create function private.guard_inventory_reconciliation() returns trigger
language plpgsql security definer set search_path='' as $$
declare v_blocked boolean;
begin
 if tg_op='UPDATE' and (new.status,new.substitute_variant_id) is not distinct from (old.status,old.substitute_variant_id) then return new;end if;
 if new.status not in ('reserved','ready_for_collection','fulfilled') then return new;end if;
 perform 1 from public.reward_variants where id in(new.variant_id,coalesce(new.substitute_variant_id,new.variant_id)) order by id for update;
 select bool_or(reconciliation_blocked) into v_blocked from public.reward_variants where id in(new.variant_id,coalesce(new.substitute_variant_id,new.variant_id));
 if v_blocked then raise exception 'Inventory count mismatch; handover and new reservations suspended' using errcode='P6006';end if;
 return new;
end;$$;
create trigger reward_reservations_reconciliation_gate before insert or update of status,substitute_variant_id on public.reward_reservations
 for each row execute function private.guard_inventory_reconciliation();
create function private.guard_reconciliation_flag() returns trigger language plpgsql set search_path='' as $$
begin
 if private.is_api_write() and new.reconciliation_blocked is distinct from old.reconciliation_blocked then
 raise exception 'Use count reconciliation commands' using errcode='42501';end if;
 if new.status='published' and old.status<>'published' and new.reconciliation_blocked then
 raise exception 'Inventory count remains unresolved' using errcode='P6006';end if;
 return new;
end;$$;
create trigger reward_variants_reconciliation_flag before update of reconciliation_blocked,status on public.reward_variants
 for each row execute function private.guard_reconciliation_flag();

create or replace function public.record_stock_count(p_request_id uuid,p_variant_id uuid,p_observed integer,p_reason text,p_expected_snapshot jsonb,p_supersedes_id uuid default null) returns uuid
language sql security invoker set search_path='' as $$select private.record_stock_count(p_request_id,p_variant_id,p_observed,p_reason,p_expected_snapshot,p_supersedes_id);$$;
revoke all on function private.record_stock_count(uuid,uuid,integer,text,jsonb,uuid) from public,anon;
grant execute on function private.record_stock_count(uuid,uuid,integer,text,jsonb,uuid) to authenticated;
revoke all on function public.record_stock_count(uuid,uuid,integer,text,jsonb,uuid) from public,anon;
grant execute on function public.record_stock_count(uuid,uuid,integer,text,jsonb,uuid) to authenticated;

create or replace function public.request_stock_adjustment(p_request_id uuid,p_variant_id uuid,p_kind public.stock_adjustment_type,p_quantity integer,p_reason text,p_expected_snapshot jsonb,p_count_id uuid default null) returns uuid
language sql security invoker set search_path='' as $$select private.request_stock_adjustment(p_request_id,p_variant_id,p_kind,p_quantity,p_reason,p_expected_snapshot,p_count_id);$$;
revoke all on function private.request_stock_adjustment(uuid,uuid,public.stock_adjustment_type,integer,text,jsonb,uuid) from public,anon;
grant execute on function private.request_stock_adjustment(uuid,uuid,public.stock_adjustment_type,integer,text,jsonb,uuid) to authenticated;
revoke all on function public.request_stock_adjustment(uuid,uuid,public.stock_adjustment_type,integer,text,jsonb,uuid) from public,anon;
grant execute on function public.request_stock_adjustment(uuid,uuid,public.stock_adjustment_type,integer,text,jsonb,uuid) to authenticated;

create or replace function public.decide_stock_adjustment(p_adjustment_id uuid,p_approve boolean,p_notes text default null) returns void
language sql security invoker set search_path='' as $$select private.decide_stock_adjustment(p_adjustment_id,p_approve,p_notes);$$;
revoke all on function private.decide_stock_adjustment(uuid,boolean,text) from public,anon;
grant execute on function private.decide_stock_adjustment(uuid,boolean,text) to authenticated;
revoke all on function public.decide_stock_adjustment(uuid,boolean,text) from public,anon;
grant execute on function public.decide_stock_adjustment(uuid,boolean,text) to authenticated;

create or replace function public.reconcile_stock_count(p_count_id uuid,p_notes text) returns void
language sql security invoker set search_path='' as $$select private.reconcile_stock_count(p_count_id,p_notes);$$;
revoke all on function private.reconcile_stock_count(uuid,text) from public,anon;
grant execute on function private.reconcile_stock_count(uuid,text) to authenticated;
revoke all on function public.reconcile_stock_count(uuid,text) from public,anon;
grant execute on function public.reconcile_stock_count(uuid,text) to authenticated;
revoke all on function private.stock_snapshot(public.reward_variants) from public,anon,authenticated;
revoke all on function private.stock_exception_intent(public.stock_adjustments) from public,anon,authenticated;
revoke all on function private.assert_count_current(public.inventory_counts,public.reward_variants) from public,anon,authenticated;
revoke all on function private.guard_inventory_reconciliation() from public,anon,authenticated;
revoke all on function private.guard_reconciliation_flag() from public,anon,authenticated;
alter policy "reward variants: members read published variants" on public.reward_variants
 using(status='published' and not reconciliation_blocked
 and exists(select 1 from public.reward_items i where i.id=item_id and i.status='published'));
