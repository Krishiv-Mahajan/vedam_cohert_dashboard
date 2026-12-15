-- Role Grants Revocation Invariant
-- Ensures that non-revoked role grants (pending_approval, active, rejected) cannot carry
-- revocation metadata (revoked_by, revoked_at, revoke_reason).
--
-- Background:
-- The foundation check constraint `role_grants_revocation_check` enforces:
--   check ((status = 'revoked') = (revoked_by is not null and revoked_at is not null and revoke_reason is not null))
-- Because `(A and B and C)` is false if any component is null, setting `revoked_at IS NOT NULL`
-- while leaving `revoked_by IS NULL` resulted in `false = false`, allowing non-revoked rows
-- to carry a non-null `revoked_at`.
--
-- This constraint guarantees the database-level invariant:
-- If status <> 'revoked', then revoked_by, revoked_at, and revoke_reason MUST ALL BE NULL.
-- Combined with `role_grants_revocation_check`, this guarantees that status = 'revoked'
-- if and only if all three revocation fields are non-null.

alter table public.role_grants
  add constraint role_grants_non_revoked_clean_check
  check (status = 'revoked' or (revoked_by is null and revoked_at is null and revoke_reason is null));
