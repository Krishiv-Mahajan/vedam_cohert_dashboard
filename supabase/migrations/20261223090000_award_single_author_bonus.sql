-- A single-author claim keeps its first-merge bonus when the coauthor rule is
-- unresolved.
--
-- The award loop read first_merge_bonus.coauthors_eligible for every claim,
-- before it looked at how many authors the claim had. Where that key is
-- deliberately unresolved, private.policy_value raises, the exception handler
-- records a held bonus, and the primary author of a single-author pull request
-- loses the bonus the decision grants them. The author count never entered the
-- decision at all.
--
-- The coauthor rule is now read only when the claim has more than one author.
-- A single-author claim reads the bonus value and grants it; a coauthored claim
-- reads the coauthor rule as before, and D06 unresolved with more than one
-- author still holds the bonus for everyone.
--
-- The function body is otherwise unchanged from 20261215120000, which is already
-- applied on shared databases, so this is a forward migration rather than an
-- edit to that file.

create or replace function public.finalize_contribution_claim(
  p_claim_id uuid,
  p_decision public.claim_decision,
  p_rationale text,
  p_safe_explanation text,
  p_request_id text,
  p_tier public.contribution_tier default null,
  p_shares jsonb default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid;
  v_claim public.contribution_claims;
  v_pr public.pull_requests;
  v_membership public.cohort_memberships;
  v_existing_award uuid;
  v_classification public.repository_classifications;
  v_policy public.policy_versions;
  v_required_reviews integer;
  v_valid_reviews integer;
  v_senior_reviews integer;
  v_min_recommended public.contribution_tier;
  v_total_xp integer;
  v_total_vc integer;
  v_decision_id uuid;
  v_award_id uuid;
  v_author_count integer;
  v_author record;
  v_bps integer;
  v_bps_total integer := 0;
  v_xp_left integer;
  v_vc_left integer;
  v_xp integer;
  v_vc integer;
  v_wallet uuid;
  v_index integer := 0;
  v_bonus_vc integer;
  v_bonus_txn uuid;
  v_coauthors_eligible boolean;
  v_superseded_decision uuid;
begin
  select * into v_claim from public.contribution_claims where id = p_claim_id for update;

  if v_claim.id is null then
    raise exception 'Claim % not found', p_claim_id;
  end if;

  v_actor := private.require_role(array['verification_lead']::public.app_role[], v_claim.cohort_id);

  -- Retries and concurrent approvals return the original award.
  select a.id into v_existing_award from public.contribution_awards a where a.claim_id = p_claim_id;
  if v_existing_award is not null then
    return v_existing_award;
  end if;

  -- A decline overturned on appeal can be re-decided; the new decision supersedes it.
  if v_claim.status = 'declined' then
    select d.id into v_superseded_decision
    from public.claim_decisions d
    join public.appeals a on a.claim_decision_id = d.id
    join public.appeal_decisions ad on ad.appeal_id = a.id and ad.outcome = 'changed'
    where d.claim_id = p_claim_id
      and not exists (select 1 from public.claim_decisions n where n.supersedes_decision_id = d.id)
    order by d.created_at desc
    limit 1;

    if v_superseded_decision is null then
      raise exception 'Claim % was declined; only a changed appeal outcome reopens it', p_claim_id;
    end if;
  end if;

  if private.is_conflicted_for_claim(p_claim_id, v_actor) then
    raise exception 'Separation of duties: conflicted verification leads cannot finalize this claim'
      using errcode = '42501';
  end if;

  if v_claim.status not in ('submitted', 'evidence_checks', 'in_review', 'awaiting_signoff', 'needs_evidence', 'held')
     and v_superseded_decision is null then
    raise exception 'Claim is % and cannot be finalized', v_claim.status;
  end if;

  if p_decision = 'declined' then
    insert into public.claim_decisions (claim_id, decision, decided_by, rationale, safe_explanation, supersedes_decision_id)
    values (p_claim_id, 'declined', v_actor, p_rationale, p_safe_explanation, v_superseded_decision)
    returning id into v_decision_id;

    update public.contribution_claims
    set status = 'declined', safe_explanation = p_safe_explanation
    where id = p_claim_id;

    perform private.record_audit(
      'contribution.claim.declined', 'contribution_claims', p_claim_id, v_claim.cohort_id, p_rationale,
      null, '{}'::jsonb, p_request_id
    );
    return null;
  end if;

  if p_tier is null then
    raise exception 'An approval needs a tier';
  end if;

  -- Merge evidence and eligibility on the merge date.
  select * into v_pr from public.pull_requests where id = v_claim.pull_request_id;

  if v_pr.state <> 'merged' or v_pr.merged_at is null then
    raise exception 'A claim without merge evidence cannot be approved';
  end if;

  select * into v_membership from public.cohort_memberships where id = v_claim.claimant_membership_id;
  if v_membership.joined_at > v_pr.merged_at then
    raise exception 'The pull request was merged before the claimant joined the cohort';
  end if;

  v_classification := private.repository_classification_at(v_pr.repository_id, v_pr.merged_at);

  if v_classification.id is null or v_classification.category <> 'verified' then
    raise exception 'The repository was not verified on the merge date (no retroactive credit)';
  end if;

  if v_classification.is_revocation then
    perform private.assert_decision_resolved('D11');
  end if;

  if exists (
    select 1
    from unnest(array['membership', 'merge', 'repository_eligibility', 'authenticity', 'duplicate']::public.evidence_check_type[]) t(check_type)
    where coalesce((
      select e.result from public.claim_evidence_checks e
      where e.claim_id = p_claim_id and e.check_type = t.check_type
      order by e.created_at desc limit 1
    ), 'needs_evidence') <> 'pass'
  ) then
    raise exception 'All required evidence checks must pass before approval';
  end if;

  -- Independent reviews from assignments that are still valid now.
  v_required_reviews := case when p_tier in ('B3', 'B4') then 2 else 1 end;

  select count(distinct r.reviewer_id),
         count(distinct r.reviewer_id) filter (where r.review_kind = 'senior'),
         min(r.recommended_tier)
    into v_valid_reviews, v_senior_reviews, v_min_recommended
  from public.claim_reviews r
  join public.claim_reviewer_assignments a on a.id = r.assignment_id
  where r.claim_id = p_claim_id
    and r.recommendation = 'recommend_award'
    and r.passed
    and a.ended_at is null
    and private.reviewer_is_eligible(p_claim_id, r.reviewer_id, r.review_kind)
    and r.reviewer_id <> v_actor;

  if v_valid_reviews < v_required_reviews then
    raise exception 'Tier % needs % independent passing reviews; % valid', p_tier, v_required_reviews, v_valid_reviews;
  end if;

  if p_tier = 'B4' and v_senior_reviews < 1 then
    raise exception 'Tier B4 also needs a senior review';
  end if;

  if p_tier > v_min_recommended then
    raise exception 'Tier % exceeds the lowest independent recommendation (%)', p_tier, v_min_recommended;
  end if;

  -- Policy values: B1 is blocked until decision D01 is resolved.
  if p_tier = 'B1' then
    perform private.assert_decision_resolved('D01');
  end if;

  v_policy := private.active_policy_version('contribution_awards');

  -- D01 must be resolved by the awards policy, and the version in force must
  -- name the B1 VC value the award pays. The resolution record is historical:
  -- approving a successor version supersedes the active policy without
  -- rewriting which version resolved the decision, so the lineage is checked on
  -- the policy itself rather than on the version id.
  if p_tier = 'B1' then
    if not exists (
      select 1
      from public.policy_decisions d
      join public.policy_versions resolved on resolved.id = d.resolved_by_version_id
      join public.policies policy on policy.id = resolved.policy_id
      where d.code = 'D01' and policy.key = 'contribution_awards'
    ) then
      raise exception 'Blocked: policy decision D01 is not resolved by a contribution_awards version'
        using errcode = 'P0001';
    end if;

    if (private.policy_value(v_policy.id, array['tiers', 'B1', 'vc'])) is null then
      raise exception 'Blocked: the contribution_awards version in force names no B1 VC value'
        using errcode = 'P0001';
    end if;
  end if;

  v_total_xp := (private.policy_value(v_policy.id, array['tiers', p_tier::text, 'xp']))::integer;
  v_total_vc := (private.policy_value(v_policy.id, array['tiers', p_tier::text, 'vc']))::integer;

  insert into public.claim_decisions (
    claim_id, decision, tier, policy_version_id, decided_by, rationale, safe_explanation, supersedes_decision_id
  )
  values (p_claim_id, 'approved', p_tier, v_policy.id, v_actor, p_rationale, p_safe_explanation, v_superseded_decision)
  returning id into v_decision_id;

  insert into public.contribution_awards (
    claim_id, pull_request_id, claim_decision_id, tier, policy_version_id, total_xp, total_vc, issued_by
  )
  values (p_claim_id, v_pr.id, v_decision_id, p_tier, v_policy.id, v_total_xp, v_total_vc, v_actor)
  returning id into v_award_id;

  update public.contribution_claim_authors
  set verified_by = v_actor, verified_at = now()
  where claim_id = p_claim_id and verified_at is null;

  select count(*) into v_author_count from public.contribution_claim_authors where claim_id = p_claim_id;

  if p_shares is not null then
    select coalesce(sum(value::integer), 0) into v_bps_total from jsonb_each_text(p_shares);
    if v_bps_total <> 10000
       or (select count(*) from jsonb_object_keys(p_shares)) <> v_author_count
       or exists (
         select 1 from jsonb_object_keys(p_shares) k
         where not exists (
           select 1 from public.contribution_claim_authors a where a.claim_id = p_claim_id and a.user_id::text = k
         )
       ) then
      raise exception 'Shares must list every verified author and total 10000 basis points';
    end if;
  end if;

  v_xp_left := v_total_xp;
  v_vc_left := v_total_vc;
  v_bps_total := 0;

  for v_author in
    select a.user_id, a.role
    from public.contribution_claim_authors a
    where a.claim_id = p_claim_id
    order by (a.role = 'author') asc, a.user_id
  loop
    v_index := v_index + 1;

    if v_index = v_author_count then
      -- The last row (the primary author) receives the rounding remainder.
      v_bps := 10000 - v_bps_total;
      v_xp := v_xp_left;
      v_vc := v_vc_left;
    else
      v_bps := coalesce((p_shares ->> v_author.user_id::text)::integer, 10000 / v_author_count);
      v_xp := (v_total_xp * v_bps) / 10000;
      v_vc := (v_total_vc * v_bps) / 10000;
    end if;

    v_bps_total := v_bps_total + v_bps;
    v_xp_left := v_xp_left - v_xp;
    v_vc_left := v_vc_left - v_vc;
    v_wallet := private.ensure_wallet(v_author.user_id);

    insert into public.contribution_award_shares (award_id, user_id, share_bps, xp_amount, vc_amount)
    values (v_award_id, v_author.user_id, v_bps, v_xp, v_vc);

    if v_xp > 0 then
      insert into public.xp_transactions (wallet_id, amount, kind, award_id, policy_version_id, created_by)
      values (v_wallet, v_xp, 'contribution_award', v_award_id, v_policy.id, v_actor);
    end if;

    if v_vc > 0 then
      insert into public.vc_transactions (wallet_id, amount, kind, award_id, policy_version_id, created_by)
      values (v_wallet, v_vc, 'contribution_award', v_award_id, v_policy.id, v_actor);
    end if;

    -- First-merge bonus, once per member.
    --
    -- The bonus belongs to the primary author. A coauthor of this PR does not
    -- take it here, and no row is written for them, so their own first PR as
    -- primary author still qualifies later. When the policy allows coauthors,
    -- they take it on this PR like the primary author. D06 unresolved with more
    -- than one author holds the bonus for everyone rather than guessing.
    if not exists (select 1 from public.first_merge_bonuses b where b.user_id = v_author.user_id) then
      begin
        v_bonus_vc := (private.policy_value(v_policy.id, array['first_merge_bonus', 'vc']))::integer;

        -- The coauthor rule only decides anything when this pull request has
        -- more than one author. Reading it for a single-author claim made an
        -- unresolved coauthor key hold a bonus the decision never withheld.
        if v_author_count > 1 then
          v_coauthors_eligible := coalesce(
            (private.policy_value(v_policy.id, array['first_merge_bonus', 'coauthors_eligible']))::boolean,
            false
          );
        else
          v_coauthors_eligible := false;
        end if;
      exception when others then
        insert into public.first_merge_bonuses (user_id, award_id, status, policy_version_id, held_reason)
        values (v_author.user_id, v_award_id, 'held', v_policy.id, sqlerrm);
        continue;
      end;

      if v_author_count > 1 and exists (
        select 1 from public.policy_decisions where code = 'D06' and status <> 'resolved'
      ) then
        insert into public.first_merge_bonuses (user_id, award_id, status, held_reason)
        values (v_author.user_id, v_award_id, 'held', 'Co-authored first merge: decision D06 is unresolved');
      elsif v_author.role = 'author' or v_coauthors_eligible then
        insert into public.vc_transactions (wallet_id, amount, kind, award_id, policy_version_id, created_by)
        values (v_wallet, v_bonus_vc, 'first_merge_bonus', v_award_id, v_policy.id, v_actor)
        returning id into v_bonus_txn;

        insert into public.first_merge_bonuses (user_id, award_id, status, vc_transaction_id, policy_version_id)
        values (v_author.user_id, v_award_id, 'granted', v_bonus_txn, v_policy.id);
      end if;
    end if;

  end loop;

  update public.contribution_claims
  set status = 'approved', safe_explanation = p_safe_explanation
  where id = p_claim_id;

  perform private.record_audit(
    'contribution.award.issued', 'contribution_awards', v_award_id, v_claim.cohort_id, p_rationale,
    v_policy.id, jsonb_build_object('tier', p_tier, 'xp', v_total_xp, 'vc', v_total_vc), p_request_id
  );

  return v_award_id;
end;
$$;
