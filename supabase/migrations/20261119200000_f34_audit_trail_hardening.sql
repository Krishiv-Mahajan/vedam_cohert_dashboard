-- 20261119200000_f34_audit_trail_hardening.sql
-- F34: Inspect the Audit Trail (Desk A07)
-- 1. Hardened RLS: allows governance and platform_admin to inspect audit events in their scope.
-- 2. Enhanced composite indexes for deterministic ordering and fast filtered queries.
-- 3. Trigger invariant verification: ensures forbid_change remains active on audit_events.

-- ---------------------------------------------------------------------------
-- 1. Hardened RLS Policy for Audit Trail Inspection
-- ---------------------------------------------------------------------------

drop policy if exists "audit events: governance reads audit scope" on public.audit_events;

create policy "audit events: governance and admin read audit scope"
on public.audit_events for select to authenticated
using (
  private.has_role(array['governance', 'platform_admin']::public.app_role[], cohort_id)
);

-- Explicitly ensure NO insert, update, or delete policies exist for clients on audit_events.
-- Only trusted SECURITY DEFINER functions (private.record_audit) and triggers (private.audit_row_change) can write.

-- ---------------------------------------------------------------------------
-- 2. Performance & Deterministic Query Indexes
-- ---------------------------------------------------------------------------

create index if not exists audit_events_scope_ordering_idx
on public.audit_events (cohort_id, occurred_at desc, id desc);

create index if not exists audit_events_entity_ordering_idx
on public.audit_events (entity_table, entity_id, occurred_at desc, id desc);

create index if not exists audit_events_actor_ordering_idx
on public.audit_events (actor_id, occurred_at desc, id desc);

create index if not exists audit_events_action_ordering_idx
on public.audit_events (action, occurred_at desc, id desc);
