alter table public.expenditures
  add column commitment_id uuid references public.expenditures(id),
  add constraint expenditure_commitment_link check (commitment_id is null or kind = 'actual');
create unique index expenditures_commitment_invoice_idx
  on public.expenditures (commitment_id, lower(invoice_reference)) where commitment_id is not null;

create table public.commitment_requests (
  id uuid primary key,
  budget_line_id uuid not null references public.budget_lines(id),
  quote_id uuid not null references public.quotes(id),
  amount numeric(12,2) not null check (amount > 0),
  currency char(3) not null,
  requested_by uuid not null references public.profiles(id),
  approval_request_id uuid not null unique references public.approval_requests(id),
  intent jsonb not null
);
create index commitment_requests_budget_idx on public.commitment_requests(budget_line_id);
alter table public.commitment_requests enable row level security;
revoke all on public.commitment_requests from public, anon, authenticated;
grant select (id,budget_line_id,quote_id,amount,currency,approval_request_id) on public.commitment_requests to authenticated;
create policy "commitment requests: scoped finance requester reads"
  on public.commitment_requests for select to authenticated using (
    requested_by = (select auth.uid()) and exists (
      select 1 from public.budget_lines b where b.id = budget_line_id
      and private.has_role(array['finance_lead']::public.app_role[], b.cohort_id)
    )
  );
create trigger commitment_requests_immutable before update or delete on public.commitment_requests
  for each row execute function private.forbid_change();

drop policy "expenditures: finance records" on public.expenditures;
create trigger expenditures_command_only before insert on public.expenditures
  for each row execute function private.guard_procurement_api_write();

create function public.record_procurement_spending(
  p_id uuid, p_budget uuid, p_kind public.expenditure_kind, p_source uuid, p_amount text, p_invoice text
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_budget public.budget_lines;
  v_quote public.quotes;
  v_source public.expenditures;
  v_existing public.expenditures;
  v_pending public.commitment_requests;
  v_approval public.approval_requests;
  v_request uuid;
  v_amount numeric(12,2);
  v_invoice text;
  v_currency char(3);
  v_quote_id uuid;
  v_commitment uuid;
  v_total numeric;
  v_intent jsonb;
begin
  if v_actor is null or not private.holds_any_role(array['finance_lead']::public.app_role[]) then
    raise exception 'Finance access required' using errcode = '42501';
  end if;
  if p_id is null or p_budget is null or p_kind is null or p_source is null
     or p_amount is null or p_amount !~ '^[0-9]{1,10}(\.[0-9]{1,2})?$' then
    raise exception 'Invalid spending details' using errcode = '22023';
  end if;
  v_amount := p_amount::numeric;
  v_invoice := nullif(regexp_replace(p_invoice, '^[[:space:]]+|[[:space:]]+$', '', 'g'), '');
  if v_amount <= 0 or (p_kind = 'commitment' and p_invoice is not null) or
     (p_kind = 'actual' and (v_invoice is null or length(v_invoice) > 200 or v_invoice ~ '[[:cntrl:]]')) then
    raise exception 'Invalid spending details' using errcode = '22023';
  end if;

  select * into v_budget from public.budget_lines b where b.id = p_budget
    and private.has_role(array['finance_lead']::public.app_role[], b.cohort_id) for update;
  if not found then raise exception 'Budget unavailable' using errcode = 'P7001'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_id::text, 218));
  v_currency := v_budget.currency;
  if p_kind = 'commitment' then
    v_quote_id := p_source;
  else
    select * into v_source from public.expenditures
      where id = p_source and budget_line_id = p_budget and kind = 'commitment';
    if not found then raise exception 'Commitment unavailable' using errcode = 'P7001'; end if;
    v_quote_id := v_source.quote_id;
    v_commitment := p_source;
    v_currency := v_source.currency;
  end if;

  select * into v_existing from public.expenditures where id = p_id;
  if found then
    if (v_existing.budget_line_id, v_existing.kind, v_existing.quote_id, v_existing.commitment_id,
        v_existing.amount, v_existing.invoice_reference, v_existing.recorded_by)
      is distinct from (p_budget,p_kind,v_quote_id,v_commitment,v_amount,v_invoice,v_actor) then
      raise exception 'Spending request unavailable or changed' using errcode = 'P7001';
    end if;
    return 'recorded';
  end if;
  select * into v_pending from public.commitment_requests where id = p_id;
  if found and (p_kind <> 'commitment' or
    (v_pending.budget_line_id,v_pending.quote_id,v_pending.amount,v_pending.requested_by)
       is distinct from (p_budget,v_quote_id,v_amount,v_actor)) then
    raise exception 'Spending request unavailable or changed' using errcode = 'P7001';
  end if;

  if p_kind = 'commitment' then
    select * into v_quote from public.quotes where id = v_quote_id and budget_line_id = p_budget for update;
    if not exists (
        select 1 from private.procurement_review_snapshots s
        join public.approval_requests a on a.id = s.request_id and a.request_version = s.request_version
        where a.id = v_budget.approval_request_id and a.subject_id = p_budget and a.subject_table = 'budget_lines'
          and a.cohort_id is not distinct from v_budget.cohort_id and a.payload = s.payload
          and a.payload = private.procurement_intent(v_budget,null)
          and v_budget.approved_amount = v_budget.proposed_amount
          and private.is_approved_request(a.id,'budget')
      ) or v_budget.status <> 'approved' or v_quote.status is distinct from 'approved'
      or v_quote.currency is distinct from v_currency or v_quote.total_amount is distinct from v_amount
      or not exists (
        select 1 from private.procurement_review_snapshots s
        join public.approval_requests a on a.id = s.request_id and a.request_version = s.request_version
        where a.id = v_quote.approval_request_id and a.subject_id = v_quote_id and a.subject_table = 'quotes'
          and a.cohort_id is not distinct from v_budget.cohort_id and a.payload = s.payload
          -- Submitting the unchanged budget can bump its revision after quote review.
          and (a.payload - 'budget_revision') = (private.procurement_intent(v_budget,v_quote) - 'budget_revision')
          and private.is_approved_request(a.id,'quote')
      ) then raise exception 'Approved budget and exact quote required' using errcode = 'P7002'; end if;

    if exists (select 1 from public.expenditures where quote_id = v_quote_id and kind = 'commitment') then
      raise exception 'Quote already committed' using errcode = 'P7001';
    end if;
    v_intent := jsonb_build_object('id',p_id,'budget',p_budget,'quote',v_quote_id,
      'cohort',v_budget.cohort_id,'currency',v_currency,'amount',v_amount,
      'category',v_budget.category,'vendor',v_quote.vendor,
      'budget_amount',v_budget.approved_amount,'budget_approval',v_budget.approval_request_id,
      'quote_approval',v_quote.approval_request_id,'quote_revision',v_quote.proposal_revision);
    select coalesce(sum(amount),0) into v_total from public.expenditures
      where budget_line_id = p_budget and kind = 'commitment';
    if v_pending.id is not null then
      select * into v_approval from public.approval_requests where id = v_pending.approval_request_id for update;
      if v_pending.intent is distinct from v_intent or v_approval.payload is distinct from v_intent
        or v_approval.kind is distinct from 'commitment' or v_approval.subject_table is distinct from 'commitment_requests'
        or v_approval.subject_id is distinct from p_id or v_approval.cohort_id is distinct from v_budget.cohort_id
        or v_approval.requested_by is distinct from v_actor or v_approval.approver_role is distinct from 'finance_lead'
        or v_approval.request_version <> 1 then
        raise exception 'Commitment review no longer matches' using errcode = 'P7002';
      end if;
      if v_approval.status = 'submitted' then return 'pending'; end if;
      if not private.is_approved_request(v_approval.id,'commitment') then
        raise exception 'Commitment signoff required' using errcode = 'P7002';
      end if;
      v_request := v_approval.id;
    elsif exists (
      select 1 from public.commitment_requests c join public.approval_requests a on a.id = c.approval_request_id
      where c.quote_id = v_quote_id and a.status in ('submitted','approved') and a.request_version = 1
    ) then
      raise exception 'Quote already has an active commitment request' using errcode = 'P7001';
    elsif v_total + v_amount > v_budget.approved_amount then
      v_request := public.submit_approval_request('commitment','Over-budget commitment',null,
        v_budget.cohort_id,v_intent,'commitment_requests',p_id);
      insert into public.commitment_requests values
        (p_id,p_budget,v_quote_id,v_amount,v_currency,v_actor,v_request,v_intent);
      return 'pending';
    end if;
  elsif exists (select 1 from public.expenditures where commitment_id = p_source
    and lower(invoice_reference) = lower(v_invoice)) then
    raise exception 'Invoice already recorded' using errcode = 'P7001';
  end if;

  insert into public.expenditures
    (id,budget_line_id,quote_id,commitment_id,kind,amount,currency,invoice_reference,approval_request_id,recorded_by)
  values (p_id,p_budget,v_quote_id,v_commitment,p_kind,v_amount,v_currency,v_invoice,v_request,v_actor);
  perform private.record_audit('procurement.spending.recorded', 'expenditures', p_id,
    v_budget.cohort_id, null, null, jsonb_build_object('kind',p_kind,'budget_id',p_budget));
  return 'recorded';
end;
$$;
revoke all on function public.record_procurement_spending(uuid,uuid,public.expenditure_kind,uuid,text,text)
  from public, anon, authenticated;
grant execute on function public.record_procurement_spending(uuid,uuid,public.expenditure_kind,uuid,text,text)
  to authenticated;

create function public.procurement_monthly_reconciliation(p_month date)
returns table (section text, metric text, unit text, total text)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_start timestamptz;
  v_end timestamptz;
begin
  -- Wallet and stock ledgers are programme-wide and lack historical cohort ownership.
  if auth.uid() is null or not private.has_role(array['finance_lead','governance']::public.app_role[]) then
    raise exception 'Programme-wide finance access required' using errcode = '42501';
  end if;
  if p_month is null or not isfinite(p_month) or p_month < date '2000-01-01'
    or p_month > (now() at time zone 'UTC')::date or extract(day from p_month) <> 1 then
    raise exception 'Invalid reconciliation month' using errcode = '22023';
  end if;
  v_start := p_month::timestamp at time zone 'UTC';
  v_end := least((p_month + interval '1 month') at time zone 'UTC', statement_timestamp());

  return query
  with ledger as (
    select t.amount, t.created_at,
      coalesce(t.kind = 'redemption_debit' or original.kind = 'redemption_debit', false) as redemption
    from public.vc_transactions t left join public.vc_transactions original on original.id = t.reverses_transaction_id
    where t.created_at < v_end
  ), vc as (
    select
      coalesce(sum(l.amount) filter (where l.created_at >= v_start and not l.redemption),0) as earned,
      coalesce(-sum(l.amount) filter (where l.created_at >= v_start and l.redemption),0) as spent,
      coalesce(sum(l.amount),0) as posted
    from ledger l
  ), held as (
    select coalesce(sum(h.amount),0) as value from public.vc_holds h
    where h.created_at < v_end and (h.closed_at is null or h.closed_at >= v_end)
  )
  select 'VC', x.label, 'VC', x.value::text from vc cross join held
  cross join lateral (values
    ('Net earned this month',vc.earned), ('Net spent this month',vc.spent),
    ('Outstanding at cutoff',vc.posted), ('Held at cutoff',held.value), ('Available at cutoff',vc.posted-held.value)
  ) x(label,value)
  union all
  select 'Stock', sm.movement::text, 'units', sum(sm.quantity)::text
    from public.stock_movements sm where sm.created_at >= v_start and sm.created_at < v_end
    group by sm.movement
  union all
  select 'Funding', e.kind::text, btrim(e.currency), sum(e.amount)::text
    from public.expenditures e where e.recorded_at >= v_start and e.recorded_at < v_end
    group by e.kind,e.currency
  union all
  select 'Funding', 'Commitments missing an invoice at cutoff', 'records', count(*)::text
    from public.expenditures c where c.kind = 'commitment' and c.recorded_at < v_end
    and not exists (select 1 from public.expenditures a where a.commitment_id = c.id and a.recorded_at < v_end);
end;
$$;
revoke all on function public.procurement_monthly_reconciliation(date) from public, anon, authenticated;
grant execute on function public.procurement_monthly_reconciliation(date) to authenticated;

create function public.procurement_linked_invoices(p_budget uuid, p_commitments uuid[])
returns setof uuid
language sql stable security invoker set search_path = '' as $$
  select distinct e.commitment_id from public.expenditures e
  where e.budget_line_id = p_budget and e.commitment_id = any(p_commitments)
    and cardinality(p_commitments) <= 25;
$$;
revoke all on function public.procurement_linked_invoices(uuid,uuid[]) from public, anon, authenticated;
grant execute on function public.procurement_linked_invoices(uuid,uuid[]) to authenticated;
