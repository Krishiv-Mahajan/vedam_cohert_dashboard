-- F16 changed appeal decisions apply their award correction atomically.
--
-- Previously, public.decide_appeal recorded the appeal_decisions row and updated
-- appeals.status, leaving any issued award and wallet ledger unchanged until a
-- verification lead separately filed a manual correction form.
--
-- This migration:
-- 1. Updates public.correct_contribution_award to preserve the exact remainder
--    allocation from 20261223180000_f15_award_correction_remainder.sql while
--    also permitting the eligible appeals_panel decision maker to apply their
--    own changed appeal decision, and prevents applying the same
--    appeal_decision_id more than once.
-- 2. Replaces public.decide_appeal (dropping the 4-arg overload first so no
--    ambiguous overload remains) with an optional p_new_tier parameter that
--    invokes public.correct_contribution_award in the same transaction when
--    p_outcome = 'changed' and an award exists for the claim.

create or replace function public.correct_contribution_award(
  p_award_id uuid,
  p_reason text,
  p_appeal_decision_id uuid default null,
  p_new_tier public.contribution_tier default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_award public.contribution_awards;
  v_claim public.contribution_claims;
  v_policy public.policy_versions;
  v_correction_id uuid;
  v_txn record;
  v_share record;
  v_total_xp integer;
  v_total_vc integer;
  v_xp integer;
  v_vc integer;
  v_wallet uuid;
  v_xp_left integer;
  v_vc_left integer;
  v_index integer := 0;
  v_share_count integer;
  v_is_appeal_panel_actor boolean := false;
begin
  select * into v_award from public.contribution_awards where id = p_award_id;
  if v_award.id is null then
    raise exception 'Award % not found', p_award_id;
  end if;

  select * into v_claim from public.contribution_claims where id = v_award.claim_id for update;

  if v_actor is not null
     and private.has_role(array['verification_lead']::public.app_role[], v_claim.cohort_id) then
    null;
  elsif v_actor is not null and p_appeal_decision_id is not null then
    select exists (
      select 1
      from public.appeal_decisions d
      join public.appeals a on a.id = d.appeal_id
      where d.id = p_appeal_decision_id
        and a.claim_id = v_claim.id
        and d.outcome = 'changed'
        and d.decided_by = v_actor
        and private.is_appeal_panelist(a.id)
        and private.panelist_is_eligible(a.id, v_actor)
    ) into v_is_appeal_panel_actor;

    if not v_is_appeal_panel_actor then
      v_actor := private.require_role(array['verification_lead']::public.app_role[], v_claim.cohort_id);
    end if;
  else
    v_actor := private.require_role(array['verification_lead']::public.app_role[], v_claim.cohort_id);
  end if;

  if private.is_claim_party(v_claim.id, v_actor) then
    raise exception 'Separation of duties: authors cannot correct their own award' using errcode = '42501';
  end if;

  if p_appeal_decision_id is not null and not exists (
    select 1 from public.appeal_decisions d
    join public.appeals a on a.id = d.appeal_id
    where d.id = p_appeal_decision_id and a.claim_id = v_claim.id and d.outcome = 'changed'
  ) then
    raise exception 'The appeal decision must be a changed outcome for this claim';
  end if;

  if p_appeal_decision_id is not null and exists (
    select 1 from public.award_corrections
    where appeal_decision_id = p_appeal_decision_id
  ) then
    raise exception 'Appeal decision % has already been applied as an award correction', p_appeal_decision_id;
  end if;

  if p_new_tier is not null then
    if p_new_tier = 'B1' then
      perform private.assert_decision_resolved('D01');
    end if;
    v_policy := private.active_policy_version('contribution_awards');
    v_total_xp := (private.policy_value(v_policy.id, array['tiers', p_new_tier::text, 'xp']))::integer;
    v_total_vc := (private.policy_value(v_policy.id, array['tiers', p_new_tier::text, 'vc']))::integer;
  end if;

  insert into public.award_corrections (award_id, appeal_decision_id, new_tier, policy_version_id, reason, created_by)
  values (p_award_id, p_appeal_decision_id, p_new_tier, v_policy.id, p_reason, v_actor)
  returning id into v_correction_id;

  for v_txn in
    select t.* from public.xp_transactions t
    where t.award_id = p_award_id and t.kind in ('contribution_award', 'award_correction')
      and not exists (select 1 from public.xp_transactions r where r.reverses_transaction_id = t.id)
  loop
    insert into public.xp_transactions (wallet_id, amount, kind, reverses_transaction_id, correction_id, reason, created_by)
    values (v_txn.wallet_id, -v_txn.amount, 'reversal', v_txn.id, v_correction_id, p_reason, v_actor);
  end loop;

  for v_txn in
    select t.* from public.vc_transactions t
    where t.award_id = p_award_id and t.kind in ('contribution_award', 'award_correction')
      and not exists (select 1 from public.vc_transactions r where r.reverses_transaction_id = t.id)
  loop
    insert into public.vc_transactions (wallet_id, amount, kind, reverses_transaction_id, correction_id, reason, created_by)
    values (v_txn.wallet_id, -v_txn.amount, 'reversal', v_txn.id, v_correction_id, p_reason, v_actor);
  end loop;

  if p_new_tier is not null then
    -- The same allocation the issue path uses: everyone but the last row gets
    -- their share floored, and the primary author takes the remainder, so the
    -- re-credit totals the tier exactly instead of losing a unit per share.
    select count(*) into v_share_count
    from public.contribution_award_shares where award_id = p_award_id;

    v_xp_left := v_total_xp;
    v_vc_left := v_total_vc;

    for v_share in
      select s.*
      from public.contribution_award_shares s
      left join public.contribution_claim_authors a
        on a.claim_id = v_claim.id and a.user_id = s.user_id
      where s.award_id = p_award_id
      order by (a.role = 'author') asc, s.user_id
    loop
      v_index := v_index + 1;

      if v_index = v_share_count then
        v_xp := v_xp_left;
        v_vc := v_vc_left;
      else
        v_xp := (v_total_xp * v_share.share_bps) / 10000;
        v_vc := (v_total_vc * v_share.share_bps) / 10000;
      end if;

      v_xp_left := v_xp_left - v_xp;
      v_vc_left := v_vc_left - v_vc;
      v_wallet := private.ensure_wallet(v_share.user_id);

      if v_xp > 0 then
        insert into public.xp_transactions (wallet_id, amount, kind, award_id, correction_id, policy_version_id, reason, created_by)
        values (v_wallet, v_xp, 'award_correction', p_award_id, v_correction_id, v_policy.id, p_reason, v_actor);
      end if;
      if v_vc > 0 then
        insert into public.vc_transactions (wallet_id, amount, kind, award_id, correction_id, policy_version_id, reason, created_by)
        values (v_wallet, v_vc, 'award_correction', p_award_id, v_correction_id, v_policy.id, p_reason, v_actor);
      end if;
    end loop;
  end if;

  perform private.record_audit(
    'contribution.award.corrected', 'award_corrections', v_correction_id, v_claim.cohort_id, p_reason,
    v_policy.id, jsonb_build_object('award_id', p_award_id, 'new_tier', p_new_tier, 'appeal_decision_id', p_appeal_decision_id)
  );

  return v_correction_id;
end;
$$;

revoke all on function public.correct_contribution_award(uuid, text, uuid, public.contribution_tier) from public;
revoke all on function public.correct_contribution_award(uuid, text, uuid, public.contribution_tier) from anon;
grant execute on function public.correct_contribution_award(uuid, text, uuid, public.contribution_tier) to authenticated;

drop function if exists public.decide_appeal(uuid, public.appeal_outcome, text, text);

create function public.decide_appeal(
  p_appeal_id uuid,
  p_outcome public.appeal_outcome,
  p_reason text,
  p_remedy_summary text default null,
  p_new_tier public.contribution_tier default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_appeal public.appeals;
  v_claim public.contribution_claims;
  v_award_id uuid;
  v_id uuid;
begin
  if p_outcome = 'upheld' and p_new_tier is not null then
    raise exception 'A new tier applies only to a changed appeal decision'
      using errcode = '22023';
  end if;

  select * into v_appeal from public.appeals where id = p_appeal_id for update;
  select * into v_claim from public.contribution_claims where id = v_appeal.claim_id;

  if v_appeal.id is null or v_appeal.status not in ('acknowledged', 'under_review') then
    raise exception 'Appeal % is not ready for a decision', p_appeal_id;
  end if;

  if not private.is_appeal_panelist(p_appeal_id) or not private.panelist_is_eligible(p_appeal_id, v_actor) then
    raise exception 'Stale or missing authorization: only an eligible, independent panelist can decide'
      using errcode = '42501';
  end if;

  insert into public.appeal_decisions (appeal_id, outcome, reason, remedy_summary, decided_by)
  values (p_appeal_id, p_outcome, p_reason, p_remedy_summary, v_actor)
  returning id into v_id;

  update public.appeals set status = p_outcome::text::public.appeal_status where id = p_appeal_id;

  perform private.record_audit(
    'appeal.decided', 'appeal_decisions', v_id, v_claim.cohort_id, p_reason, null,
    jsonb_build_object('outcome', p_outcome, 'appeal_id', p_appeal_id, 'new_tier', p_new_tier)
  );

  if p_outcome = 'changed' then
    select id into v_award_id
    from public.contribution_awards
    where claim_id = v_appeal.claim_id;

    if v_award_id is not null then
      perform public.correct_contribution_award(v_award_id, p_reason, v_id, p_new_tier);
    elsif p_new_tier is not null then
      raise exception 'Cannot apply a new tier because claim % has no issued award', v_appeal.claim_id;
    end if;
  end if;

  return v_id;
end;
$$;

revoke all on function public.decide_appeal(uuid, public.appeal_outcome, text, text, public.contribution_tier) from public;
revoke all on function public.decide_appeal(uuid, public.appeal_outcome, text, text, public.contribution_tier) from anon;
grant execute on function public.decide_appeal(uuid, public.appeal_outcome, text, text, public.contribution_tier) to authenticated;
