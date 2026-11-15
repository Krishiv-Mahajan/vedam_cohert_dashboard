-- Wallets (separate XP and VC ledgers), VC holds, contribution awards and
-- corrections, reward catalogue, inventory and reservations.
--
-- Ledger rules:
--   * XP and VC never share a table. XP is never spent.
--   * Transactions are append-only. Corrections are linked reversals.
--   * Available VC = posted VC - active holds.
--   * A reservation holds VC and one stock unit in the same transaction; the
--     VC debit is posted only when fulfilment is confirmed.

-- ---------------------------------------------------------------------------
-- Wallets and ledgers
-- ---------------------------------------------------------------------------

create table public.wallets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles (id),
  created_at timestamptz not null default now()
);

comment on table public.wallets is
  'One wallet per person for life. Graduation and new cohorts never reset it.';

create trigger wallets_forbid_change
before update or delete on public.wallets
for each row execute function private.forbid_change();

create function private.ensure_wallet(p_user_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  insert into public.wallets (user_id) values (p_user_id)
  on conflict (user_id) do nothing;

  select id into v_id from public.wallets where user_id = p_user_id;
  return v_id;
end;
$$;

create table public.contribution_awards (
  id uuid primary key default gen_random_uuid(),
  claim_id uuid not null unique references public.contribution_claims (id),
  pull_request_id uuid not null unique references public.pull_requests (id),
  claim_decision_id uuid not null unique references public.claim_decisions (id),
  tier public.contribution_tier not null,
  policy_version_id uuid not null references public.policy_versions (id),
  total_xp integer not null check (total_xp >= 0),
  total_vc integer not null check (total_vc >= 0),
  issued_by uuid not null references public.profiles (id),
  issued_at timestamptz not null default now()
);

comment on table public.contribution_awards is
  'Exactly one award per pull request. Concurrent or retried approvals resolve to this row.';

create trigger contribution_awards_forbid_change
before update or delete on public.contribution_awards
for each row execute function private.forbid_change();

create table public.contribution_award_shares (
  id uuid primary key default gen_random_uuid(),
  award_id uuid not null references public.contribution_awards (id),
  user_id uuid not null references public.profiles (id),
  share_bps integer not null check (share_bps between 1 and 10000),
  xp_amount integer not null check (xp_amount >= 0),
  vc_amount integer not null check (vc_amount >= 0),
  constraint contribution_award_shares_key unique (award_id, user_id)
);

create index contribution_award_shares_user_idx on public.contribution_award_shares (user_id);

create trigger contribution_award_shares_forbid_change
before update or delete on public.contribution_award_shares
for each row execute function private.forbid_change();

-- Shared authors split one award; they never each receive the full amount.
create function private.check_award_shares()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_award public.contribution_awards;
  v_bps integer;
  v_xp integer;
  v_vc integer;
begin
  select * into v_award from public.contribution_awards where id = new.award_id;

  select sum(share_bps), sum(xp_amount), sum(vc_amount) into v_bps, v_xp, v_vc
  from public.contribution_award_shares where award_id = new.award_id;

  if v_bps <> 10000 or v_xp <> v_award.total_xp or v_vc <> v_award.total_vc then
    raise exception 'Award % shares must total exactly one award', new.award_id;
  end if;

  return null;
end;
$$;

create constraint trigger contribution_award_shares_total
after insert on public.contribution_award_shares
deferrable initially deferred
for each row execute function private.check_award_shares();

create table public.award_corrections (
  id uuid primary key default gen_random_uuid(),
  award_id uuid not null references public.contribution_awards (id),
  appeal_decision_id uuid references public.appeal_decisions (id),
  new_tier public.contribution_tier,
  policy_version_id uuid references public.policy_versions (id),
  reason text not null check (char_length(reason) between 1 and 5000),
  created_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  constraint award_corrections_retier_check check ((new_tier is null) = (policy_version_id is null))
);

create index award_corrections_award_idx on public.award_corrections (award_id);

create trigger award_corrections_forbid_change
before update or delete on public.award_corrections
for each row execute function private.forbid_change();

create type public.xp_transaction_kind as enum ('contribution_award', 'award_correction', 'reversal');

create table public.xp_transactions (
  id uuid primary key default gen_random_uuid(),
  wallet_id uuid not null references public.wallets (id),
  amount integer not null check (amount <> 0),
  kind public.xp_transaction_kind not null,
  award_id uuid references public.contribution_awards (id),
  correction_id uuid references public.award_corrections (id),
  reverses_transaction_id uuid unique references public.xp_transactions (id),
  policy_version_id uuid references public.policy_versions (id),
  reason text,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  constraint xp_transactions_reversal_check
    check ((kind = 'reversal') = (reverses_transaction_id is not null)),
  constraint xp_transactions_award_check
    check (kind <> 'contribution_award' or (award_id is not null and amount > 0)),
  constraint xp_transactions_correction_check
    check (kind <> 'award_correction' or (correction_id is not null and award_id is not null and amount > 0)),
  constraint xp_transactions_reversal_reason_check
    check (kind <> 'reversal' or reason is not null)
);

comment on table public.xp_transactions is
  'Append-only contribution XP. Never spent; only award credits, award corrections and linked reversals.';

create unique index xp_transactions_one_award_credit_idx
  on public.xp_transactions (award_id, wallet_id)
  where kind = 'contribution_award';
create index xp_transactions_wallet_idx on public.xp_transactions (wallet_id, created_at);

create trigger xp_transactions_forbid_change
before update or delete on public.xp_transactions
for each row execute function private.forbid_change();

create type public.vc_transaction_kind as enum (
  'contribution_award', 'award_correction', 'first_merge_bonus', 'redemption_debit', 'reversal'
);

create type public.reservation_status as enum (
  'reserved', 'ready_for_collection', 'fulfilled', 'expired', 'cancelled', 'failed', 'refunded'
);

create table public.vc_transactions (
  id uuid primary key default gen_random_uuid(),
  wallet_id uuid not null references public.wallets (id),
  amount integer not null check (amount <> 0),
  kind public.vc_transaction_kind not null,
  award_id uuid references public.contribution_awards (id),
  correction_id uuid references public.award_corrections (id),
  reservation_id uuid,
  reverses_transaction_id uuid unique references public.vc_transactions (id),
  policy_version_id uuid references public.policy_versions (id),
  reason text,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  constraint vc_transactions_reversal_check
    check ((kind = 'reversal') = (reverses_transaction_id is not null)),
  constraint vc_transactions_award_check
    check (kind <> 'contribution_award' or (award_id is not null and amount > 0)),
  constraint vc_transactions_correction_check
    check (kind <> 'award_correction' or (correction_id is not null and award_id is not null and amount > 0)),
  constraint vc_transactions_bonus_check
    check (kind <> 'first_merge_bonus' or (award_id is not null and amount > 0)),
  constraint vc_transactions_debit_check
    check ((kind = 'redemption_debit') = (reservation_id is not null and amount < 0) or kind = 'reversal'),
  constraint vc_transactions_reversal_reason_check
    check (kind <> 'reversal' or reason is not null)
);

comment on table public.vc_transactions is
  'Append-only VC ledger. VC is an internal catalogue reference with no cash-out or transfer.';

create unique index vc_transactions_one_award_credit_idx
  on public.vc_transactions (award_id, wallet_id)
  where kind = 'contribution_award';
create unique index vc_transactions_one_bonus_idx
  on public.vc_transactions (wallet_id)
  where kind = 'first_merge_bonus';
create unique index vc_transactions_one_debit_per_reservation_idx
  on public.vc_transactions (reservation_id)
  where kind = 'redemption_debit';
create index vc_transactions_wallet_idx on public.vc_transactions (wallet_id, created_at);

create trigger vc_transactions_forbid_change
before update or delete on public.vc_transactions
for each row execute function private.forbid_change();

-- Reversals must mirror their original entry exactly and can never be reversed.
create function private.validate_reversal()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_original record;
begin
  if new.kind <> 'reversal' then
    return new;
  end if;

  execute format('select wallet_id, amount, kind::text as kind from public.%I where id = $1', tg_table_name)
    into v_original
    using new.reverses_transaction_id;

  if v_original.wallet_id is null then
    raise exception 'Reversed transaction % not found', new.reverses_transaction_id;
  end if;

  if v_original.kind = 'reversal' then
    raise exception 'A reversal cannot itself be reversed; post a new correction';
  end if;

  if v_original.wallet_id <> new.wallet_id or new.amount <> -v_original.amount then
    raise exception 'A reversal must use the same wallet and the exact opposite amount';
  end if;

  return new;
end;
$$;

create trigger xp_transactions_validate_reversal
before insert on public.xp_transactions
for each row execute function private.validate_reversal();

create trigger vc_transactions_validate_reversal
before insert on public.vc_transactions
for each row execute function private.validate_reversal();

create type public.bonus_status as enum ('granted', 'held', 'not_eligible');

create table public.first_merge_bonuses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles (id),
  award_id uuid not null references public.contribution_awards (id),
  status public.bonus_status not null,
  vc_transaction_id uuid unique references public.vc_transactions (id),
  policy_version_id uuid references public.policy_versions (id),
  held_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint first_merge_bonuses_granted_check
    check ((status = 'granted') = (vc_transaction_id is not null)),
  constraint first_merge_bonuses_held_check
    check (status <> 'held' or held_reason is not null)
);

comment on table public.first_merge_bonuses is
  'Once per member. Co-authored first merges are held until decision D06 defines coauthor eligibility.';

create trigger first_merge_bonuses_set_updated_at
before update on public.first_merge_bonuses
for each row execute function private.set_updated_at();

create trigger first_merge_bonuses_forbid_delete
before delete on public.first_merge_bonuses
for each row execute function private.forbid_delete();

-- ---------------------------------------------------------------------------
-- Reward catalogue and inventory
-- ---------------------------------------------------------------------------

create type public.offer_terms_status as enum ('draft', 'approved', 'superseded');

create table public.reward_offer_terms (
  id uuid primary key default gen_random_uuid(),
  version_number integer not null unique check (version_number > 0),
  status public.offer_terms_status not null default 'draft',
  hold_duration interval not null check (hold_duration > interval '0'),
  collection_window text not null,
  cancellation_terms text not null,
  exchange_rules text not null,
  drafted_by uuid not null references public.profiles (id),
  approved_by uuid references public.profiles (id),
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  constraint reward_offer_terms_approval_check
    check ((status = 'draft') = (approved_by is null and approved_at is null)),
  constraint reward_offer_terms_independent_check
    check (approved_by is null or approved_by <> drafted_by)
);

comment on table public.reward_offer_terms is
  'Hold duration, collection, cancellation and exchange terms (decision D05). No defaults: offers cannot publish without approved terms.';

create function private.guard_offer_terms()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status <> 'draft'
     and ((to_jsonb(new) - 'status') is distinct from (to_jsonb(old) - 'status')
          or not (old.status = 'approved' and new.status = 'superseded')) then
    raise exception 'Approved offer terms are immutable; draft a new version';
  end if;
  return new;
end;
$$;

create trigger reward_offer_terms_guard
before update on public.reward_offer_terms
for each row execute function private.guard_offer_terms();

create trigger reward_offer_terms_forbid_delete
before delete on public.reward_offer_terms
for each row execute function private.forbid_delete();

create type public.reward_kind as enum ('merchandise', 'benefit');
create type public.reward_item_status as enum ('draft', 'proposed', 'confirmed', 'published', 'retired');

create table public.reward_items (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 200),
  description text,
  kind public.reward_kind not null,
  status public.reward_item_status not null default 'draft',
  offer_terms_id uuid references public.reward_offer_terms (id),
  provider_confirmed_by uuid references public.profiles (id),
  provider_confirmed_at timestamptz,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint reward_items_provider_check
    check ((provider_confirmed_by is null) = (provider_confirmed_at is null)),
  constraint reward_items_benefit_confirmation_check
    check (kind <> 'benefit' or status in ('draft', 'proposed') or provider_confirmed_by is not null)
);

comment on column public.reward_items.status is
  'Future benefits start disabled (draft/proposed) until provider rights, capacity and terms are confirmed.';

create trigger reward_items_set_updated_at
before update on public.reward_items
for each row execute function private.set_updated_at();

create trigger reward_items_forbid_delete
before delete on public.reward_items
for each row execute function private.forbid_delete();

create type public.reward_variant_status as enum ('draft', 'confirmed', 'published', 'retired');

create table public.reward_variants (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.reward_items (id),
  sku text not null unique check (char_length(sku) between 1 and 64),
  label text not null check (char_length(label) between 1 and 100),
  vc_price integer check (vc_price > 0),
  status public.reward_variant_status not null default 'draft',
  received_qty integer not null default 0 check (received_qty >= 0),
  reserved_qty integer not null default 0 check (reserved_qty >= 0),
  fulfilled_qty integer not null default 0 check (fulfilled_qty >= 0),
  quarantined_qty integer not null default 0 check (quarantined_qty >= 0),
  available_qty integer generated always as (received_qty - reserved_qty - fulfilled_qty - quarantined_qty) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint reward_variants_no_oversell_check
    check (received_qty - reserved_qty - fulfilled_qty - quarantined_qty >= 0),
  constraint reward_variants_published_price_check
    check (status <> 'published' or vc_price is not null)
);

comment on table public.reward_variants is
  'Stock counters change only through inventory functions and always match stock_movements. A missing price is never treated as free.';

create index reward_variants_item_idx on public.reward_variants (item_id);

create trigger reward_variants_set_updated_at
before update on public.reward_variants
for each row execute function private.set_updated_at();

create trigger reward_variants_forbid_delete
before delete on public.reward_variants
for each row execute function private.forbid_delete();

create function private.guard_reward_variant()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if private.is_api_write() then
    if tg_op = 'INSERT' and (new.received_qty, new.reserved_qty, new.fulfilled_qty, new.quarantined_qty) <> (0, 0, 0, 0) then
      raise exception 'Stock counters start at zero and change only through receipts and reservations';
    end if;
    if tg_op = 'UPDATE' and (new.received_qty, new.reserved_qty, new.fulfilled_qty, new.quarantined_qty)
       is distinct from (old.received_qty, old.reserved_qty, old.fulfilled_qty, old.quarantined_qty) then
      raise exception 'Stock counters change only through receipts, adjustments and reservations';
    end if;
    if tg_op = 'UPDATE' and old.vc_price is distinct from new.vc_price and old.status = 'published' then
      raise exception 'Retire and republish to change a published price';
    end if;
  end if;
  return new;
end;
$$;

create trigger reward_variants_guard
before insert or update on public.reward_variants
for each row execute function private.guard_reward_variant();

create function private.guard_reward_publication()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'published' and (tg_op = 'INSERT' or old.status <> 'published') then
    perform private.assert_decision_resolved('D05');

    if not exists (
      select 1 from public.reward_offer_terms t where t.id = new.offer_terms_id and t.status = 'approved'
    ) then
      raise exception 'Offers cannot be published without approved offer terms';
    end if;

    if new.kind = 'benefit' and new.provider_confirmed_by is null then
      raise exception 'Benefits need confirmed provider rights and capacity before publication';
    end if;
  end if;
  return new;
end;
$$;

create trigger reward_items_guard_publication
before insert or update on public.reward_items
for each row execute function private.guard_reward_publication();

-- Planning data only: never counted as stock.
create table public.inventory_plans (
  id uuid primary key default gen_random_uuid(),
  variant_id uuid not null references public.reward_variants (id),
  proposed_quantity integer not null check (proposed_quantity >= 0),
  proposed_unit_cost numeric(12, 2) check (proposed_unit_cost >= 0),
  source_import_job_id uuid,
  notes text,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);

comment on table public.inventory_plans is
  'Proposed quantities from planning sheets (decision D02). They add zero available units.';

create index inventory_plans_variant_idx on public.inventory_plans (variant_id);

create type public.receipt_status as enum ('pending_check', 'confirmed', 'rejected');

create table public.inventory_receipts (
  id uuid primary key default gen_random_uuid(),
  variant_id uuid not null references public.reward_variants (id),
  quantity_delivered integer not null check (quantity_delivered >= 0),
  quantity_accepted integer not null check (quantity_accepted >= 0),
  quantity_damaged integer not null default 0 check (quantity_damaged >= 0),
  inspection_notes text,
  status public.receipt_status not null default 'pending_check',
  received_by uuid not null references public.profiles (id),
  received_at timestamptz not null default now(),
  checked_by uuid references public.profiles (id),
  checked_at timestamptz,
  check_notes text,
  constraint inventory_receipts_quantity_check
    check (quantity_accepted + quantity_damaged <= quantity_delivered),
  constraint inventory_receipts_check_check
    check ((status = 'pending_check') = (checked_by is null and checked_at is null)),
  constraint inventory_receipts_independent_check
    check (checked_by is null or checked_by <> received_by)
);

create index inventory_receipts_variant_idx on public.inventory_receipts (variant_id, received_at);

create trigger inventory_receipts_forbid_delete
before delete on public.inventory_receipts
for each row execute function private.forbid_delete();

create type public.stock_adjustment_type as enum (
  'quarantine', 'release_quarantine', 'write_off_quarantined', 'count_correction'
);
create type public.adjustment_status as enum ('pending_check', 'approved', 'rejected');

create table public.stock_adjustments (
  id uuid primary key default gen_random_uuid(),
  variant_id uuid not null references public.reward_variants (id),
  adjustment_type public.stock_adjustment_type not null,
  quantity integer not null check (quantity <> 0),
  reason text not null check (char_length(reason) between 1 and 2000),
  status public.adjustment_status not null default 'pending_check',
  requested_by uuid not null references public.profiles (id),
  requested_at timestamptz not null default now(),
  checked_by uuid references public.profiles (id),
  checked_at timestamptz,
  check_notes text,
  constraint stock_adjustments_sign_check
    check (adjustment_type = 'count_correction' or quantity > 0),
  constraint stock_adjustments_check_check
    check ((status = 'pending_check') = (checked_by is null and checked_at is null)),
  constraint stock_adjustments_independent_check
    check (checked_by is null or checked_by <> requested_by)
);

create index stock_adjustments_variant_idx on public.stock_adjustments (variant_id, requested_at);

create trigger stock_adjustments_forbid_delete
before delete on public.stock_adjustments
for each row execute function private.forbid_delete();

create table public.reward_reservations (
  id uuid primary key default gen_random_uuid(),
  request_id text not null unique check (char_length(request_id) between 8 and 128),
  user_id uuid not null references public.profiles (id),
  wallet_id uuid not null references public.wallets (id),
  variant_id uuid not null references public.reward_variants (id),
  vc_price integer not null check (vc_price > 0),
  offer_terms_id uuid not null references public.reward_offer_terms (id),
  terms_snapshot jsonb not null,
  status public.reservation_status not null default 'reserved',
  expires_at timestamptz not null,
  ready_at timestamptz,
  substitute_variant_id uuid references public.reward_variants (id),
  substitute_agreed_at timestamptz,
  fulfilled_variant_id uuid references public.reward_variants (id),
  fulfilled_by uuid references public.profiles (id),
  fulfilled_at timestamptz,
  member_acknowledged_at timestamptz,
  verification_note text,
  closed_at timestamptz,
  close_reason text,
  refund_transaction_id uuid unique references public.vc_transactions (id),
  unit_disposition text check (unit_disposition in ('returned_to_stock', 'quarantined', 'not_recoverable')),
  refunded_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint reward_reservations_fulfilment_check
    check (
      status not in ('fulfilled', 'refunded')
      or (fulfilled_by is not null and fulfilled_at is not null and member_acknowledged_at is not null
          and fulfilled_variant_id is not null)
    ),
  constraint reward_reservations_independent_fulfilment_check
    check (fulfilled_by is null or fulfilled_by <> user_id),
  constraint reward_reservations_substitute_check
    check ((substitute_variant_id is null) = (substitute_agreed_at is null)),
  constraint reward_reservations_closed_check
    check ((status in ('expired', 'cancelled', 'failed')) = (closed_at is not null and close_reason is not null)
           or status in ('fulfilled', 'refunded')),
  constraint reward_reservations_refund_check
    check ((status = 'refunded') = (refund_transaction_id is not null and unit_disposition is not null and refunded_by is not null))
);

comment on column public.reward_reservations.request_id is
  'Client-generated idempotency key. Retrying a reservation or confirmation with the same key returns the original result.';

create index reward_reservations_user_idx on public.reward_reservations (user_id, created_at desc);
create index reward_reservations_variant_idx on public.reward_reservations (variant_id);
create index reward_reservations_open_idx on public.reward_reservations (status, expires_at)
  where status in ('reserved', 'ready_for_collection');

create trigger reward_reservations_set_updated_at
before update on public.reward_reservations
for each row execute function private.set_updated_at();

create trigger reward_reservations_forbid_delete
before delete on public.reward_reservations
for each row execute function private.forbid_delete();

alter table public.vc_transactions
  add constraint vc_transactions_reservation_id_fkey
  foreign key (reservation_id) references public.reward_reservations (id);

create type public.hold_status as enum ('active', 'released', 'converted');

create table public.vc_holds (
  id uuid primary key default gen_random_uuid(),
  wallet_id uuid not null references public.wallets (id),
  reservation_id uuid not null unique references public.reward_reservations (id),
  amount integer not null check (amount > 0),
  status public.hold_status not null default 'active',
  debit_transaction_id uuid unique references public.vc_transactions (id),
  created_at timestamptz not null default now(),
  closed_at timestamptz,
  constraint vc_holds_closed_check check ((status = 'active') = (closed_at is null)),
  constraint vc_holds_converted_check check ((status = 'converted') = (debit_transaction_id is not null))
);

create index vc_holds_wallet_active_idx on public.vc_holds (wallet_id) where status = 'active';

create function private.guard_vc_hold()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'VC holds cannot be deleted';
  end if;

  if old.status <> 'active'
     or (new.wallet_id, new.reservation_id, new.amount, new.created_at)
        is distinct from (old.wallet_id, old.reservation_id, old.amount, old.created_at) then
    raise exception 'A hold can only be released or converted once';
  end if;

  return new;
end;
$$;

create trigger vc_holds_guard
before update or delete on public.vc_holds
for each row execute function private.guard_vc_hold();

create type public.stock_movement_type as enum (
  'receipt', 'quarantine', 'quarantine_release', 'write_off', 'count_correction',
  'reservation', 'reservation_release', 'fulfillment', 'return_to_stock', 'return_to_quarantine'
);

create table public.stock_movements (
  id bigint generated always as identity primary key,
  variant_id uuid not null references public.reward_variants (id),
  movement public.stock_movement_type not null,
  quantity integer not null check (quantity <> 0),
  receipt_id uuid references public.inventory_receipts (id),
  adjustment_id uuid references public.stock_adjustments (id),
  reservation_id uuid references public.reward_reservations (id),
  actor_id uuid references public.profiles (id),
  created_at timestamptz not null default now()
);

create index stock_movements_variant_idx on public.stock_movements (variant_id, created_at);
create index stock_movements_reservation_idx on public.stock_movements (reservation_id);

create trigger stock_movements_forbid_change
before update or delete on public.stock_movements
for each row execute function private.forbid_change();

-- ---------------------------------------------------------------------------
-- Balances
-- ---------------------------------------------------------------------------

create view public.wallet_balances
with (security_invoker = true)
as
select
  w.id as wallet_id,
  w.user_id,
  coalesce((select sum(x.amount) from public.xp_transactions x where x.wallet_id = w.id), 0)::bigint as xp_total,
  coalesce((select sum(v.amount) from public.vc_transactions v where v.wallet_id = w.id), 0)::bigint as vc_posted,
  coalesce((select sum(h.amount) from public.vc_holds h where h.wallet_id = w.id and h.status = 'active'), 0)::bigint as vc_held,
  (coalesce((select sum(v.amount) from public.vc_transactions v where v.wallet_id = w.id), 0)
   - coalesce((select sum(h.amount) from public.vc_holds h where h.wallet_id = w.id and h.status = 'active'), 0))::bigint
    as vc_available
from public.wallets w;

comment on view public.wallet_balances is
  'Derived balances; RLS on the underlying ledgers limits rows to the caller''s own wallet or authorized finance staff.';

create function private.available_vc(p_wallet_id uuid)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select sum(amount) from public.vc_transactions where wallet_id = p_wallet_id), 0)
       - coalesce((select sum(amount) from public.vc_holds where wallet_id = p_wallet_id and status = 'active'), 0);
$$;

-- ---------------------------------------------------------------------------
-- Award issuance
-- ---------------------------------------------------------------------------

-- p_shares: optional {"<user_id>": <basis points>, ...}; defaults to an equal split.
create function public.finalize_contribution_claim(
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
    if not exists (select 1 from public.first_merge_bonuses b where b.user_id = v_author.user_id) then
      if v_author_count > 1 and exists (
        select 1 from public.policy_decisions where code = 'D06' and status <> 'resolved'
      ) then
        insert into public.first_merge_bonuses (user_id, award_id, status, held_reason)
        values (v_author.user_id, v_award_id, 'held', 'Co-authored first merge: decision D06 is unresolved');
      else
        begin
          v_coauthors_eligible := v_author_count = 1
            or (private.policy_value(v_policy.id, array['first_merge_bonus', 'coauthors_eligible']))::boolean;
          v_bonus_vc := (private.policy_value(v_policy.id, array['first_merge_bonus', 'vc']))::integer;
        exception when others then
          insert into public.first_merge_bonuses (user_id, award_id, status, policy_version_id, held_reason)
          values (v_author.user_id, v_award_id, 'held', v_policy.id, sqlerrm);
          continue;
        end;

        if v_coauthors_eligible then
          insert into public.vc_transactions (wallet_id, amount, kind, award_id, policy_version_id, created_by)
          values (v_wallet, v_bonus_vc, 'first_merge_bonus', v_award_id, v_policy.id, v_actor)
          returning id into v_bonus_txn;

          insert into public.first_merge_bonuses (user_id, award_id, status, vc_transaction_id, policy_version_id)
          values (v_author.user_id, v_award_id, 'granted', v_bonus_txn, v_policy.id);
        else
          insert into public.first_merge_bonuses (user_id, award_id, status, policy_version_id)
          values (v_author.user_id, v_award_id, 'not_eligible', v_policy.id);
        end if;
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

-- Reverses every award entry with linked reversals and, when a new tier is
-- given, re-credits the same shares at that tier under the current policy.
create function public.correct_contribution_award(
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
    for v_share in select * from public.contribution_award_shares where award_id = p_award_id loop
      v_xp := (v_total_xp * v_share.share_bps) / 10000;
      v_vc := (v_total_vc * v_share.share_bps) / 10000;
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
grant execute on function public.correct_contribution_award(uuid, text, uuid, public.contribution_tier) to authenticated;

-- ---------------------------------------------------------------------------
-- Inventory commands
-- ---------------------------------------------------------------------------

create function public.confirm_inventory_receipt(p_receipt_id uuid, p_confirm boolean, p_notes text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_role(array['rewards_custodian']::public.app_role[]);
  v_receipt public.inventory_receipts;
begin
  select * into v_receipt from public.inventory_receipts where id = p_receipt_id for update;

  if v_receipt.id is null or v_receipt.status <> 'pending_check' then
    raise exception 'Receipt % is not awaiting an independent check', p_receipt_id;
  end if;

  if v_receipt.received_by = v_actor then
    raise exception 'Separation of duties: the receiver cannot check their own receipt' using errcode = '42501';
  end if;

  update public.inventory_receipts
  set status = case when p_confirm then 'confirmed' else 'rejected' end::public.receipt_status,
      checked_by = v_actor, checked_at = now(), check_notes = p_notes
  where id = p_receipt_id;

  if p_confirm and v_receipt.quantity_accepted + v_receipt.quantity_damaged > 0 then
    update public.reward_variants
    set received_qty = received_qty + v_receipt.quantity_accepted + v_receipt.quantity_damaged,
        quarantined_qty = quarantined_qty + v_receipt.quantity_damaged
    where id = v_receipt.variant_id;

    insert into public.stock_movements (variant_id, movement, quantity, receipt_id, actor_id)
    values (v_receipt.variant_id, 'receipt', v_receipt.quantity_accepted + v_receipt.quantity_damaged, p_receipt_id, v_actor);

    if v_receipt.quantity_damaged > 0 then
      insert into public.stock_movements (variant_id, movement, quantity, receipt_id, actor_id)
      values (v_receipt.variant_id, 'quarantine', v_receipt.quantity_damaged, p_receipt_id, v_actor);
    end if;
  end if;

  perform private.record_audit(
    'inventory.receipt.' || case when p_confirm then 'confirmed' else 'rejected' end,
    'inventory_receipts', p_receipt_id, null, p_notes
  );
end;
$$;

create function public.decide_stock_adjustment(p_adjustment_id uuid, p_approve boolean, p_notes text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_role(array['rewards_custodian', 'finance_lead']::public.app_role[]);
  v_adjustment public.stock_adjustments;
begin
  select * into v_adjustment from public.stock_adjustments where id = p_adjustment_id for update;

  if v_adjustment.id is null or v_adjustment.status <> 'pending_check' then
    raise exception 'Adjustment % is not awaiting a check', p_adjustment_id;
  end if;

  if v_adjustment.requested_by = v_actor then
    raise exception 'Separation of duties: the requester cannot check their own adjustment' using errcode = '42501';
  end if;

  update public.stock_adjustments
  set status = case when p_approve then 'approved' else 'rejected' end::public.adjustment_status,
      checked_by = v_actor, checked_at = now(), check_notes = p_notes
  where id = p_adjustment_id;

  if not p_approve then
    return;
  end if;

  case v_adjustment.adjustment_type
    when 'quarantine' then
      update public.reward_variants set quarantined_qty = quarantined_qty + v_adjustment.quantity
      where id = v_adjustment.variant_id;
    when 'release_quarantine' then
      update public.reward_variants set quarantined_qty = quarantined_qty - v_adjustment.quantity
      where id = v_adjustment.variant_id;
    when 'write_off_quarantined' then
      update public.reward_variants
      set quarantined_qty = quarantined_qty - v_adjustment.quantity,
          received_qty = received_qty - v_adjustment.quantity
      where id = v_adjustment.variant_id;
    when 'count_correction' then
      update public.reward_variants set received_qty = received_qty + v_adjustment.quantity
      where id = v_adjustment.variant_id;
  end case;

  insert into public.stock_movements (variant_id, movement, quantity, adjustment_id, actor_id)
  values (
    v_adjustment.variant_id,
    case v_adjustment.adjustment_type
      when 'quarantine' then 'quarantine'
      when 'release_quarantine' then 'quarantine_release'
      when 'write_off_quarantined' then 'write_off'
      else 'count_correction'
    end::public.stock_movement_type,
    v_adjustment.quantity,
    p_adjustment_id,
    v_actor
  );

  perform private.record_audit(
    'inventory.adjustment.approved', 'stock_adjustments', p_adjustment_id, null, v_adjustment.reason
  );
end;
$$;

create function public.approve_offer_terms(p_terms_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_role(array['governance', 'finance_lead']::public.app_role[]);
  v_terms public.reward_offer_terms;
begin
  select * into v_terms from public.reward_offer_terms where id = p_terms_id for update;

  if v_terms.id is null or v_terms.status <> 'draft' then
    raise exception 'Offer terms % are not a draft', p_terms_id;
  end if;

  if v_terms.drafted_by = v_actor then
    raise exception 'Separation of duties: the drafter cannot approve these terms' using errcode = '42501';
  end if;

  update public.reward_offer_terms set status = 'superseded' where status = 'approved';
  update public.reward_offer_terms set status = 'approved', approved_by = v_actor, approved_at = now()
  where id = p_terms_id;

  perform private.record_audit('rewards.terms.approved', 'reward_offer_terms', p_terms_id);
end;
$$;

grant execute on function public.confirm_inventory_receipt(uuid, boolean, text) to authenticated;
grant execute on function public.decide_stock_adjustment(uuid, boolean, text) to authenticated;
grant execute on function public.approve_offer_terms(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Reservation commands
-- ---------------------------------------------------------------------------

create function public.reserve_reward(p_variant_id uuid, p_request_id text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_existing public.reward_reservations;
  v_variant public.reward_variants;
  v_item public.reward_items;
  v_terms public.reward_offer_terms;
  v_wallet uuid;
  v_id uuid;
begin
  if v_actor is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  select * into v_existing from public.reward_reservations where request_id = p_request_id;
  if v_existing.id is not null then
    if v_existing.user_id <> v_actor then
      raise exception 'Request id already used' using errcode = '42501';
    end if;
    return v_existing.id;
  end if;

  if not exists (
    select 1 from public.cohort_memberships where user_id = v_actor and status = 'active'
  ) then
    if exists (select 1 from public.cohort_memberships where user_id = v_actor and status = 'graduated') then
      perform private.assert_decision_resolved('D12');
    else
      raise exception 'Only members can reserve rewards';
    end if;
  end if;

  -- Lock order: stock row first, then wallet, for every reservation path.
  select * into v_variant from public.reward_variants where id = p_variant_id for update;
  select * into v_item from public.reward_items where id = v_variant.item_id;

  if v_variant.id is null or v_variant.status <> 'published' or v_item.status <> 'published' then
    raise exception 'This reward is not available for reservation';
  end if;

  select * into v_terms from public.reward_offer_terms where id = v_item.offer_terms_id and status = 'approved';
  if v_terms.id is null then
    raise exception 'This reward has no approved offer terms';
  end if;

  if v_variant.available_qty < 1 then
    raise exception 'Sold out' using errcode = 'P0001', hint = 'No received stock is available for this variant.';
  end if;

  v_wallet := private.ensure_wallet(v_actor);
  perform 1 from public.wallets where id = v_wallet for update;

  if private.available_vc(v_wallet) < v_variant.vc_price then
    raise exception 'Insufficient available VC';
  end if;

  insert into public.reward_reservations (
    request_id, user_id, wallet_id, variant_id, vc_price, offer_terms_id, terms_snapshot, expires_at
  )
  values (
    p_request_id, v_actor, v_wallet, p_variant_id, v_variant.vc_price, v_terms.id,
    jsonb_build_object(
      'item', v_item.name,
      'variant', v_variant.label,
      'vc_price', v_variant.vc_price,
      'terms_version', v_terms.version_number,
      'hold_duration', v_terms.hold_duration::text,
      'collection_window', v_terms.collection_window,
      'cancellation_terms', v_terms.cancellation_terms,
      'exchange_rules', v_terms.exchange_rules
    ),
    now() + v_terms.hold_duration
  )
  returning id into v_id;

  insert into public.vc_holds (wallet_id, reservation_id, amount)
  values (v_wallet, v_id, v_variant.vc_price);

  update public.reward_variants set reserved_qty = reserved_qty + 1 where id = p_variant_id;

  insert into public.stock_movements (variant_id, movement, quantity, reservation_id, actor_id)
  values (p_variant_id, 'reservation', 1, v_id, v_actor);

  perform private.record_audit(
    'rewards.reservation.created', 'reward_reservations', v_id, null, null, null,
    jsonb_build_object('vc_price', v_variant.vc_price), p_request_id
  );

  return v_id;
end;
$$;

create function public.agree_to_substitute(p_reservation_id uuid, p_substitute_variant_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reservation public.reward_reservations;
  v_original public.reward_variants;
  v_substitute public.reward_variants;
begin
  select * into v_reservation from public.reward_reservations where id = p_reservation_id for update;

  if v_reservation.id is null or v_reservation.user_id <> (select auth.uid()) then
    raise exception 'Only the member can agree to a substitute' using errcode = '42501';
  end if;

  if v_reservation.status not in ('reserved', 'ready_for_collection') then
    raise exception 'Reservation is %', v_reservation.status;
  end if;

  select * into v_original from public.reward_variants where id = v_reservation.variant_id;
  select * into v_substitute from public.reward_variants where id = p_substitute_variant_id;

  if v_substitute.item_id is distinct from v_original.item_id or v_substitute.status <> 'published' then
    raise exception 'A substitute must be a published variant of the same item';
  end if;

  update public.reward_reservations
  set substitute_variant_id = p_substitute_variant_id, substitute_agreed_at = now()
  where id = p_reservation_id;
end;
$$;

create function public.mark_reservation_ready(p_reservation_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_role(array['rewards_custodian']::public.app_role[]);

  update public.reward_reservations
  set status = 'ready_for_collection', ready_at = now()
  where id = p_reservation_id and status = 'reserved';

  if not found then
    raise exception 'Reservation % is not awaiting preparation', p_reservation_id;
  end if;
end;
$$;

create function public.fulfill_reservation(
  p_reservation_id uuid,
  p_verification_note text,
  p_member_acknowledged boolean
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_role(array['rewards_custodian']::public.app_role[]);
  v_reservation public.reward_reservations;
  v_hold public.vc_holds;
  v_fulfilled_variant uuid;
  v_debit uuid;
begin
  select * into v_reservation from public.reward_reservations where id = p_reservation_id for update;

  if v_reservation.id is null then
    raise exception 'Reservation % not found', p_reservation_id;
  end if;

  if v_reservation.status = 'fulfilled' then
    select debit_transaction_id into v_debit from public.vc_holds where reservation_id = p_reservation_id;
    return v_debit;
  end if;

  if v_reservation.status not in ('reserved', 'ready_for_collection') then
    raise exception 'Reservation is % and cannot be fulfilled', v_reservation.status;
  end if;

  if v_reservation.user_id = v_actor then
    raise exception 'Separation of duties: members cannot fulfil their own reservation' using errcode = '42501';
  end if;

  if not p_member_acknowledged then
    raise exception 'Fulfilment requires the member''s handover acknowledgment';
  end if;

  v_fulfilled_variant := coalesce(v_reservation.substitute_variant_id, v_reservation.variant_id);

  -- Same lock order as reserve_reward: stock rows, then wallet.
  perform 1 from public.reward_variants
  where id in (v_reservation.variant_id, v_fulfilled_variant)
  order by id
  for update;
  perform 1 from public.wallets where id = v_reservation.wallet_id for update;

  select * into v_hold from public.vc_holds where reservation_id = p_reservation_id for update;

  insert into public.vc_transactions (wallet_id, amount, kind, reservation_id, created_by)
  values (v_reservation.wallet_id, -v_reservation.vc_price, 'redemption_debit', p_reservation_id, v_actor)
  returning id into v_debit;

  update public.vc_holds
  set status = 'converted', debit_transaction_id = v_debit, closed_at = now()
  where id = v_hold.id;

  if v_fulfilled_variant = v_reservation.variant_id then
    update public.reward_variants
    set reserved_qty = reserved_qty - 1, fulfilled_qty = fulfilled_qty + 1
    where id = v_reservation.variant_id;
  else
    update public.reward_variants set reserved_qty = reserved_qty - 1 where id = v_reservation.variant_id;
    update public.reward_variants set fulfilled_qty = fulfilled_qty + 1 where id = v_fulfilled_variant;

    insert into public.stock_movements (variant_id, movement, quantity, reservation_id, actor_id)
    values (v_reservation.variant_id, 'reservation_release', 1, p_reservation_id, v_actor);
  end if;

  insert into public.stock_movements (variant_id, movement, quantity, reservation_id, actor_id)
  values (v_fulfilled_variant, 'fulfillment', 1, p_reservation_id, v_actor);

  update public.reward_reservations
  set status = 'fulfilled',
      fulfilled_variant_id = v_fulfilled_variant,
      fulfilled_by = v_actor,
      fulfilled_at = now(),
      member_acknowledged_at = now(),
      verification_note = p_verification_note
  where id = p_reservation_id;

  perform private.record_audit(
    'rewards.reservation.fulfilled', 'reward_reservations', p_reservation_id, null, p_verification_note,
    null, jsonb_build_object('vc_debit', v_reservation.vc_price), v_reservation.request_id
  );

  return v_debit;
end;
$$;

-- Releases the VC hold and the reserved unit together.
create function public.release_reservation(
  p_reservation_id uuid,
  p_outcome public.reservation_status,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_reservation public.reward_reservations;
begin
  if p_outcome not in ('cancelled', 'expired', 'failed') then
    raise exception 'Release outcome must be cancelled, expired or failed';
  end if;

  select * into v_reservation from public.reward_reservations where id = p_reservation_id for update;

  if v_reservation.id is null then
    raise exception 'Reservation % not found', p_reservation_id;
  end if;

  if v_reservation.status not in ('reserved', 'ready_for_collection') then
    raise exception 'Reservation is % and has no active hold', v_reservation.status;
  end if;

  if p_outcome = 'expired' then
    if v_reservation.expires_at > now() then
      raise exception 'Reservation has not expired yet';
    end if;
    if not (auth.role() = 'service_role' or private.has_role(array['rewards_custodian']::public.app_role[])) then
      raise exception 'Not authorized to expire reservations' using errcode = '42501';
    end if;
  elsif p_outcome = 'cancelled' then
    if v_reservation.user_id is distinct from v_actor
       and not private.has_role(array['rewards_custodian']::public.app_role[]) then
      raise exception 'Not authorized to cancel this reservation' using errcode = '42501';
    end if;
  else
    perform private.require_role(array['rewards_custodian']::public.app_role[]);
  end if;

  perform 1 from public.reward_variants where id = v_reservation.variant_id for update;
  perform 1 from public.wallets where id = v_reservation.wallet_id for update;

  update public.vc_holds
  set status = 'released', closed_at = now()
  where reservation_id = p_reservation_id and status = 'active';

  update public.reward_variants set reserved_qty = reserved_qty - 1 where id = v_reservation.variant_id;

  insert into public.stock_movements (variant_id, movement, quantity, reservation_id, actor_id)
  values (v_reservation.variant_id, 'reservation_release', 1, p_reservation_id, v_actor);

  update public.reward_reservations
  set status = p_outcome, closed_at = now(), close_reason = p_reason
  where id = p_reservation_id;

  perform private.record_audit(
    'rewards.reservation.' || p_outcome::text, 'reward_reservations', p_reservation_id, null, p_reason,
    null, '{}'::jsonb, v_reservation.request_id
  );
end;
$$;

create function public.refund_redemption(
  p_reservation_id uuid,
  p_unit_disposition text,
  p_reason text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_role(array['finance_lead']::public.app_role[]);
  v_reservation public.reward_reservations;
  v_debit public.vc_transactions;
  v_refund uuid;
begin
  select * into v_reservation from public.reward_reservations where id = p_reservation_id for update;

  if v_reservation.id is null or v_reservation.status <> 'fulfilled' then
    raise exception 'Only fulfilled redemptions can be refunded';
  end if;

  if v_actor in (v_reservation.user_id, v_reservation.fulfilled_by) then
    raise exception 'Separation of duties: refunds need an independent finance approver' using errcode = '42501';
  end if;

  select * into v_debit from public.vc_transactions
  where reservation_id = p_reservation_id and kind = 'redemption_debit';

  insert into public.vc_transactions (wallet_id, amount, kind, reverses_transaction_id, reason, created_by)
  values (v_debit.wallet_id, -v_debit.amount, 'reversal', v_debit.id, p_reason, v_actor)
  returning id into v_refund;

  if p_unit_disposition = 'returned_to_stock' then
    update public.reward_variants set fulfilled_qty = fulfilled_qty - 1 where id = v_reservation.fulfilled_variant_id;
    insert into public.stock_movements (variant_id, movement, quantity, reservation_id, actor_id)
    values (v_reservation.fulfilled_variant_id, 'return_to_stock', 1, p_reservation_id, v_actor);
  elsif p_unit_disposition = 'quarantined' then
    update public.reward_variants
    set fulfilled_qty = fulfilled_qty - 1, quarantined_qty = quarantined_qty + 1
    where id = v_reservation.fulfilled_variant_id;
    insert into public.stock_movements (variant_id, movement, quantity, reservation_id, actor_id)
    values (v_reservation.fulfilled_variant_id, 'return_to_quarantine', 1, p_reservation_id, v_actor);
  elsif p_unit_disposition <> 'not_recoverable' then
    raise exception 'Unknown unit disposition %', p_unit_disposition;
  end if;

  update public.reward_reservations
  set status = 'refunded', refund_transaction_id = v_refund, unit_disposition = p_unit_disposition,
      refunded_by = v_actor
  where id = p_reservation_id;

  perform private.record_audit(
    'rewards.redemption.refunded', 'reward_reservations', p_reservation_id, null, p_reason,
    null, jsonb_build_object('disposition', p_unit_disposition)
  );

  return v_refund;
end;
$$;

grant execute on function public.reserve_reward(uuid, text) to authenticated;
grant execute on function public.agree_to_substitute(uuid, uuid) to authenticated;
grant execute on function public.mark_reservation_ready(uuid) to authenticated;
grant execute on function public.fulfill_reservation(uuid, text, boolean) to authenticated;
grant execute on function public.release_reservation(uuid, public.reservation_status, text) to authenticated, service_role;
grant execute on function public.refund_redemption(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.wallets enable row level security;
alter table public.contribution_awards enable row level security;
alter table public.contribution_award_shares enable row level security;
alter table public.award_corrections enable row level security;
alter table public.xp_transactions enable row level security;
alter table public.vc_transactions enable row level security;
alter table public.first_merge_bonuses enable row level security;
alter table public.reward_offer_terms enable row level security;
alter table public.reward_items enable row level security;
alter table public.reward_variants enable row level security;
alter table public.inventory_plans enable row level security;
alter table public.inventory_receipts enable row level security;
alter table public.stock_adjustments enable row level security;
alter table public.reward_reservations enable row level security;
alter table public.vc_holds enable row level security;
alter table public.stock_movements enable row level security;

create function private.owns_wallet(p_wallet_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.wallets w where w.id = p_wallet_id and w.user_id = (select auth.uid()));
$$;

create policy "wallets: owners read own"
on public.wallets for select to authenticated
using (user_id = (select auth.uid()));

create policy "wallets: finance reads"
on public.wallets for select to authenticated
using (private.has_role(array['finance_lead']::public.app_role[]));

create policy "xp transactions: owners read own"
on public.xp_transactions for select to authenticated
using (private.owns_wallet(wallet_id));

create policy "xp transactions: finance reads"
on public.xp_transactions for select to authenticated
using (private.has_role(array['finance_lead']::public.app_role[]));

create policy "vc transactions: owners read own"
on public.vc_transactions for select to authenticated
using (private.owns_wallet(wallet_id));

create policy "vc transactions: finance reads"
on public.vc_transactions for select to authenticated
using (private.has_role(array['finance_lead']::public.app_role[]));

create policy "vc holds: owners read own"
on public.vc_holds for select to authenticated
using (private.owns_wallet(wallet_id));

create policy "vc holds: finance and custodians read"
on public.vc_holds for select to authenticated
using (private.has_role(array['finance_lead', 'rewards_custodian']::public.app_role[]));

create function private.is_award_recipient(p_award_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.contribution_award_shares s
    where s.award_id = p_award_id and s.user_id = (select auth.uid())
  );
$$;

create function private.can_staff_award(p_award_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.contribution_awards a
    where a.id = p_award_id and private.can_staff_claim(a.claim_id)
  );
$$;

create policy "awards: recipients read own"
on public.contribution_awards for select to authenticated
using (private.is_award_recipient(id));

create policy "awards: claim staff and finance read"
on public.contribution_awards for select to authenticated
using (private.can_staff_claim(claim_id) or private.has_role(array['finance_lead']::public.app_role[]));

create policy "award shares: recipients read own"
on public.contribution_award_shares for select to authenticated
using (user_id = (select auth.uid()));

create policy "award shares: claim staff and finance read"
on public.contribution_award_shares for select to authenticated
using (private.can_staff_award(award_id) or private.has_role(array['finance_lead']::public.app_role[]));

create policy "award corrections: recipients and staff read"
on public.award_corrections for select to authenticated
using (
  private.is_award_recipient(award_id)
  or private.can_staff_award(award_id)
  or private.has_role(array['finance_lead']::public.app_role[])
);

create policy "first merge bonuses: members read own"
on public.first_merge_bonuses for select to authenticated
using (user_id = (select auth.uid()));

create policy "first merge bonuses: verification and finance read"
on public.first_merge_bonuses for select to authenticated
using (private.holds_any_role(array['verification_lead', 'finance_lead']::public.app_role[]));

create policy "offer terms: members read approved terms"
on public.reward_offer_terms for select to authenticated
using (status = 'approved');

create policy "offer terms: reward staff read all"
on public.reward_offer_terms for select to authenticated
using (private.has_role(array['rewards_custodian', 'finance_lead', 'governance']::public.app_role[]));

create policy "offer terms: custodians draft"
on public.reward_offer_terms for insert to authenticated
with check (
  private.has_role(array['rewards_custodian', 'finance_lead']::public.app_role[])
  and drafted_by = (select auth.uid())
  and status = 'draft'
);

create policy "reward items: members read published items"
on public.reward_items for select to authenticated
using (status = 'published');

create policy "reward items: reward staff manage"
on public.reward_items for all to authenticated
using (private.has_role(array['rewards_custodian', 'finance_lead']::public.app_role[]))
with check (private.has_role(array['rewards_custodian', 'finance_lead']::public.app_role[]));

create policy "reward variants: members read published variants"
on public.reward_variants for select to authenticated
using (
  status = 'published'
  and exists (select 1 from public.reward_items i where i.id = item_id and i.status = 'published')
);

create policy "reward variants: reward staff manage"
on public.reward_variants for all to authenticated
using (private.has_role(array['rewards_custodian', 'finance_lead']::public.app_role[]))
with check (private.has_role(array['rewards_custodian', 'finance_lead']::public.app_role[]));

create policy "inventory plans: reward staff manage"
on public.inventory_plans for all to authenticated
using (private.has_role(array['rewards_custodian', 'finance_lead']::public.app_role[]))
with check (private.has_role(array['rewards_custodian', 'finance_lead']::public.app_role[]));

create policy "inventory receipts: reward staff read"
on public.inventory_receipts for select to authenticated
using (private.has_role(array['rewards_custodian', 'finance_lead']::public.app_role[]));

create policy "inventory receipts: custodians record deliveries"
on public.inventory_receipts for insert to authenticated
with check (
  private.has_role(array['rewards_custodian']::public.app_role[])
  and received_by = (select auth.uid())
  and status = 'pending_check'
);

create policy "stock adjustments: reward staff read"
on public.stock_adjustments for select to authenticated
using (private.has_role(array['rewards_custodian', 'finance_lead']::public.app_role[]));

create policy "stock adjustments: custodians request"
on public.stock_adjustments for insert to authenticated
with check (
  private.has_role(array['rewards_custodian']::public.app_role[])
  and requested_by = (select auth.uid())
  and status = 'pending_check'
);

create policy "stock movements: reward staff read"
on public.stock_movements for select to authenticated
using (private.has_role(array['rewards_custodian', 'finance_lead']::public.app_role[]));

create policy "reservations: members read own"
on public.reward_reservations for select to authenticated
using (user_id = (select auth.uid()));

create policy "reservations: reward staff read"
on public.reward_reservations for select to authenticated
using (private.has_role(array['rewards_custodian', 'finance_lead']::public.app_role[]));

grant execute on all functions in schema private to authenticated, service_role;
