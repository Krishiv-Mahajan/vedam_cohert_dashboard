# PR4 local review — 2 December 2026

## Complete review follow-up audit — 8 December 2026

This section supersedes historical readiness/counts below. PR4 #35 remains open.
Commits `7402f9f` and `7923a73` contain the earlier published review fixes. The
8 December follow-ups described here are included in this review-fix commit.
No PR5/PR6 worktree or remote branch was changed.

### Every review-driven change

1. Queue receipt links preserve `state` and `before`, including closed/overdue
   views and links without a cursor (`7402f9f`).
2. Missing fulfillment records return mapped `P4001`; verification notes and
   audit reasons are trimmed (`7402f9f`, new corrective migration).
3. Manage-page login fallback preserves a validated reservation and options
   cursor (`7402f9f`). This alone did not fix the upstream proxy; see item 6.
4. Handover binds the form's verified variant to the effective option under the
   reservation lock (`7923a73`). Missing/stale IDs fail closed with `P4005`;
   refresh resets acknowledgment/note; matching retries retain the original debit.
5. Latest substitute consent is versioned under the same reservation lock. The
   form submits its displayed version; an immediate same-transition retry is
   idempotent, while A → B → retry A and stale ABA requests return `P4006`.
   Refresh resets the exact choice and acknowledgment. Forged/missing versions,
   peers and terminal/expired requests remain denied. Deadline is rechecked after
   stock-lock waits, an additional edge case identified during this audit.
6. The actual Identity proxy now preserves validated context for the two PR4
   routes: reservation, selected receipt, queue state and relevant cursor. It
   discards duplicate/unknown/malformed parameters and removes original query
   parameters from the outer login URL. Other protected return targets retain
   their pathname behavior. This is the only shared Identity touch point,
   addressing Krishiv's explicit proxy finding; his review is still required.
7. When member RLS hides the retired original, an owner-only RPC resolves its
   item ID. Eligible sibling reads still use catalogue RLS, status filtering and
   keyset pagination. It exposes no retired variant metadata or peer item ID.
   A failed lookup is sanitized and cannot lead to an unscoped catalogue read.
8. The migration dependency chain is documented here and in the new migration.
   Earlier applied migrations are unchanged; do not squash/reorder/cherry-pick
   corrective migrations independently from their prerequisites/application.

The automated review's verified-variant comment describes the intended existing
behavior; no second workaround is necessary. Staff-only member UUID display stays
on the guarded custodian desk for member verification; member views strip peer
identifiers. No security boundary was broadened to silence those observations.

### Migration and deployment contract

Apply in timestamp order: `20261202120010` → `20261204145304` →
`20261205061756` → `20261208062124_f19_consent_version_and_owned_item.sql`.
Fulfillment uses four arguments including verified variant. Substitution now uses
three arguments including expected consent version; omitted versions default NULL
and fail closed. The obsolete two-argument overload is removed. The new item
lookup grants authenticated execution only and checks `auth.uid()` ownership.
PUBLIC/anon execution is revoked; fixed search paths and database authorization
remain in place. Public types were compared with isolated local generation;
the item lookup explicitly models its legitimate null result for unavailable IDs.
Deploy schema before the matching application; older consent forms must refresh.
PR5 and local PR6 will need this change propagated and retested separately.

### Fresh verification

- **50** lifecycle application/Auth/API tests passed; **103** earlier wallet,
  catalogue and reservation regressions passed (39/38/26).
- **281** assertions across eight relevant DB suites passed, including **95**
  lifecycle/review edge assertions (71 existing + 24 new).
- **6** real concurrent PostgreSQL cases passed: duplicate fulfillment;
  cancel versus fulfill; substitute fulfillment versus new reservation; stale
  handover waiting for consent; competing consent from one version; expiry while
  consent waits for stock locks. Races use a disposable schema-only database.
- **6** Chromium control scenarios passed, covering pending/retry semantics,
  stale verified variants, explicit selection, stale consent refresh/reset,
  expiry and suppressed unsafe operations. Browser adapters now validate the real
  command schema before returning a controlled result.
- **8** actual Next.js proxy redirects passed: four valid receipt/filter/cursor
  destinations and four malformed/injected/duplicate query cases.
- `npm run check`, production build, isolated clean migration reset and local
  database security advisor passed (advisor: no findings).
- Full clean DB run: **27 files / 660 executed assertions**, FAIL only in the
  same seven baseline fixture files: 15 F29, 16/17/18 F04, 19 F03, 20 F02, 21 F08.
  No failing suite was skipped or weakened.
- Credential scan: 528 committable paths, zero real credential findings; actual
  local secrets absent from browser assets. `.env.local` ignored/untracked, 0600.
  The existing administration test's private-key header is a deliberate rejection
  fixture, not a key. Dependencies and lockfile unchanged.

Reproduce browser/proxy checks with the existing external tooling and local server:

```bash
FULFILLMENT_BROWSER_TOOLS=/tmp/vedam-pr2-review-tools node src/features/rewards/__tests__/run-fulfillment-browser.mjs
PR4_APP_URL=http://127.0.0.1:3004 node src/features/rewards/__tests__/run-fulfillment-proxy.mjs
```

These are tested boundaries, not a guarantee that every possible edge case is
exhausted. Full Google OAuth acceptance remains pending development credentials
as previously agreed; proxy redirects were tested against the running application.
Inherited dependency advisories remain outside this scoped fix. Repository rules
require another developer's approval before merge; further review cannot be waived.

Draft publication authorized on 4 December 2026. Contribution sequence label:
`PR4`; title prefix: `[PR4]`. The GitHub PR number is a separate identifier.

## Review follow-up — 4 December 2026

Addresses Krishiv's review on PR4 #35:

- Queue receipt links retain the active open/overdue/closed state and the current
  `before` cursor. Regression tests exercise all three states and an absent cursor.
- Missing `fulfill_reservation` records now return sanitized `P4001`. Stored
  verification notes and their audit reasons both use `btrim`.
- The manage-page login fallback preserves the validated reservation ID and
  substitution cursor in an encoded local `returnTo`. Unvalidated inputs cannot
  supply a return target. This is the page fallback; shared Identity proxy/OAuth
  navigation remains outside this module and full Google acceptance is pending.
- The correction is in new migration
  `20261204145304_f19_fulfillment_review_fixes.sql`. The already-applied original
  migration is unchanged. Only the fulfillment body changes; its public ABI,
  grants, role checks, lock order, retry/debit and stock semantics are preserved.
  Public types were regenerated for comparison; no ABI/type changes are needed.

Fresh verification: **44** lifecycle application/real Auth/API tests; **59**
PR4 pgTAP checks; **245** assertions across the seven relevant DB files;
**103** wallet/catalogue/reservation regressions; **3** concurrency cases against
an isolated database containing this correction; **4** Chromium control cases;
`npm run check`; production build; security advisor (**no findings**).

A separate local Supabase PostgreSQL project on port **55422** was initialized
from this branch's migrations, then reset cleanly with `supabase db reset`.
No PR5 migrations or user data were copied. Clean reset **passed**. The full
post-reset DB suite executed **26 files / 624 assertions** and reproduced only
the same seven pre-existing fixture failures (15 F29; 16/17/18 F04; 19 F03; 20 F02;
21 F08). Every other file, including the updated lifecycle suite, passed.
No repository GitHub Actions workflow is configured; these are actual local
checks, not a claim of green hosted CI. The shared stack and PR5 worktree were
not reset or changed. The isolated stack/volumes are removed after verification.

For isolated race verification the runner accepts `PR4_DATABASE_CONTAINER`;
without it the existing local container default is retained. Secret review and
final diff checks run before publishing this follow-up. Existing full-app Google
acceptance and dependency advisory limitations still apply. Historical evidence
below describes the original build, not the current dependency status.

## Publication base update — 4 December 2026

PR3 #28 is now merged. This branch has been fast-forwarded to the module head
`43fc52e`, and only the preserved PR4 delta was reapplied. The restored source tree
was verified byte-for-byte against its pre-sync Git snapshot. No PR3 implementation
is included as new work in this PR. Earlier pending-dependency/local-only notes
below are historical and superseded by this update. The prerequisite is satisfied;
no "merge PR3 first" blocker is needed in the draft description.

## Revalidation after PR3 scope update — 4 December 2026

Compared updated PR3 `cf1dc34` with original prerequisite `a04b086`: only Git
history/documentation changed; application/database code is identical. Brought
PR3's revised scope notes into this worktree while preserving PR4's own entries.
`git diff cf1dc34` now isolates PR4 implementation and documentation without
reverting PR3's updated review notes. No PR4 implementation changes were needed.

Fresh validation passed: PR4 **38**, PR3 **26**, PR2 **38** and PR1 **39**
feature/Auth/API tests; **242** relevant database assertions; **3** concurrency
scenarios; **4** browser-control scenarios; check/build; secret scan (523 paths,
zero findings); local database security advisor (no issues). Full DB suite remains
**FAIL** only in the same seven baseline fixture files, with 26 files / 621
executed assertions. Temporary Auth users/test databases were cleaned up.

**Readiness:** implementation passes local validation, but PR3 remains open with
reviewer re-approval pending. Wait for PR3 to merge, synchronize this worktree with
the merged module base and confirm a PR4-only diff before raising a standalone
PR4. Opening against the current module now would repeat the PR3 scope problem
by including its unmerged prerequisite. Full authenticated Google/browser
acceptance and previously documented baseline/advisory limits still apply.
No commit, push, hosted migration or PR creation occurred during this recheck.

## Branch and dependency

Worktree: `vedam-fulfillment-pr4`; branch: `feat/f19-fulfillment-lifecycle`.
Created from `origin/module/wallets-rewards` at `fad0dab` (PR2 merged).
PR3 #28 is now at `cf1dc34`, after its scope synchronization with the module.
Its application/database code is unchanged from `a04b086`; the local dependency
notes have been updated to match `cf1dc34`. PR3 remains open with reviewer
re-approval pending. Its original incremental patch was applied as local
working-tree content without a merge/cherry-pick commit.
New files use intent-to-add entries so they are visible in local review diffs.
No file content has been staged for commit.

To inspect PR4 separately from its pending PR3 dependency:

```bash
git diff cf1dc34 --stat
git diff cf1dc34
```

Before publishing, reconcile PR3's actual merged result and retain only PR4's
incremental changes. Do not blindly commit the combined working tree against an
unmerged module base. The PR3 worktree/branch and remote PRs were not modified.

## Implemented behavior

- `/rewards/fulfillment`: global custodian queue for open holds, past-deadline
  holds and recorded outcomes, with selected receipts and keyset pagination.
- `/rewards/reservations/manage`: own-scoped cancellation and exact substitution
  agreement, paginated published same-item choices, recorded terms and hold state.
- Ready-for-collection recording; independent physical verification and explicit
  member acknowledgment before final debit; staff failed-handover recovery;
  member/custodian cancellation; custodian expiry after the recorded deadline.
- A substitute never defaults to the first option and requires the owner's
  explicit agreement. It retains the reservation's original VC price. The
  original unit/VC stay held; agreement alone does not reserve another unit.
  Replacement availability is rechecked at handover, with no automatic fallback.
- Actual ready/consent/acknowledgment timestamps, current readable option labels/SKUs, and stored option/debit references are
  shown alongside the original receipt. Unknown/mismatched holds expose no
  mutation controls. A passed deadline never implies a released hold.

The permission gate intentionally matches the existing global `rewards_custodian`
RPC requirement. Finance, governance, platform administration and cohort/track
custodian grants alone do not permit this operations desk. A custodian who is
also the reserving member cannot fulfill that request. Member routes stay
owner-filtered even when staff RLS grants broader reads.

## Database hardening

`20261202120010_f19_fulfillment_lifecycle_hardening.sql` replaces the existing
module-owned RPC bodies and explicit command grants. No applied migration was
edited; no public signature or new table was introduced. Local stack: 44
migrations. Other worktrees share this local stack; no hosted deployment/reset.

- Ready/fulfillment/release/agreement retries preserve existing results and do
  not duplicate debit, movement or audit events. Release retries retain the
  original closure reason; agreement events preserve consent history.
- FALSE or NULL acknowledgment, blank verification notes, custodian self-handover
  and expired handovers are denied. Fulfillment rechecks deadline after resource
  locking and requires an active hold matching the reserved VC price.
- Replacement must still be a published same-item option with available stock
  under locks. An unavailable substitute leaves the original hold untouched.
- Releases validate their outcome, reason, authority and active hold, then release
  stock/VC together. Terminal transitions cannot be rewritten as another outcome.
- PUBLIC/anonymous execution is explicitly revoked on all four commands. Current
  custodian/owner checks derive identity from Auth, not user-editable metadata.
  Existing service-role expiry compatibility is retained; app code uses session
  clients and no service-role mutation client.

Server actions reject forged actors, wallet/price/role fields and absent consent,
recheck permissions and ownership, use only canonical RPCs and return sanitized
errors. Logs record fixed operations and validated codes. An unverified/missing
handover debit reference is an uncertain outcome requiring a receipt refresh.
Public type generation was verified: only pending PR3's existing ABI is needed;
unrelated generated nullable-RPC changes were excluded. Dependencies unchanged.

## Executed validation

| Check                                                     | Result                                                                                                          |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| PR4 query/render/real Auth and direct Data API boundaries | 38 passed                                                                                                       |
| Existing PR3 / PR2 / PR1 feature regressions              | 26 / 38 / 39 passed                                                                                             |
| Seven relevant pgTAP suites                               | 242 passed, including 56 lifecycle checks                                                                       |
| Real concurrent PostgreSQL sessions                       | 3 passed: duplicate fulfillment, cancellation versus handover, substitute versus new reservation                |
| Isolated real Chromium controls                           | 4 passed: verified handover/pending/retry, explicit option agreement, manual expiry, suppressed unsafe controls |
| `npm run check`                                           | Passed                                                                                                          |
| `npm run build`                                           | Passed                                                                                                          |
| Local database security advisor                           | No findings                                                                                                     |
| Full database run                                         | FAIL: same seven baseline fixture files; 26 files / 621 executed assertions                                     |

Secret review found zero findings across 523 committable paths. The actual local
service-role value was absent from committable files and browser assets.
`.env.local` remains ignored/untracked with mode `0600`. Local dev server:
`http://127.0.0.1:3004`; login returns 200, and both new private routes return
307 redirects to login for anonymous requests.

Database fixtures roll back. Race tests restore schema only (no user data) to a
disposable local database, preserve original object owners and drop it in
`finally`. Temporary Auth users are signed out/deleted. Post-test checks found
zero Auth users and zero `pr4_test_*` databases.

Browser tests run actual controls with controlled command/router adapters; real
Auth/API denials and real SQL authorization/races are tested separately. This is
not a claim of complete authenticated end-to-end app acceptance.

## Remaining boundaries

PR3 must settle/merge before publication. The seven owner-managed fixture errors,
inherited dependency advisories and full authenticated Google/browser acceptance
remain open. No failing suite was removed or weakened.

Expiry is manual here. No cron, shared worker or integration contract was added;
automatic expiry requires the existing team scheduling coordination. Cancellation
uses the canonical active/unfulfilled reservation command. Approved collection,
cancellation and exchange text remains visible; no arbitrary cutoff is inferred
from free text or hard-coded as programme policy.

## Reproduce

With local Supabase running and `.env.local` configured privately:

```bash
npm ci
supabase migration up
RUN_LOCAL_FULFILLMENT_TESTS=1 node --env-file=.env.local src/features/rewards/__tests__/run-fulfillment-tests.mjs
python3 src/features/rewards/__tests__/run-fulfillment-concurrency.py
supabase test db supabase/tests/database/02_contributions_wallets_rewards.test.sql supabase/tests/database/03_security_hardening.test.sql supabase/tests/database/08_f33_import_pipeline.test.sql supabase/tests/database/12_f37_future_benefits_activation.test.sql supabase/tests/database/22_f18_catalogue_read_scope.test.sql supabase/tests/database/23_f19_reservation_confirmation.test.sql supabase/tests/database/24_f19_fulfillment_lifecycle.test.sql
npm run check
npm run build
```

Optional browser tooling (`playwright` + `esbuild`, including the matching Chromium
headless shell) stays outside the repository:

```bash
FULFILLMENT_BROWSER_TOOLS=/path/to/external/tools node src/features/rewards/__tests__/run-fulfillment-browser.mjs
```
