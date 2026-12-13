-- Align direct Data API catalogue reads with the existing canAccessRewards gate.
-- A signed-in applicant or unrelated staff role is not a Rewards member.
-- This invoker helper reads only the caller's existing RLS-protected grants and
-- memberships. It creates no grants, policy decisions, or elevated read path.
create function private.can_read_reward_catalogue()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select (select auth.uid()) is not null
    and (
      exists (
        select 1 from public.cohort_memberships m
        where m.user_id = (select auth.uid())
          and m.status in ('active', 'paused', 'graduated')
      )
      or exists (
        select 1 from public.role_grants g
        where g.user_id = (select auth.uid())
          and g.role in ('rewards_custodian', 'finance_lead', 'governance', 'platform_admin')
          and g.scope_type in ('global', 'cohort')
          and g.status = 'active'
          and g.valid_from <= now()
          and (g.valid_until is null or g.valid_until > now())
      )
    );
$$;
revoke all on function private.can_read_reward_catalogue() from public, anon;
grant execute on function private.can_read_reward_catalogue() to authenticated, service_role;

-- Restrictive SELECT policies cannot be bypassed by OR-ing another permissive
-- member/staff SELECT or ALL policy. Existing publication/management policies
-- still decide which rows an eligible caller can read; write policies stay intact.
create policy "reward items: require rewards capability"
on public.reward_items as restrictive for select to authenticated
using ((select private.can_read_reward_catalogue()));

create policy "reward variants: require rewards capability"
on public.reward_variants as restrictive for select to authenticated
using ((select private.can_read_reward_catalogue()));

create policy "offer terms: require rewards capability"
on public.reward_offer_terms as restrictive for select to authenticated
using ((select private.can_read_reward_catalogue()));
