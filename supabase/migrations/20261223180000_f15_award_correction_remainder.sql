-- F15 correction re-credits the tier exactly.
--
-- Issuing an award already hands the rounding remainder to the primary author,
-- but the correction path floored every share and dropped the remainder, so a
-- two-author 35 VC tier posted 34 VC back after a correction. This replaces the
-- command with the same allocation the issue path uses. Nothing else about the
-- command changes: it still reverses with linked entries, still refuses a claim
-- author, and still reverses without re-crediting when no tier is given.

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
  v_actor uuid;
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
begin
  select * into v_award from public.contribution_awards where id = p_award_id;
  if v_award.id is null then
    raise exception 'Award % not found', p_award_id;
  end if;

  select * into v_claim from public.contribution_claims where id = v_award.claim_id for update;
  v_actor := private.require_role(array['verification_lead']::public.app_role[], v_claim.cohort_id);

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

grant execute on function public.finalize_contribution_claim(uuid, public.claim_decision, text, text, text, public.contribution_tier, jsonb) to authenticated;

revoke all on function public.correct_contribution_award(uuid, text, uuid, public.contribution_tier) from public;
revoke all on function public.correct_contribution_award(uuid, text, uuid, public.contribution_tier) from anon;
grant execute on function public.correct_contribution_award(uuid, text, uuid, public.contribution_tier) to authenticated;
