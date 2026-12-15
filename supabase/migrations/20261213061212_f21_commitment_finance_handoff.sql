-- Approved commitments are available to current finance staff in the budget's
-- scope. In-progress reviews remain visible here only to the requester.
alter policy "commitment requests: scoped finance requester reads"
  on public.commitment_requests using (
    exists (
      select 1 from public.budget_lines b where b.id=budget_line_id
      and private.has_role(array['finance_lead']::public.app_role[],b.cohort_id)
    )
    and (requested_by=(select auth.uid()) or exists (
      select 1 from public.approval_requests a where a.id=approval_request_id
        and a.kind='commitment' and a.subject_table='commitment_requests'
        and a.subject_id=commitment_requests.id and a.status='approved'
    ))
  );

create or replace function public.record_procurement_spending(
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
  v_approver uuid;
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
    (v_pending.budget_line_id,v_pending.quote_id,v_pending.amount)
       is distinct from (p_budget,v_quote_id,v_amount)) then
    raise exception 'Spending request unavailable or changed' using errcode = 'P7001';
  end if;

  if p_kind = 'commitment' then
    select * into v_quote from public.quotes where id = v_quote_id and budget_line_id = p_budget for update;
    if v_budget.status <> 'approved' or v_budget.approved_amount is distinct from v_budget.proposed_amount
      or v_quote.status is distinct from 'approved'
      or v_quote.currency is distinct from v_currency or v_quote.total_amount is distinct from v_amount
      or not exists (
        select 1 from public.approval_requests a
        where a.id=v_budget.approval_request_id and a.subject_id=p_budget and a.subject_table='budget_lines'
          and a.cohort_id is not distinct from v_budget.cohort_id and a.requested_by=v_budget.created_by
          and private.procurement_review_matches(a,v_budget,null) and private.is_approved_request(a.id,'budget')
      ) or not exists (
        select 1 from public.approval_requests a
        where a.id=v_quote.approval_request_id and a.subject_id=v_quote_id and a.subject_table='quotes'
          and a.cohort_id is not distinct from v_budget.cohort_id and a.requested_by=v_quote.submitted_by
          and private.procurement_review_matches(a,v_budget,v_quote) and private.is_approved_request(a.id,'quote')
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
        or v_approval.requested_by is distinct from v_pending.requested_by or v_approval.approver_role is distinct from 'finance_lead'
        or v_approval.request_version <> 1 then
        raise exception 'Commitment review no longer matches' using errcode = 'P7002';
      end if;
      if v_approval.status = 'submitted' then
        if v_pending.requested_by is distinct from v_actor then
          raise exception 'Commitment signoff required before handoff' using errcode = 'P7002';
        end if;
        return 'pending';
      end if;
      if not private.is_approved_request(v_approval.id,'commitment') then
        raise exception 'Commitment signoff required' using errcode = 'P7002';
      end if;
      v_request := v_approval.id;
      select d.decided_by into v_approver from public.approval_decisions d
      where d.request_id=v_request and d.request_version=v_approval.request_version
        and d.decision='approved'
      order by d.created_at desc, d.id desc limit 1;
    elsif exists (
      select 1 from public.commitment_requests c join public.approval_requests a on a.id = c.approval_request_id
      where c.quote_id = v_quote_id and a.status in ('submitted','approved') and a.request_version = 1
        and c.intent-'id'=v_intent-'id' and a.payload=c.intent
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
    v_budget.cohort_id, null, null,
    jsonb_build_object('kind',p_kind,'budget_id',p_budget) ||
    case when v_request is null then '{}'::jsonb else jsonb_build_object(
      'approval_request_id',v_request,'requested_by',v_pending.requested_by,'approved_by',v_approver)
    end);
  return 'recorded';
end;
$$;
