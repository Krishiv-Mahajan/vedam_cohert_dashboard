# PR5 — F20 merchandise inventory receiving (local review)

**Ready-for-review preparation — 9 December 2026. Contribution PR5 #36.**

Branch `feat/f20-inventory-receiving`, target `module/wallets-rewards`.
PR4 #35 merged as `425a803` on 9 December. Its merged files match `5742016`.
Merged the actual module head normally; PR5 now has a standalone inventory diff.
The PR5-only inventory proxy extension and test cases are intentional.

Audited every PR4 review: queue filters/cursors; P4001 and note trimming; verified
handover and reconfirmation; stale A → B → retry A/ABA consent; actual proxy
return context; retired-original substitution; migration ordering; and staff-only
member reference privacy. All implementations remain present with regression
coverage. No additional code fix was required. Removed stale prerequisite notes
from the current PR description. Earlier sections below are historical.

Fresh checks: 18 inventory + 50 lifecycle + 103 earlier application/Auth tests;
348 DB assertions across nine relevant suites; 10 real concurrency scenarios;
8 browser scenarios; 30 actual proxy redirects; check/build; isolated clean reset;
security advisor (no findings); secret scan (552 paths, zero real findings).
Full DB: same seven baseline fixture failures, 28 files/727 executed assertions.
No test was skipped or weakened. Actual local secrets are absent from browser
assets; env ignored/untracked, 0600. Dependencies unchanged.

Ready for another developer's review, with known baseline fixture failures,
inherited dependency advisories and deferred full Google OAuth acceptance
explicitly disclosed. Targeted edge cases pass; this is not a guarantee of
exhaustive coverage or permission to merge without approval. PR6 is unchanged.

## PR5 reviewer follow-up — 11 December 2026

- Merchandise terms rollover is an explicit, audited item action. It requires
  the reviewed superseded source and an approved destination under locks.
  Existing reservations keep their snapshots and active holds. Once rolled over,
  another independently received size can publish. New reservations use the
  replacement terms.
- Publication binds the rendered VC price to the locked variant. A different
  price returns P5004 and requires refresh and confirmation. The old two-argument
  RPC is removed. Direct Data API writes cannot bypass publication or rollover.
- Manual proposals are append-only, including their request IDs. Rewards staff
  retain scoped reads and create proposals through the command. F33 retains its
  existing import upsert. Concurrent retries create one proposal.
- Draft and record routes preserve validated SKU, receipt and movement cursors
  through sign-in, request-ID redirects, refresh and saves. The list cursor
  survives a new variant selection. History cursors reset when their SKU changes.

The follow-up is in new migration
`20261211141200_f20_inventory_review_followups.sql`. Apply it before serving the
updated publication form. Earlier applied migrations are unchanged. The public
TypeScript signatures were compared against types generated from the clean stack.

Local verification:

- 173 application/Auth tests, 379 relevant DB assertions including 98 PR5
  assertions, and 12 real PostgreSQL concurrency scenarios passed.
- Eight browser control scenarios, four live authenticated workspace → form →
  refresh → save → return journeys, and 30 live proxy redirects passed.
- Check, production build, clean migration reset and security advisor passed.
  A scan found no local credentials in committable files or built JS.
- Full DB suite: 28 files and 758 executed assertions. The same seven existing
  fixture files failed. Google OAuth remains pending. Live browser tests use
  local password sessions and invoke the actual server actions.

The live navigation runner is
`src/features/rewards/__tests__/run-inventory-navigation-browser.mjs`.
Set `INVENTORY_BROWSER_TOOLS` to an external Playwright installation and
`PR5_NAV_SUPABASE_WORKDIR` to a disposable Supabase workdir with project ID
`vedam_pr5_review` and API port 56321. Start the local database, Auth and Data
API there and build Next.js against its loopback URL and local anon key before
running the script. It starts the built app on port 3015. Stop or reset the
disposable project after the run to remove the synthetic data.

## Latest PR4 compatibility and edge-case audit — 8 December 2026

Merged PR4 `5742016` normally, preserving published history. Its consent-version
lock/replay guard, stock-lock deadline recheck, owned retired-item resolution,
verified handover and actual proxy fixes are inherited. Earlier PR5 migrations
remain unchanged; no new PR5 migration or inventory API contract is needed.

The same proxy issue affected all three inventory routes. Extended the existing
validated reward return-target helper for workspace, draft and record schemas.
It preserves list/SKU/history cursors, item/variant, delivery/plan kind and durable
request UUIDs through sign-in. Duplicate/unknown/malformed values and external
target injection are discarded. Existing role/ownership checks remain in place.
The actual proxy regression runner defaults to PR5's port 3005 and checks 30
redirect cases. Inventory browser command adapters now validate the real schema.

Added five SQL assertions to the received-stock → handover workflow: owned-item
resolution, legacy missing-version rejection, explicit version-bound consent,
immediate retry, and exactly one version advance. Existing independent receipt
checking, actor-bound request retries, immutable competing outcomes, overflow,
quarantine, one-time stock issue/debit and unchanged XP assertions still pass.
Inherited PR4 tests cover stale A → B → retry A/ABA, retired-original substitution,
peer denial, reconfirmation and expiry while waiting for stock locks.

Fresh checks passed:

- **18** PR5 and **50** PR4 app/Auth tests, plus **103** earlier regressions.
- **348** assertions across nine relevant DB suites, including **67** PR5 and
  **95** PR4 lifecycle/review assertions.
- **10** concurrency scenarios (4 inventory + 6 lifecycle), **8** browser scenarios
  (2 inventory + 6 lifecycle), and **30** actual proxy redirect checks.
- `npm run check`, production build, isolated clean migration reset and database
  security advisor (no issues). No shared stack reset or hosted schema change.
- Full clean DB suite: **28 files / 727 executed assertions**; only the same seven
  baseline fixture files fail (15 F29, 16/17/18 F04, 19 F03, 20 F02, 21 F08).
- No real credentials found in committable files or actual local secrets in
  browser assets; env remains ignored/untracked, mode 0600. Dependencies unchanged.

The isolated database/volumes and concurrency fixtures were cleaned up. PR4 and
local PR6 worktrees were not modified. Keep PR5 draft and merge PR4 #35 first;
then synchronize with the actual merged base and obtain another developer's
approval. Google OAuth acceptance and inherited advisories remain pending.
Historical sections below record earlier verification and are superseded here.

## Verified-variant compatibility — 5 December 2026

Merged PR4 fix `7923a73` without rebasing or force-pushing published history.
The inherited handover form/action now sends its rendered verified variant ID;
the RPC compares it under the reservation lock and rejects missing or changed
IDs with P4005 before settlement. Refresh requires renewed verification and
acknowledgment; matching committed retries return the original debit.

PR5's receiving-to-handover test now explicitly passes the checked SKU's variant
ID on both initial handover and retry. Three added assertions reject omitted or
incorrect verified IDs and confirm that the VC hold remains active after those
rejections. Successful handover still issues one unit, debits once, preserves
quarantine and leaves XP unchanged. No inventory-domain behavior, PR5 migration,
authorization boundary or dependency changed in this compatibility update.

## Synchronization with PR4 review — 4 December 2026

- Preserved reviewed PR4 queue state/cursors, sanitized P4001 errors and normalized
  handover/audit notes without changing PR4 files on this branch.
- Applied the same navigation correction to inventory: opening a SKU preserves
  the list page; selecting another SKU clears only that SKU's receipt/movement
  cursors. First-page links clear only the relevant cursor. Successful saves
  return to the selected SKU without discarding its current page.
- Inventory page-level login fallbacks retain validated draft/record request IDs,
  item/variant selections and pagination in an encoded local return target.
  Shared Identity proxy/OAuth navigation is outside this module; complete Google
  acceptance remains pending. Malformed cursors, duplicate query values and
  supplied external return targets are rejected.
- Added `20261204153048_f20_inventory_receipt_note_normalization.sql`, making the
  checker audit reason identical to the trimmed stored check note. Previously
  applied PR5 migrations remain byte-for-byte intact. Existing missing-record
  P5001 handling, independent checking, ACLs and stock/ledger semantics remain.
- Added an actual SQL workflow from PR5 draft/proposal/delivery/check/publication
  through member reservation and PR4 ready/acknowledged handover/retry. It proves
  one physical issue, one final debit, preserved quarantine and unchanged XP.

## Requirements and implementation

Sources: Feature Book F20, the contribution plan, TEAM_DEVELOPMENT ownership,
GIT_WORKFLOW, DATABASE_GUIDE and API_CONVENTIONS. This belongs to Anuruddha's
Module 6. No Identity/admin implementation or new dependencies are introduced.

- Merchandise item/size drafts and optional positive VC prices. Unknown price
  remains null; draft creation atomically creates item and first SKU.
- Separate append-only planning proposals with quantities, optional unit cost
  and notes. Proposals never credit received or available stock.
- Delivery/QC records with delivered, accepted, damaged and unaccepted counts.
  Accepted plus damaged cannot exceed delivered; inspection notes are required.
  Pending deliveries add no stock.
- Reuse `confirm_inventory_receipt`: a different current global rewards
  custodian explicitly confirms or rejects the inspection. Finance alone cannot
  receive/check. Confirmed accepted units become available; damaged units count
  as received and quarantined; unaccepted remainder and rejected receipts add
  no stock. NULL decisions, conflicting retries and counter overflow fail closed.
- Price/publish only eligible physical variants against existing approved terms,
  resolved D05 and independently checked accepted stock. Other sizes stay draft.
  Existing published terms/price cannot silently change through these commands.
- Stock counters per variant, complete item-wide totals, paginated SKU/receipt/
  movement history and latest 20 planning records. Movement IDs and bigint totals
  travel as text to preserve precision. Available equals received minus reserved,
  fulfilled and quarantined quantities.

Routes: `/rewards/inventory`, `/rewards/inventory/draft`, and
`/rewards/inventory/record`. Draft/proposal/delivery forms obtain durable UUIDs
in their URLs. Retrying the same actor and intent recovers the existing record;
reusing the ID with changed details is rejected. Forms retain input following
interrupted responses, disable submission while pending/saved, and require an
explicit independent decision and consent. Changed review records reset consent.

Count corrections, reconciliation and quarantine-release/adjustment workflows
belong to PR6. Existing F37 provider workflows and policy drafting are untouched.

## Authorization and database changes

Three PR5 local migrations:

- `20261204102548_f20_inventory_receiving.sql`: narrow authenticated command
  wrappers and guarded private helpers; canonical checker retry/overflow hardening.
- `20261204103520_f20_inventory_item_totals.sql`: read-only SECURITY INVOKER
  aggregate under caller RLS and an explicit global inventory capability check.
- `20261204153048_f20_inventory_receipt_note_normalization.sql`: keeps checker
  audit notes normalized exactly like the stored receipt notes.

Draft/plan/price/publish/read require a current global rewards custodian or
finance lead. Delivery/check require a global rewards custodian. Scoped grants,
admin/governance role names and UI visibility do not grant these capabilities.
All actors derive from verified Auth and `auth.uid()`. Unknown input fields are
rejected. Commands use the cookie-session client, never the service-role client.
Public command wrappers are SECURITY INVOKER with individually granted private
helpers; no blanket private grants or RLS relaxation. The existing checker stays
SECURITY DEFINER with a capability check. Logs contain only operation and fixed
error classification, never raw database messages, identities or inspection notes.

The shared local stack already contained PR4's original migration and PR5's
first two migrations. On synchronization, applied only the reviewed PR4
correction and new PR5 note-normalization migration. Local history now matches
this worktree (49 migrations), including the latest PR4 verified-variant migration. No history repair, shared reset or hosted operation.
The new normalization was tested transactionally before application. Generated
public types were regenerated for comparison; the follow-ups change no RPC ABI.
Only PR5 contracts remain in the types diff; unrelated nullable contracts persist.

A separate local Supabase PostgreSQL project on port 55522 was initialized and
reset from the combined PR4/PR5 migration files. This clean reset passed and
included no copied source user data. Full pgTAP and race verification ran against
this isolated stack, which is removed with its volumes afterward. Shared local
Supabase and the independent PR4 worktree/remote PR remain intact.

## Validation

- `npm run check` and production build: pass (final verification recorded below).
- PR5 application tests: 18 passed, including real local Auth rejection and
  direct RPC/RLS denial for a genuine unprivileged account. The temporary Auth
  account was deleted. No application session/grants were fabricated.
- PR5 pgTAP: 62 assertions pass (133 together with PR4’s 71). Includes proposals versus stock, actor-bound
  retries, independent checking, quarantine, rejection, atomic failures,
  publication, item totals, revoked authority, overflow rollback, trimmed audits
  and the complete receiving-to-handover integration.
- Four real concurrent-session scenarios pass in a disposable schema-only local
  database: duplicate drafts, duplicate deliveries, duplicate checks, and
  competing confirm/reject decisions. One outcome, stock update and audit event;
  the temporary database is dropped in `finally`. No source user data copied.
- Two isolated Chromium form scenarios pass: explicit decision/consent, pending
  and saved disabling, same-intent retry, and reset after changed review. Router
  and command adapters are test doubles; these are component tests.
- Existing real local fulfillment/wallet/catalogue/reservation suites:
  46 + 39 + 38 + 26 passed. PR4’s four database races and five Chromium
  control scenarios also pass on the combined base.
- Anonymous requests to all three new routes redirect to login (307).
- Full DB suite after isolated clean reset: 27 files / 698 executed assertions; FAIL in the same seven
  existing fixture files: 15 F29; 16/17/18 F04; 19 F03; 20 F02; 21 F08. All other
  files, including PR5 and existing security/rewards tests, pass. This is not a
  claim of a green repository-wide DB suite.
- Database lint: no new SQL errors; two PR5 unused `v_actor` variable warnings
  (initializers enforce role checks). Existing warnings remain, and existing
  `update_cohort_track_capacity` calls a nonexistent `private.record_audit`
  signature (42883). This is outside Module 6.
- Pattern scan of committable files and exact local service-key comparison:
  no real secrets found; one header-only security-test fixture was reviewed.
  Actual service key is absent from browser assets. `.env.local` is ignored,
  untracked and mode `0600`. No package/lock changes. Remote publication is authorized only for this draft;
  database changes remain local.

Google OAuth full-app staff acceptance remains pending development credentials,
as previously agreed. Real database role tests and component browser checks do
not replace that acceptance. The last recorded `npm audit` reports 11 affected package entries (one critical, ten moderate), arising from four advisories in cross-spawn and minimatch. These are inherited by the unchanged lockfile and are not fixed here.
This local build can be reviewed, but the remaining repository-wide failures
and authenticated acceptance limitations must be carried into any eventual draft.

## Reproduce

```sh
npm ci
npm run check
npm run build
RUN_LOCAL_INVENTORY_TESTS=1 node --env-file=.env.local src/features/rewards/__tests__/run-inventory-tests.mjs
supabase test db supabase/tests/database/25_f20_inventory_receiving.test.sql
python3 src/features/rewards/__tests__/run-inventory-concurrency.py
INVENTORY_BROWSER_TOOLS=/absolute/path/to/external-tools node src/features/rewards/__tests__/run-inventory-form-browser.mjs
npm run db:test
```

Concurrency runner requires the running local Docker Supabase container with
PR5 migrations applied. Browser runner uses optional external Playwright/esbuild
and Chromium; these are not application dependencies. Do not use a hosted or
production database for fixtures.
