# PR3 local review — 2 December 2026

## Review scope update — 4 December 2026

PR2 #27 is merged. PR3 now incorporates the current `module/wallets-rewards`
head `fad0dab`, addressing the review request to separate F18 catalogue/security
work from this reservation change. History is preserved through a normal merge;
no rebase or force-push is used. No application or database code changed during
this scope correction.

## Branch and scope

Worktree: `vedam-reservations-pr3`, branch `feat/f19-reservation-flow`.
Initially created from module head `b8cefb4` with PR2 `bc0899a` as a temporary
dependency; now synchronized with the module branch containing merged PR2.
The PR's comparison is against that module base and should include only the
F19 reservation implementation and its documentation. The validation evidence
below records the original local feature checks; scope-update check/build are
recorded in the implementation log.

Planned PR3 covers member confirmation and request/history screens. Staff
handover/final debit, cancellation/release and substitution belong to PR4.

- Exact option, price and approved terms review at `/rewards/reserve`.
- Explicit required consent; stock/VC prechecks and atomic command validation.
- Durable request UUID in the URL survives reload/lost responses. Existing own
  requests recover their receipt even after stock is exhausted or an item changes.
- Same request/actor/variant/snapshot returns the same receipt; mismatched intent
  fails. Changed review details remount the form, resetting consent and results.
- `/rewards/reservations` reads only the session user's paginated history and
  selected receipt/request. Actual recorded holds and the original terms snapshot
  are shown. Unknown data stays unknown. A passed deadline never releases a hold
  in the UI. No current terms are substituted for an unreadable snapshot.

## Security and transaction boundary

New migration `20261201184621_f19_reservation_confirmation.sql` was applied only
to local Supabase. No applied migration was rewritten or hosted database accessed.
The shared local stack is now at 43 migrations; other worktrees use this stack.

`public.reserve_reward_confirmed` is SECURITY INVOKER. Its narrowly granted private
SECURITY DEFINER helper requires `auth.uid()`, validates inputs, serializes request
IDs with a transaction advisory lock, compares an owned existing receipt's intent,
locks current variant/item/approved terms and verifies the complete displayed
snapshot. D05 remains fail-closed. It calls existing `reserve_reward`, retaining
membership/D12, available VC, stock, holds and audit behavior. No direct app writes,
new grant rules, policy defaults or broad private-function privileges were added.
Anonymous/PUBLIC execution is revoked explicitly.

Server validation rejects extra actor/wallet/price fields and missing consent.
Session/capability checks protect reads/actions; ownership filters remain explicit
alongside RLS. Responses and diagnostics exclude raw database messages, SQL,
account IDs, credentials and query values. Price and balance numbers are bounded.
Public types were regenerated; unrelated nullable-RPC drift was excluded.

## Executed validation

| Check                                                       | Result                                                                                                                                  |
| ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| PR3 query/render/real local Auth tests                      | 26 passed                                                                                                                               |
| Existing catalogue/import tests                             | 38 passed                                                                                                                               |
| Existing wallet tests                                       | 39 passed                                                                                                                               |
| Wallet/rewards, security, F33, F37, catalogue and PR3 pgTAP | 186 passed, including 26 new confirmation assertions                                                                                    |
| True concurrent PostgreSQL sessions                         | One last-unit winner; same receipt after lost response; one receipt/hold/movement for concurrent same-ID retries; no VC debit/XP change |
| Isolated real Chromium form scenarios                       | 2 passed: consent/pending/retry/receipt and changed-terms consent reset                                                                 |
| `npm run check`                                             | Passed                                                                                                                                  |
| `npm run build`                                             | Passed                                                                                                                                  |
| Local database security advisor                             | No issues                                                                                                                               |
| Full database suite                                         | FAIL: same 7 existing fixture files; 25 files / 565 executed assertions                                                                 |

The secret scan found zero findings across 501 committable paths. The actual
local service-role value was absent from committable files and browser assets.
Local smoke checks returned login HTTP 200 and HTTP 307 login redirects for both
new routes when anonymous.

SQL tests use transaction-scoped approved policy/award/membership fixtures and
roll back. The concurrency runner creates a schema-only disposable database inside
the local Docker cluster, copies no user data, retains object owners and drops it
in `finally`. Post-test verification found zero temporary databases and zero Auth
users. The shared database was not reset. `.env.local` is ignored/untracked with mode
`0600`. The local dev server runs at `http://127.0.0.1:3003`.

The browser harness runs the actual form in isolation with controlled command and
router adapters. It does not verify full authenticated app navigation or replace
Google OAuth acceptance. Google credentials remain deferred. Existing dependency
advisories and the seven owner-managed fixture failures remain unresolved.

## Reproduction

From this worktree with the existing local Supabase stack running:

```bash
npm ci
supabase migration up
RUN_LOCAL_RESERVATION_TESTS=1 node --env-file=.env.local src/features/rewards/__tests__/run-reservation-tests.mjs
python3 src/features/rewards/__tests__/run-reservation-concurrency.py
supabase test db supabase/tests/database/02_contributions_wallets_rewards.test.sql supabase/tests/database/03_security_hardening.test.sql supabase/tests/database/08_f33_import_pipeline.test.sql supabase/tests/database/12_f37_future_benefits_activation.test.sql supabase/tests/database/22_f18_catalogue_read_scope.test.sql supabase/tests/database/23_f19_reservation_confirmation.test.sql
npm run check
npm run build
```

For browser component checks, install optional `playwright` and `esbuild` outside
the repository and install that Playwright version's Chromium headless shell:

```bash
RESERVATION_BROWSER_TOOLS=/path/to/external/tools node src/features/rewards/__tests__/run-reservation-form-browser.mjs
```

No runtime/test dependency or lockfile changes were introduced. Do not publish
local credentials, dump files or test logs with this work.
