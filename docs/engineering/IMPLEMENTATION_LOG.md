# Vedam Dashboard — Engineering Implementation Log

A chronological record of engineering implementation tasks, architectural decisions, testing outcomes, and remaining issues across all modules.

## PR11 review follow-up — 2026-12-14

- Scope cohort discovery in RLS and in both the dashboard list and deep-link queries. Test a same-cohort member, a member of another cohort, and a scoped staff reviewer against the normal read path. Apply this to F24 rubric lists and assessment evidence lookups in PR12.
- Use Web Crypto for UUID generation in server components that can run on either Next.js runtime.
- Verify revalidation paths against the route tree and the data each route reads. F11's issues and repository views both use eligibility, so approval and revocation refresh them.
- Keep the authorization check inside the command that changes state. Exercise legacy RPCs directly, including unauthorized callers and stale review rounds, when a compatibility wrapper delegates to a privileged function.
- For workflow migrations, seed in-flight records from the previous schema and test the upgrade path. Confirm that stale commands fail, old evidence stays intact, and the updated workflow can still finish.

## Local PR6 — F20 stock reconciliation (2026-12-06)

- Created `vedam-stock-pr6` / `feat/f20-stock-reconciliation` from PR5 `5fb5df4`, including PR4's verified handover guard. PR4 #35 remains open; PR5 #36 remains draft. No PR6 commit, push, label or PR created. Future publication must reconcile their actual merged bases and use `[PR6]` / `PR6` against `module/wallets-rewards`.
- Built physical-count observations, mismatch suspensions, independent reconciliation, and quarantine/release/write-off/count corrections through the canonical stock-adjustment lifecycle. Reuses the existing F38 stock-exception submission/decision contract and approval desk without a parallel approval ledger or shared-module edits. Exact approval/source snapshots, current roles, recusal, stock capacity and retry safeguards remain database-enforced.
- Mismatches stop new reservations, preparation, substitution and handover while preserving active VC/stock holds; explicit release remains possible. Owner-scoped boolean reads explain suspensions without exposing private count evidence or peer reservations. Count replacement retains history and does not silently reopen stock.
- Validation: 10 PR6 application/Auth tests, 79 SQL assertions, four real concurrency cases, two new browser form cases, existing inventory/fulfillment/catalogue/reservation/wallet suites (18/48/39/26/39), nine existing browser scenarios, check/build, clean reset and security advisor. Full DB remains red only in the seven existing fixture files (28 files, 777 assertions executed). Inherited SQL lint/audit-call and dependency advisories, and Google staff acceptance remain pending. See [PR6_LOCAL_REVIEW.md](PR6_LOCAL_REVIEW.md) for scope, security contracts and reproduction.

## PR5 verified-variant compatibility — 2026-12-05

- Merged PR4 fix `7923a73` normally into the published PR5 branch, preserving history and the `[PR5]` label/draft sequence. PR4 #35 remains an unmerged prerequisite; keep PR5 #36 draft and reconcile the actual merged base before ready-for-review.
- Updated PR5's two handover/retry calls to supply the physically verified variant ID. Added rejection checks for omitted/wrong variants and verified the VC hold remains active after rejection. Receiving, planning, publishing, quarantine, RLS and the three PR5 migrations are unchanged.
- Current validation covers 18 PR5 + 46 PR4 application/Auth tests and 103 earlier regressions; 62 PR5 + 71 PR4 focused SQL assertions; four inventory + four fulfillment races; two inventory + five fulfillment Chromium scenarios; check/build and an isolated clean reset. Full DB suite still reproduces only the same seven fixture failures (27 files, 698 executed assertions). Evidence and remaining limits: [PR5_LOCAL_REVIEW.md](PR5_LOCAL_REVIEW.md).

## PR5 draft preparation — 2026-12-04

The user authorized draft publication with title prefix `[PR5]` and label `PR5`.
PR4 #35 remains open at `7402f9f`; the draft targets `module/wallets-rewards` per
the repository workflow and explicitly requires PR4 to merge first. Until then
the module comparison includes PR4; the description links a PR5-only comparison.
The new PR5 commit contains only the preserved inventory delta, not duplicated
PR4 file edits. After PR4 merges, synchronize and verify the standalone diff
before ready-for-review. Existing validation and acceptance limits are carried
into the draft; no remote migration or merge is authorized. Details:
[PR5_LOCAL_REVIEW.md](PR5_LOCAL_REVIEW.md).

## PR5 synchronization with reviewed PR4 — 2026-12-04

- Fast-forwarded the local PR5 branch to existing PR4 head `7402f9f`, preserving all uncommitted inventory work. PR4 #35 remains open; PR5 now has a local dependency on that reviewed base. No new PR5 commit, push or PR. Reconcile the actual merged PR4 base before any standalone publication.
- Preserved inventory list/history pagination when opening records and returning after saves; cleared only incompatible SKU-specific cursors. Added validated page-level login return targets retaining durable request IDs and selections. Shared Identity OAuth navigation remains outside this module.
- Added a new versioned correction aligning receipt audit notes with trimmed stored checker notes; applied old migrations were not edited. Added real SQL receiving-to-reservation-to-PR4-handover coverage proving one debit/stock issue, retained quarantine and unchanged XP. RPC signatures and privileges remain unchanged.
- Revalidated on the combined base: 18 PR5 and 44 PR4 application/Auth tests, 103 earlier feature regressions, 59 PR5 plus 59 PR4 database assertions, four inventory and three fulfillment concurrency scenarios, two inventory and four fulfillment Chromium cases, check/build and security advisor. Isolated clean reset passed; full DB remains red only in the same seven fixture files (27 files, 683 executed assertions). See [PR5_LOCAL_REVIEW.md](PR5_LOCAL_REVIEW.md) for evidence and remaining acceptance limits. Historical initial-build notes below are superseded where they describe the base or test counts.

## PR4 review follow-up — 2026-12-04

- Preserved queue state/cursor in selected-receipt links; added navigation regression coverage for open/overdue/closed pages. The member-page login fallback retains validated reservation/substitution query values in a local encoded return target.
- Added corrective migration `20261204145304_f19_fulfillment_review_fixes.sql`: missing fulfillment returns sanitized P4001; verification notes and audit reasons are trimmed. The applied original migration, ABI, privileges, separation of duties, locks and settlement semantics are unchanged.
- Fresh checks: 44 lifecycle application/Auth/API tests, 59 lifecycle SQL assertions (245 across seven relevant files), 103 existing feature regressions, three isolated database races, four Chromium control scenarios, check/build and security advisor pass. Clean reset of a separate local PostgreSQL stack passed; the full post-reset suite reproduces only the same seven known fixture failures (26 files, 624 assertions). No hosted CI workflow exists. Shared local DB and PR5 worktree remain intact. See [PR4_LOCAL_REVIEW.md](PR4_LOCAL_REVIEW.md).

## PR4 draft preparation and sequence tracking — 2026-12-04

- User authorized draft publication and requested visible planned PR numbering from now on. Use GitHub label `PR4` and `[PR4]` title prefix for this contribution; subsequent planned task PRs should use their own sequence number, separate from GitHub's repository-wide PR ID.
- PR3 #28 has merged into `module/wallets-rewards` at `43fc52e`. Preserved the PR4-only patch, fast-forwarded this local branch to the merged module base and reapplied only that patch. Verified the restored working tree against its pre-sync snapshot; no application work was lost or duplicated. PR4's diff excludes PR3 implementation.
- Existing revalidation evidence remains applicable because source/database code is unchanged by base synchronization. Draft description records the satisfied prerequisite, implemented lifecycle, test evidence and remaining acceptance limits; no hosted migration or merge is authorized by draft publication.

## PR4 revalidation against updated PR3 — 2026-12-04

- Verified PR3 `cf1dc34` changes only history/documentation relative to `a04b086`; no application/schema change needs porting. Updated local prerequisite notes while preserving PR4's implementation and log entries. `git diff cf1dc34` isolates PR4; PR3's updated review document is identical to the remote version.
- Reran validation: PR4 38, PR3 26, PR2 38, PR1 39 feature/Auth/API checks; 242 relevant pgTAP assertions; three real concurrency scenarios; four browser-control scenarios; check/build; secret scan (523 committable paths, zero findings); database security advisor (no findings). Full DB remains FAIL only in the same seven fixture files (26 files / 621 executed assertions). Zero temporary Auth users/test databases remain; no shared database reset or hosted changes.
- Implementation is locally ready for draft review once its prerequisite settles, but a clean standalone PR4 should wait for PR3's merge into the module. Do not publish the combined dependency working tree now or repeat PR3's earlier oversized comparison. No commit, push or PR4 creation. See [PR4_LOCAL_REVIEW.md](PR4_LOCAL_REVIEW.md).

## Local PR4 — F19 fulfillment lifecycle (2026-12-02)

- Created `vedam-fulfillment-pr4` on `feat/f19-fulfillment-lifecycle` from module head `fad0dab` (merged PR2). PR3 #28 remains open at `a04b086`; its `bc0899a..a04b086` patch was applied locally without committing so this build can use reservation/history screens. No PR3 branch, shared branch or remote was changed. Intent-to-add entries make new files visible to local diffs; no content is staged for commit. `git diff a04b086` isolates PR4-only changes. Reconcile with PR3's actual merged result before publishing.
- Added the global-custodian-only `/rewards/fulfillment` queue (open/overdue/closed, keyset pagination, selected receipt) and own-scoped `/rewards/reservations/manage`. Controls cover ready, independent acknowledged handover/final debit, member cancellation, staff failed handover, manual expiry and explicit same-item substitute agreement. Reasons, physical verification note and member acknowledgment are required where applicable. Selected option starts blank; unknown/mismatched holds expose no mutation controls. Recorded receipts/hold/debit references remain authoritative.
- Added locally applied `20261202120010_f19_fulfillment_lifecycle_hardening.sql` replacing only existing module RPC bodies/ACLs, never editing applied migrations. Ready, fulfillment, release and agreement retries preserve recorded outcomes without duplicate ledger/stock/audit events. Expired handover and NULL acknowledgment fail closed; owner identity is explicit for consent; custodians cannot fulfill their own request. Handovers validate active matching VC holds and recheck the exact agreed substitute's stock under locks. Cancellation/release stays atomic; changing state, inconsistent holds and unavailable substitutes produce safe errors. PUBLIC/anonymous command execution is explicitly revoked; existing service-role expiry compatibility is retained without adding a worker.
- Permissions match the existing global custodian RPC contract, not broad administration visibility. Member reads are explicitly owner-filtered even for staff with broader RLS. Command inputs reject client actor/wallet/price/role fields, diagnostics omit raw SQL/messages/identity and uncertain responses require receipt refresh. A missing debit ID never becomes a claimed settlement. Deadline display is computed by the server loader; database time is authoritative at mutation.
- Validation: 38 PR4 query/render/real Auth/Data API checks pass, plus existing PR3 26, PR2 38 and PR1 39. Seven relevant pgTAP files pass 242 checks, including 56 new lifecycle checks. Three real PostgreSQL races pass: duplicate handover, cancel vs handover, and last substitute vs new reservation; no oversell/double debit/XP loss. Four isolated Chromium scenarios cover verified acknowledgment/pending/retry, exact explicit substitution consent, manual expiry and self/terminal/inconsistent-hold suppression.
- Final local checks: zero secret findings across 523 committable paths; actual service-role value absent from browser/uploadable assets. `.env.local` is ignored/untracked, mode `0600`. Dev server `http://127.0.0.1:3004`: login 200, both new private routes redirect anonymous requests to login (307). PR3 was rechecked and remains open at `a04b086`.
- `npm run check`, production build and local database security advisor pass. Full database suite remains FAIL only in the same seven fixture files (26 files / 621 executed assertions). Public types were regenerated; PR4 changes no public signatures and unrelated nullable-RPC drift was excluded, preserving the pending PR3 ABI. Dependencies unchanged. Shared local stack is at 44 migrations; no reset/hosted deployment. Temporary Auth users/disposable test databases were cleaned up. Full authenticated Google/browser acceptance, inherited dependency advisories and shared expiry scheduling remain pending. See [PR4_LOCAL_REVIEW.md](PR4_LOCAL_REVIEW.md).

## Local PR5 — F20 inventory receiving (2026-12-04)

- Created `vedam-inventory-pr5` / `feat/f20-inventory-receiving` from module head `43fc52e` after PR3 merged. PR4 #35 was still open; its pending fulfillment code is not included. No commit, push or PR created. Future publication uses the `[PR5]` title prefix and `PR5` label.
- Built staff merchandise drafts/variants, proposals, delivery/QC, independent receipt checking, positive pricing/publication, item-wide stock totals and paginated receipt/movement history. Durable request IDs and actor-bound retries avoid duplicate records/stock; explicit checker consent and retained failed-form input support safe retries. Unaccepted units add no stock; damaged units stay quarantined. PR6 reconciliation remains separate.
- Added two versioned migrations, narrowly granted command RPCs, RLS-preserving totals and generated public types. Applied only locally after rollback-transaction checks. Kept the shared PR4 migration/history intact; did not reset the database or deploy remotely. No shared Identity/admin changes, dependencies, fake app grants or service-role app client.
- Validation: 12 PR5 application/Auth tests, 48 pgTAP assertions, four isolated concurrent-session scenarios, two Chromium component scenarios, existing wallet/catalogue/reservation suites (39/38/26), and anonymous route redirects pass. Full DB run remains red in the same seven pre-existing fixture files (26 files, 613 assertions executed). SQL lint reports two harmless PR5 unused role-check variables and the existing out-of-module audit-call error. `npm run check` and production build are part of final verification.
- Secret scan found no real credentials; a private-key header literal in an existing security-rejection test is a fixture. Local env remains ignored/untracked, mode 0600; actual service key is absent from committable files/browser assets. OAuth staff acceptance and inherited dependency advisories remain pending. Details/reproduction: [PR5_LOCAL_REVIEW.md](PR5_LOCAL_REVIEW.md).

## PR3 review scope correction — 2026-12-04

- Incorporated module head `fad0dab` (merged PR2 #27) into `feat/f19-reservation-flow` through a normal merge, preserving published history. This addresses Krishiv's request that PR3 be independently reviewable as F19 reservation work rather than including F18 routes, migrations and prior remediation.
- The merge was conflict-free and changed no application/database code; only the dependency/scope documentation was refreshed. PR3 retains the small catalogue/hub links into reservation review/history, its own new reservation RPC migration and tests. No F18 migration or shared Identity/import implementation is newly introduced by PR3.
- Validation for this scope correction: `npm run check`, production build and staged secret scan passed; original feature/SQL/concurrency evidence and known acceptance limits remain in [PR3_LOCAL_REVIEW.md](PR3_LOCAL_REVIEW.md). No database reset, migration deployment or PR4 change was included. Reviewer approval remains pending.

## Local PR3 — F19 reservation confirmation/history (2026-12-02)

- Created local worktree `vedam-reservations-pr3` and task branch `feat/f19-reservation-flow` from `origin/module/wallets-rewards` (`b8cefb4`), then fast-forwarded to PR2's existing `bc0899a` for its catalogue dependency. PR2 remains open. No new commit, push or PR3 was created; current task edits remain uncommitted.
- Added `/rewards/reserve` and `/rewards/reservations`, catalogue review and request-history links, approved price/terms review, explicit consent, durable UUID request URLs, pending/error/retry states, own request/receipt recovery and keyset history. Holds are read from actual records; a passed deadline is never treated as a released hold. Snapshots never fall back to current terms. New details reset checkbox consent/results. All private reads bind to verified session identity and the Rewards capability gate.
- Added versioned `20261201184621_f19_reservation_confirmation.sql`, applied locally only. A narrowly granted private SECURITY DEFINER command with a public SECURITY INVOKER wrapper validates current price/terms against reviewed JSON while locking the variant and referenced item/terms, enforces D05, serializes same-request retries and binds existing receipts to actor + variant + snapshot. Delegates all eligibility (including D12), ledger/hold, stock and audit writes to existing `reserve_reward`; no direct app stock/ledger writes, blanket private grants or hard-coded programme terms.
- Scope follows planned PR3. Staff ready/handover/debit, cancellation/release and substitution remain PR4. Existing F37 flow is not replaced. No shared Identity/admin logic or dependencies changed; only the generated RPC type was retained, preserving unrelated nullable contracts. Initial symlinked dependencies were replaced with a local locked `npm ci` after Turbopack correctly rejected files outside the worktree root.
- Validation: 26 PR3 query/render/real Auth boundary tests, 38 catalogue/import tests and 39 wallet tests pass. Six relevant pgTAP files pass 186 checks, including 26 new confirmation assertions. Real concurrent PostgreSQL sessions prove one last-unit winner, stable lost-response recovery and one receipt/hold/movement for simultaneous retries, with no final debit/XP change. Concurrency checks restore schema only (no user data) into a disposable local database, retain original object owners and drop the database in `finally`. Two isolated Chromium form scenarios cover required consent, pending state, same-request retry, receipt link and consent reset after changed terms; router/command adapters are test doubles, not application auth bypasses.
- Final secret scan: zero findings across 501 committable paths; actual service-role value absent from browser/uploadable files. Local dev server on `http://127.0.0.1:3003`: login 200; both new routes correctly redirect anonymous requests to login (307). `.env.local` remains ignored/untracked, mode `0600`.
- `npm run check`, production build and local database security advisor pass. Full database run: 25 files / 565 executed assertions, FAIL only in the same seven existing fixture files. Shared local DB was not reset; all pgTAP fixtures roll back, temporary API Auth users were deleted and no disposable databases remain. Authenticated full-app Google acceptance remains pending credentials; inherited dependency advisories remain open. See [PR3_LOCAL_REVIEW.md](PR3_LOCAL_REVIEW.md) for reproduction and limits.

## PR2 Qodo remediation — 2026-12-02

- Addressed Qodo findings 2–5 on PR #27: meaningful keyboard focus fallback for direct/removed-opener detail views; non-identifying authorization diagnostics and generic error returns; catalogue diagnostic codes/categories plus sanitized source-location traces for unexpected failures; authorized inventory import key lookup that fails closed instead of labelling unreadable existing SKUs as new.
- Finding 1 did not reproduce: existing permissive publication policies already admit platform admins after the restrictive capability check. Added four database regressions for published item/variant/approved-term visibility and immediate revocation; no redundant permissive policies or broader access were added.
- Added migration `20261201183458_f18_review_read_compatibility.sql` without rewriting the applied catalogue migration. A private, narrowly authorized SECURITY DEFINER helper checks current global admin/governance or global/matching-cohort curriculum grants and returns only requested existing SKU/UUID identifiers (maximum 1000 per call). The public wrapper is SECURITY INVOKER. Anonymous/PUBLIC execution is revoked; no stock/price/terms exposure or write is added. Applied locally only.
- Cross-owner touch points for Krishiv review: shared Identity authorization diagnostics/error string and its existing test, the F33 import action/new key loader, the public RPC contract and generated types. Grant eligibility and import permissions are unchanged. The user requested remediation of all review findings; owner review remains required before merging.
- Validation: 38 catalogue/import tests, 39 wallet regressions, 44 existing auth checks, 23 existing import checks, 3 isolated real-Chromium/Radix keyboard scenarios and 160 relevant pgTAP assertions pass (47 catalogue/import security checks). Full database run remains FAIL in the same seven baseline fixture files: 24 files / 539 executed assertions. No failing suite was skipped or weakened; one auth test expecting raw error text was updated to require its sanitized replacement.
- `npm run check`, production build and local security advisor pass. Public types regenerated, retaining only the new RPC and preserving unrelated existing nullable contracts. No dependency changes, hosted migration, database reset or fake application auth. The browser harness tests the real drawer in isolation; authenticated full-app Google acceptance remains pending. Dependency advisories and baseline fixture fixes remain separate.

## PR2 base synchronization — 2026-12-01

- Merged `module/wallets-rewards` at `b8cefb4`, which now includes merged PR #24. Resolved only the two engineering-document conflicts by retaining both F17 and F18 entries.
- Post-merge validation passed: `npm run check`, production build, 32 catalogue tests, 39 wallet tests and 116 relevant database assertions. Staged secret scan found no leaks.
- PR #27 supersedes the earlier local-only status notes below. Its catalogue code and security migration remain unchanged; the PR is being prepared for review with existing dependency advisories, seven baseline database fixture failures and Google browser acceptance documented.

## Local PR2 security audit — 2026-12-01

- Found and reproduced an inherited database authorization gap: the page denied unadmitted users, but direct authenticated Data API reads returned published items, variants and terms. Three new denial assertions failed before the fix.
- Added local-only versioned migration `20261201055228_f18_catalogue_read_authorization.sql`: restrictive SELECT capability gates on all three catalogue tables and a narrowly granted private SECURITY INVOKER helper reading existing RLS-protected memberships/grants. Existing writes and valid member/staff reads are preserved; no live policy decision or role grant was created.
- Expanded validation to 32 catalogue tests and 31 catalogue pgTAP checks. Serial execution of wallet/rewards, security hardening, F37 and catalogue suites passes 116 checks. Full suite remains 24 files / 523 assertions with the same seven existing fixture failures. Local security advisor reports no issues.
- Post-fix `npm run check` and production build passed. Redacted scan found zero findings in 463 committable files; local secrets remain untracked and absent from browser assets.
- Dependency audit separately reports five inherited affected package entries / two advisories (critical Windows-specific cross-spawn command injection and moderate minimatch pattern DoS). No package/lockfile upgrade was made. See [PR2_SECURITY_REVIEW.md](PR2_SECURITY_REVIEW.md) for scope, reproduction, patch versions and remaining work.
- Public type regeneration was checked; unrelated nullable RPC argument changes were not retained because the migration changes only a private helper and policies. No reset, remote deployment, commit, push or PR was performed.

## Local PR2 implementation — F18 rewards catalogue (2026-12-01)

- **Branch/base:** `feat/f18-rewards-catalogue` from `module/wallets-rewards` at `608476f`. Independent of PR1; all changes remain local and uncommitted. The user explicitly requested no PR be raised or branch pushed.
- Added `/rewards/catalogue` and a link inside the existing Rewards hub, with name search, schema-backed merchandise/benefit filters, published-only item pages, an accessible Radix item drawer and explicit option/size selection. Item and option lists each have validated timestamp/ID keyset pagination. Closing details preserves catalogue filters; focus is restored to the opening control when still connected.
- Added session-derived own-VC reads and the same Rewards capability gate as the parent route. Staff catalogue queries still explicitly filter published items/variants. Draft items, planning quantities and another member's balance are not projected into the member catalogue.
- Approved terms display their actual version, hold duration, collection window, cancellation and exchange rules. Missing/superseded/malformed terms never acquire fabricated defaults. Missing/zero/invalid prices never become free offers; unknown stock/balances remain unknown. A missing or foreign variant never falls back to another size.
- Scope is read-only catalogue browsing and checks. No reservation write or new award/policy API was introduced; the transactional F19 confirmation flow remains PR3. The schema has only `merchandise` and `benefit`, so passes/experiences use existing benefit records rather than an invented `experience` enum.
- **Validation:** 29 new tests passed (20 query/domain, 7 rendered states, 2 real local Auth boundary checks); 20 existing benefit tests passed; 81 relevant pgTAP checks passed across existing wallet/rewards/F37 files and the new 13-check catalogue/RLS suite. `npm run check` passed without warnings after correcting drawer focus restoration. Production build passed; the redacted secret scan found zero findings across 461 committable files. Local credentials remain ignored/untracked and absent from browser assets.
- New SQL tests are self-contained and roll back all test users, policy fixtures, stock and wallets. The temporary Auth API fixture was deleted. Verified zero Auth users and zero persisted F18 fixture policies after testing; no database reset or live policy resolution performed.
- **Known baseline:** full `npm run db:test` ran 24 files / 505 assertions and remains FAIL due to the same seven pre-existing reporting/identity/placement fixture errors. New F18 database checks pass; no existing failures were disabled or edited. Krishiv's separate fix work is not merged into this local branch.
- **Local smoke check:** dev server on `http://127.0.0.1:3002`; login HTTP 200; catalogue and filtered/detail URLs HTTP 307 to login when unauthenticated. Authenticated Google browser acceptance, including interactive drawer focus/keyboard checks, remains pending credentials. Server-rendered detail states are tested separately and are not claimed as full browser acceptance.
- **Reproduce:** `RUN_LOCAL_CATALOGUE_TESTS=1 node --env-file=.env.local src/features/rewards/__tests__/run-catalogue-tests.mjs`; `supabase test db supabase/tests/database/22_f18_catalogue_read_scope.test.sql`; `npm run check`; `npm run build`.

## PR1 review remediation — 2026-12-01

- Addressed the four changes requested by Krishiv on PR #24 without resuming PR2.
- `/rewards/wallet` now gates access through the same `getUserAuthorization` + `canAccessRewards` capability check as Rewards. Authentication failure redirects to login, denied capabilities redirect to access denied, and failed authorization reads never proceed to wallet reads.
- Owned correction details now read `award_corrections` under RLS and distinguish the original award tier from the replacement tier or withdrawn outcome, preserving correction reason and appeal reference.
- Reversals now follow their original transaction in the same wallet and selected ledger before reading associated award/reservation context. No global fallback lookup is used for inaccessible original entries.
- Added sanitized operational diagnostics containing a fixed operation/category and validated error code. Raw SQL/exception messages, wallet contents, IDs and query parameters are never logged by the wallet loader.
- Validation: 39 wallet tests passed, including live local Auth/RLS reads; `npm run check` passed; both relevant database files passed all 68 pgTAP tests. No schema, auth policy, dependency or other module changes. Production build passed; the final staged secret scan is recorded in the PR description.
- The seven pre-existing database fixture failures remain separate; Krishiv confirmed them on development and stated in his review that he is handling separate fixes. Google browser sign-in acceptance remains deferred. No approval or merge is implied by these code fixes; reviewer re-approval is required.

## PR1 — F17 member wallet and posted history

- **Date:** 2026-11-30. **Branch/base:** `feat/f17-wallet-history` → `module/wallets-rewards`, based on development `608476f`.
- Added `/rewards/wallet` and a Rewards-page link. Shows separate contribution XP, posted VC, active holds and available VC, plus a distinct held-bonus notice. No speculative earnings or wallet writes.
- Added own-wallet session/RLS queries, validated ledger/cursor/entry parameters, 25-entry keyset pages ordered by timestamp and ID, bounded active holds with explicit overflow disclosure, and owned award/redemption/reversal details. Errors do not leak SQL or become zero balances. No schema, policy, dependency or shared navigation changes.
- Added loading, empty, invalid-link and recoverable error states using existing components/tokens. Ledger dates use Asia/Kolkata; amounts remain separate XP/VC units.
- **Validation:** 24 new tests passed (15 query/pagination, 6 rendered-component, 3 real local Supabase/Auth integration); 20 existing benefit tests passed; 68 relevant pgTAP tests passed. `npm run check` and production `npm run build` passed. Unauthenticated wallet routes redirect to login; `/login` returns HTTP 200. Temporary local Auth fixture was deleted; zero Auth users remained.
- **Known baseline:** full `npm run db:test` still reports 23 files / 492 tests / FAIL, with the same seven fixture errors in reporting, diagnostics, admissions, identity and placement (files 15, 16_f04, 17_f04, 18_f04, 19_f03, 20_f02, 21_f08). No failing suite was weakened or edited. Google browser sign-in remains deferred, so interactive authenticated browser acceptance is pending; component rendering and genuine session/API reads are covered separately.
- **Test commands:** `node src/features/rewards/__tests__/run-wallet-tests.mjs` (unit/render; local tests skip); `RUN_LOCAL_WALLET_TESTS=1 node --env-file=.env.local src/features/rewards/__tests__/run-wallet-tests.mjs` (includes three local-only integration checks). The integration fixture uses the admin API only to create/delete a temporary account; all wallet reads use a normal authenticated client and RLS. No grants or policies are changed.

---

## Task 33 — Remove Unsafe F30 RPC Fallback (F-LOW-01 Resolution)

- **Date:** 2026-11-20
- **Git Branch:** `feat/auth-session-gate`
- **Objective:** Eliminate the direct-table-update fallback in `updateCohortTrackCapacity`, resolving audit finding `F-LOW-01` so that track capacity modifications strictly fail closed whenever the required database migration/RPC is unavailable, eliminating 0-row false success masking and preserving transactional row locking.
- **Architectural & Security Remediations:**
  - **Eliminated Direct-Table Update:** Completely removed the fallback block in `src/features/administration/actions/update-cohort-track-capacity.ts` that attempted direct PostgREST table updates on `cohort_tracks`.
  - **Fail-Closed Migration Guard:** If PostgreSQL reports code `42883` (`update_cohort_track_capacity` does not exist), the action strictly returns `success: false` with explicit operator guidance: `"Database operation failed: track capacity RPC is unavailable. Please ensure database migration 20261120210000_f30_track_capacity_guard is applied."`.
  - **No False Success on Invalid IDs:** Missing or non-existent `cohortTrackId` parameters are caught by the RPC (`v_track.id is null -> 'Cohort track not found'`) and returned as failure; eliminating the fallback guarantees that 0-row updates can never report `{ success: true }`.
  - **Preserved Concurrency & Invariants:** All capacity modifications must execute through the transactional command RPC `update_cohort_track_capacity`, ensuring `SELECT ... FOR UPDATE` row locks and trigger-backed active placed student count verifications are always applied.
- **Tests Added & Evidence:**
  - `src/features/administration/__tests__/cohorts.test.ts`: Added Section 9 tests (Tests 12a–12f) covering:
    - `Test 12a`: RPC success returns `{ success: true }` without fallback.
    - `Test 12b`: Missing RPC returns failure with explicit migration guidance (fail-closed).
    - `Test 12c`: Missing RPC never attempts a direct table update (`directUpdateAttempted = false`).
    - `Test 12d`: Authorization failure is returned cleanly and not mistaken for missing migration.
    - `Test 12e`: Capacity validation errors from database RPC are preserved accurately.
    - `Test 12f`: Missing or invalid track ID returns failure (`Cohort track not found`) and never produces false success.
- **Verification Outcomes:**
  - Unit tests: 48 passed in `cohorts.test.ts` (0 failures).
  - Full unit test suite: 23 test suites passed (576 passed assertions, 0 failures).
  - ESLint: 0 errors, 0 warnings.
  - TypeScript: `next typegen && tsc --noEmit` passed cleanly with 0 errors.
  - Prettier: 100% formatted.
  - Production build: Turbopack compiled all 25 routes successfully in 1056ms.

---

## Task 30 — Remediate Final Audit Findings (PR #6)

- **Date:** 2026-11-20
- **Git Branch:** `feat/auth-session-gate`
- **Objective:** Remediate the two verified findings from the Task 29 system audit and resolve governance documentation discrepancies for PR #6 without expanding scope into unrelated refactoring.
- **Fix 1 — F30 Track Capacity Integrity (Medium):**
  - **Issue:** `src/features/administration/actions/update-cohort-track-capacity.ts` previously updated track capacity without verifying whether currently active placed students exceeded the proposed capacity, creating potential data integrity inconsistencies and race conditions against concurrent student placements.
  - **Remediation:**
    - Authored database migration `supabase/migrations/20261120210000_f30_track_capacity_guard.sql`:
      - Defined BEFORE UPDATE trigger `cohort_tracks_capacity_guard` on `public.cohort_tracks` executing `private.guard_cohort_track_capacity()`. Rejects capacity updates if `new.capacity < active_placed_count`.
      - Authored command RPC `public.update_cohort_track_capacity(p_cohort_track_id uuid, p_cohort_id uuid, p_capacity integer, p_status public.cohort_track_status)` with `SECURITY DEFINER`, search path hardening, `governance` or `curriculum_lead` role authorization check, and `SELECT ... FOR UPDATE` row lock on `cohort_tracks` to eliminate race conditions with `place_student_in_track`. Emits audit event `cohort_tracks`.
    - Updated Server Action `src/features/administration/actions/update-cohort-track-capacity.ts`:
      - Pre-validates active placed student count and returns actionable guidance: `"Cannot reduce track capacity to ${capacity}: ${placedCount} students are already placed in this track. Reassign placed students before reducing capacity."`
      - Calls command RPC `update_cohort_track_capacity` with transactional guarantees, with graceful fallback to table update if RPC is pending in live schema.
    - Added regression tests in `src/features/administration/__tests__/cohorts.test.ts` (Tests 11a through 11f) verifying:
      - Capacity reduction above placed count succeeds.
      - Capacity set exactly equal to placed count succeeds (boundary check).
      - Capacity reduction below placed count fails with exact invariant error message.
      - Unlimited capacity (`null`) succeeds.
      - Non-positive capacity is rejected.
      - Concurrency serialization via `FOR UPDATE` lock guarantees placed students are counted before capacity reduction commits.
- **Fix 2 — Auth Protected Route Parity (Low):**
  - **Issue:** In `src/proxy.ts`, `/rewards` and `/alumni` route prefixes were absent from the protected routes list, allowing unauthenticated requests to reach those dashboard routes before server-side layout redirection. Furthermore, prefix matching needed exact/subpath boundary enforcement to prevent overmatching sibling prefixes.
  - **Remediation:**
    - Defined `PROTECTED_ROUTE_PREFIXES` and `isProtectedPath(pathname: string)` in `src/features/identity/utils/redirect.ts`.
    - Protected prefixes include `/welcome`, `/dashboard`, `/onboarding`, `/settings`, `/approvals`, `/app`, `/work`, `/admin`, `/rewards`, and `/alumni`.
    - Uses exact path or `${prefix}/` delimiter matching to strictly protect nested paths (e.g. `/rewards/vouchers`, `/alumni/directory`) while preventing overmatching on sibling prefixes (e.g. `/rewards-public`, `/alumni-showcase`, `/welcome-home`).
    - Wired `isProtectedPath` directly into `src/proxy.ts` for unauthenticated redirects to `/login?returnTo=...`.
    - Added regression tests in `src/features/identity/__tests__/auth-verification.test.ts` (Tests 36 through 43).
- **Fix 3 — Governance Discrepancies Authoritative Investigation:**
  - **D04 (Approver Roster & Scope):** Reconciled across `docs/featureBook.md:1617`, `supabase/migrations/20261114183338_foundation.sql:679`, and `src/features/administration/components/role-grants-inbox.tsx`. Confirmed that D04 is canonically "Approver roster and scope" (controlling role grant self-service) and was erroneously conflated with D05 ("Reservation expiry and collection" / hold duration) in informal notes. The codebase, seed, and documentation are unified.
  - **D12 (Graduate and College-Exit Terms):** Reconciled across `docs/featureBook.md:1669`, `foundation.sql:703`, `memberships_and_placements.sql:72`, `projects_assessments_graduation.sql:575`, `wallets_rewards_inventory.sql:1286`, and `20261119210000_f35_graduation_and_alumni_hardening.sql:120`. Confirmed that D12 is strictly fail-closed via `private.assert_decision_resolved('D12')` in all graduation and alumni actions. The 90-day fallback in `getAlumniStatus` was only an optional JSON field fallback (`cfg.redemption_window_days ?? 90`) _inside_ an already-approved `graduate_terms` policy version when rendering the display, and never bypassed the fail-closed check for actual graduation.
- **Verification Outcomes:**
  - Unit tests: All 23 test suites (570 passed assertions, 0 failures) pass cleanly.
  - ESLint: 0 errors, 0 warnings.
  - TypeScript: `next typegen && tsc --noEmit` passed cleanly with 0 errors.
  - Prettier: 100% formatted.
  - Production build: `npm run build` compiled all 25 dynamic and static routes cleanly in 1024ms with Turbopack.

---

## Task 27 — F38 Resolve Operational Approvals (A04 / W11 / W09)

- **Date:** 2026-11-20
- **Git Branch:** `feat/auth-session-gate`
- **Objective:** Complete the end-to-end implementation of Feature F38 ("Resolve Operational Approvals") across Governance & Operational Approvals Desk (`A04` at `/approvals` and `/approvals/[id]`), Procurement & Budget Workspace (`W11`), and Reward Inventory & Stock Exceptions Workspace (`W09`). Fosters an audit-first, secure architecture where operational submissions are governed by ratified role-based routing, separation of duties is strictly enforced at the database boundary, stale reviewed versions are rejected fail-closed, revisions increment request versions, append-only immutable decision ledgers record all justifications, and in-app notifications alert requesters on resolution.
- **Strict Module & Domain Boundaries:**
  1. **Krishiv (Module 2 & 10):** Primary owner of Operational Approvals Desk (`A04`), administrative actions, command RPCs, role authority validation, audit logging, and routing policies.
  2. **Anuruddha (Module 6 & 7):** Downstream consumers in Procurement (`budget_lines`, `expenditures`) and Inventory/Rewards (`stock_adjustments`, `reward_variants`), asserting that over-budget commitments and stock write-offs require valid, approved operational approval references.
  3. **Arya & Dev (Modules 1, 3, 4, 5, 8, 9):** Preserved without interference.
- **F38 Acceptance Criteria Matrix & Invariant Verification:**
  1. **Open a submitted request and supporting evidence:**
     - Detail view renders metadata, required role, cohort scope, requester identity, version counter, and attached subject entity.
     - Contextual evaluation cards provide domain-specific visual summaries:
       - **W11 Financial Desk:** Proposed Amount, Currency, Budget Category, Vendor/Payee, Overrun status.
       - **W09 Stock Exceptions Desk:** Variant SKU, Discrepancy Quantity, Adjustment Type.
     - Structured payload viewer formats raw JSON parameters.
  2. **Check budget, role scope, and conflicts (Separation of Duties):**
     - Separation of duties strictly enforced: `private.is_approved_request` and `public.decide_approval_request` block decisions if `auth.uid() = requested_by` with error `42501: Separation of duties: requesters must recuse from deciding their own approval requests`.
     - Approver authority requires an active human role grant matching the required role (`approver_role`) within valid time bounds and appropriate scope (`global` or matching `cohort_id`).
  3. **Approve, decline, or request changes with a mandatory reason:**
     - Decision values restricted to `approved`, `declined`, `changes_requested`.
     - Reason is mandatory (1–5,000 characters) and recorded directly in the append-only `public.approval_decisions` ledger.
     - Immutability trigger `guard_approval_decision_immutability()` blocks updates and deletions to decision records.
  4. **Apply only authorized transition (stale version protection & revision lifecycle):**
     - Version checking: `p_request_version` must equal current `approval_requests.request_version`; stale submissions throw `40900: Stale request: version was reviewed but current version is ...`.
     - When `changes_requested` is decided, the requester can invoke `public.revise_approval_request(...)`, which increments `request_version = request_version + 1`, resets status to `submitted`, and records audit event `approval.revised`.
  5. **Notify request owner upon decision:**
     - `public.decide_approval_request` automatically emits an in-app notification to `v_request.requested_by` (`notifications`, `notification_recipients`, `notification_deliveries`), wrapped in an exception block so notification dispatch issues never abort the financial/governance decision transaction.
  6. **Acceptance Check 1 (Requester cannot approve their own stock adjustment):**
     - Verified: Custodian submitting `stock_exception` request cannot approve their own adjustment. Must be decided by an independent custodian.
  7. **Acceptance Check 2 (Over-budget commitments wait for required signoff):**
     - Verified: Downstream expenditure commitment exceeding approved line allocation cannot be inserted without referencing an approved commitment request. Once approved by `finance_lead`, expenditure commitment succeeds.
  8. **Acceptance Check 3 (Every decision includes reason, decider, and authorized scope):**
     - Verified: Every record in `approval_decisions` contains `decided_by = auth.uid()`, non-empty `reason`, `request_version`, and references the authorized scope.
- **Database Hardening Migration:**
  - `supabase/migrations/20261120110000_f38_operational_approvals_workflow.sql`:
    - RPC `public.submit_approval_request(...)`: Authenticated staff submission, validates 1-200 char title, optional summary <= 1000 chars, paired subject table/ID, routes kind (`budget`/`quote`/`commitment` -> `finance_lead`, `stock_exception` -> `rewards_custodian`, `policy_exception`/`emergency_exception` -> `governance`), sets `requested_by = auth.uid()`, starts at status `submitted` v1, emits audit `approval.submitted`.
    - RPC `public.revise_approval_request(...)`: Restricted to requester, requires status `changes_requested`, bumps `request_version = request_version + 1`, resets status to `submitted`, emits audit `approval.revised`.
    - Enhanced RPC `public.decide_approval_request(...)`: Emits in-app notification to `requested_by` upon decision.
- **pgTAP Test Suite 13:**
  - `supabase/tests/database/13_f38_operational_approvals_workflow.test.sql`: 28 planned tests covering all 8 acceptance invariants, 100% passing across all 13 database test suites (405 tests total).
- **Application & UI Deliverables:**
  - `src/features/administration/types/approvals.ts`: Zod schemas `submitApprovalRequestSchema`, `reviseApprovalRequestSchema`, types `SubmitApprovalRequestInput`, `ReviseApprovalRequestInput`, and validation helpers.
  - `src/features/administration/actions/submit-approval-request.ts`: Server Action for submitting operational approval requests.
  - `src/features/administration/actions/revise-approval-request.ts`: Server Action for revising requests with changes requested.
  - `src/features/administration/components/submit-approval-dialog.tsx`: Staff submission modal with kind selector, dynamic routing notice, domain-specific financial/inventory inputs, and optional subject association.
  - `src/features/administration/components/revise-approval-dialog.tsx`: Revision modal for request owners when changes are requested, pre-populating fields and capturing mandatory revision justifications.
  - `src/features/administration/components/approvals-inbox.tsx`: Header "+ New Approval Request" integration and Governed Operational Routing informational banner.
  - `src/features/administration/components/approval-request-detail.tsx`: Contextual W11 Financial parameters card and W09 Stock Exception parameters card.
  - `src/features/administration/components/decision-desk.tsx`: Integrated `ReviseApprovalDialog` triggers and distinct UI states for requesters vs reviewers.
  - `src/features/administration/index.ts`: Barrel exports for new actions and components.
- **Unit Test Suites Authored:**
  - `src/features/administration/__tests__/approvals-workflow.test.ts`: 34 unit tests verifying Zod schemas, operational routing, lifecycle state transitions, revision version bumps, and stale version rejection.
  - `src/features/administration/__tests__/approvals-ui.test.ts`: 26 unit tests verifying UI decision desk modes, recusal banners, financial/inventory parameter formatters, and withdrawal button availability.
- **Quality & Verification Checks:**
  - `npm run check`: ESLint 0 errors, 0 warnings; TypeScript 0 errors; Prettier 100% formatted.
  - `npm run build`: 25/25 routes compiled cleanly with Turbopack.
  - Unit tests: 89 + 34 + 26 + 69 + 48 = 266+ tests passed with 0 failures.

---

## Task 26 — F37 Activate Future Benefits (R37 / S12 / W09 / W12)

- **Date:** 2026-11-20
- **Git Branch:** `feat/auth-session-gate`
- **Objective:** Implement Feature Book F37 "Activate future benefits" across Member Benefit Reservation Desk (`S12` at `/rewards`), Staff Reward Inventory & Future Offers Management Workspace (`W09`), and Logistics Reference Desk (`W12`) using an audit-first, security-first approach that ensures future digital passes and sponsored benefits are activated into inventory only when provider rights and capacity allotments are confirmed, published offers fail closed when Decision D05 is unresolved or terms unapproved, and provider failures produce traceable append-only refunds.
- **Strict Module & Domain Boundaries:**
  1. **Anuruddha (Module 6 & 7):** Primary owner of Wallets, Rewards, Inventory, and Procurement (`src/features/rewards/` and `/rewards`).
  2. **Krishiv (Module 2 & 10):** Integration with Module 10 governance policies (asserting Decision D05 resolution), role-based permissions (`rewards_custodian`, `finance_lead`, `governance`), and audit event emission (`rewards.benefit.proposed`, `rewards.benefit.confirmed`, `rewards.benefit.published`, `rewards.reservation.cancelled`, `rewards.redemption.refunded`).
  3. **Arya (Module 1, 3, 4, 9):** Preserved without interference.
  4. **Dev (Module 5 & 8):** Preserved without interference. Sponsor involvement never changes contribution scoring independence.
- **F37 Acceptance Criteria Matrix & Invariant Verification:**
  1. **Create Proposed Benefit (starts disabled in draft/proposed status):**
     - Proposed benefits start with status `proposed` and initial variant status `draft` with 0 stock (`received_qty = 0`).
     - Check constraint `reward_items_benefit_confirmation_check` strictly prevents items with `kind = 'benefit'` from entering status `confirmed` or `published` unless `provider_confirmed_by` and `provider_confirmed_at` are populated.
     - Ordinary students and unauthorized users cannot propose benefits (enforced with error 42501).
     - Database RPC: `public.propose_future_benefit(name, description, sku, label, vc_price, notes)`. Logs audit event `rewards.benefit.proposed`.
  2. **Confirm Provider Rights & Allotment into Inventory:**
     - Requires authorized staff (`rewards_custodian`, `finance_lead`, or `governance`).
     - Verifies provider rights and sets `provider_confirmed_by = auth.uid()`, `provider_confirmed_at = now()`, and item status to `confirmed`.
     - Increments variant allotment: adds confirmed capacity to `received_qty` via `SECURITY DEFINER` function (satisfying `guard_reward_variant()` which blocks direct API writes to stock counters).
     - Inserts stock movement record `stock_movements` with `movement_type = 'receipt'`.
     - Logs audit event `rewards.benefit.confirmed`.
     - Database RPC: `public.confirm_future_benefit(item_id, variant_id, allotment_qty, notes)`.
  3. **Approve Terms, VC Price, Hold Duration, and Cancellation Policy:**
     - Terms defined in `public.reward_offer_terms` with versioning, hold duration, cancellation rules, and exchange policies.
     - Zero free passes check: check constraint `reward_variants_published_price_check` ensures variants cannot be published without a strictly positive `vc_price`.
  4. **Publish Confirmed Offer (Decision D05 Gate):**
     - Publication asserts Decision `D05` ("Reward offer publication without terms") is resolved in `policy_decisions`.
     - Asserts `offer_terms_id` references an approved terms record (`status = 'approved'`).
     - Trigger `guard_reward_publication()` and RPC `publish_future_benefit` fail closed if D05 is unresolved.
     - UI surfaces clear amber warning when D05 is open, preventing deceptive reservation attempts.
     - When prerequisites are met, sets item status to `published` and variant status to `published`.
     - Logs audit event `rewards.benefit.published`.
     - Database RPC: `public.publish_future_benefit(item_id, offer_terms_id)`.
  5. **Fulfill or Refund Through Normal Request Flow:**
     - Active students reserve passes via existing `public.reserve_reward(p_variant_id, p_request_id)`.
     - Idempotent: duplicate reservations with identical `request_id` return the original reservation without double-holding VC.
     - Acceptance Check 1: Unconfirmed passes (`status != 'published'`) cannot be reserved.
     - Acceptance Check 2: Available seat count strictly equals `received_qty - reserved_qty - fulfilled_qty`. Once capacity reaches 0, variant is sold out and reservation is blocked.
     - Acceptance Check 3: Provider failure produces a traceable append-only refund:
       - Unfulfilled reservations: releases active VC hold (`vc_holds.status = 'released'`), marks reservation status `failed`, logs audit event `rewards.reservation.cancelled`.
       - Fulfilled redemptions: invokes `public.refund_redemption()`, which creates an append-only reversal in `public.vc_transactions` referencing the original redemption debit, marks reservation status `refunded`, and logs audit event `rewards.redemption.refunded`.
     - Database RPC: `public.process_benefit_provider_failure(reservation_id, reason)`.
- **Database Hardening Migration:**
  - `supabase/migrations/20261120100000_f37_future_benefits_activation.sql`:
    - Performance indexes: `reward_items_kind_status_idx`, `reward_reservations_variant_status_idx`.
    - RLS read policies: enabled `governance` role select access on `reward_items`, `reward_variants`, and `reward_reservations`.
    - Command RPCs: `propose_future_benefit`, `confirm_future_benefit`, `publish_future_benefit`, `process_benefit_provider_failure`.
- **Application & UI Deliverables:**
  - `src/features/rewards/types/benefits.ts`: Zod schemas and TypeScript models.
  - `src/features/rewards/queries/`: `getPublishedBenefits`, `getFutureBenefitsAdmin`, `getBenefitTerms`, `getMemberBenefitReservations`, `getMemberWallet`.
  - `src/features/rewards/actions/`: `proposeFutureBenefit`, `confirmFutureBenefit`, `publishFutureBenefit`, `reserveFutureBenefit`, `processBenefitProviderFailure`.
  - `src/features/rewards/components/`: `BenefitCard`, `BenefitDetailModal`, `ReserveBenefitDialog`, `FutureBenefitsTable`, `ProposeBenefitDialog`, `ConfirmBenefitDialog`, `PublishBenefitDialog`, `ProviderFailureDialog`, `MemberReservationsList`, `RewardsHub`.
  - `src/app/(dashboard)/rewards/page.tsx`: Protected `/rewards` dashboard route.
  - `src/features/rewards/index.ts`: Barrel exports.
- **Testing & Verification:**
  - `supabase/tests/database/12_f37_future_benefits_activation.test.sql`: 28 pgTAP subtests covering all roles, constraints, triggers, and failure modes.
  - **All 12 database test suites (377 tests total) passed with 100% success.**
  - `src/features/rewards/__tests__/benefits.test.ts`: 15 unit tests passed.
  - `src/features/rewards/__tests__/benefits-ui.test.ts`: 5 unit tests passed.
  - Full feature unit test suite: 61 tests passing across 5 suites.
  - `npm run check`: Lint (0 warnings, 0 errors), TypeScript (`next typegen && tsc --noEmit` 0 errors), Prettier format check (0 errors).
  - `npm run build`: Production build succeeded in 1.5s with all 25 routes generated.

---

## Task 25 — F36 Manage Personal & System Settings (X02 / A08)

- **Date:** 2026-11-20
- **Git Branch:** `feat/auth-session-gate`
- **Objective:** Implement Feature Book F36 "Manage personal and system settings" across Personal Settings Desk (`X02` at `/settings/profile`) and Platform Admin / System Settings Desk (`A08` at `/settings/system`) using an audit-first, security-first approach that separates individual user preferences from system infrastructure configuration.
- **Strict Module & Domain Boundaries:**
  1. **Arya (Module 1, 3, 4, 9):** User-facing personal settings (profile display fields, notification category preferences, linked identity cards, active sessions overview) under `src/features/identity/` and `/settings/profile`.
  2. **Krishiv (Module 2 & 10):** System/governance settings portion of F36 (platform settings table, technical configuration, system health diagnostics, secret redaction, revision history, export) under `src/features/administration/` and `/settings/system`.
  3. **Dev (Module 5 & 8):** Untouched.
  4. **Anuruddha (Module 6 & 7):** Untouched.
- **F36 Acceptance Criteria Matrix & Invariant Verification:**
  1. **Edit Own Profile & Notification Preferences (X02):**
     - Display profile edits (`full_name`, `display_name`, `avatar_url`, `bio`) are strictly decoupled from verified identity (`institutional_identities`, `github_accounts`) and membership (`cohort_memberships`, `role_grants`). Users cannot alter their email, verification status, institutional affiliation, or roles via the profile form.
     - Cross-user profile modifications are blocked at the RLS layer (`profiles.id = auth.uid()`).
     - Notification preferences: Configurable across 5 standard categories (`announcements`, `learning_progress`, `mentorship`, `reviews`, `rewards`).
     - **Decision D09 Governance Gate:** Decision `D09` (`Notification channels`) is currently `open`. In-app notification preferences are fully configurable; toggling email notifications fails closed with a clear explanation until D09 is resolved. Fixed underlying database function `private.guard_external_channel()` to cleanly separate table triggers (`notification_deliveries` vs `notification_preferences`).
  2. **Review Identity Links & Active Sessions (X02):**
     - **Identity Links:** Read-only inspection cards for institutional identity (roll number, domain, student/staff type, verification timestamp) and GitHub account (username, immutable GitHub user ID). Explicit notice explaining that identity changes require formal re-verification; direct in-place editing is completely forbidden.
     - **Active Sessions:** Audited provider capabilities. Supabase Auth (GoTrue) does not expose remote hardware device registries or per-device IP logs to client applications. Documented this limitation transparently without fabricating session or device lists. Implemented `signOut({ scope: 'others' })` for revoking all other active device sessions and `signOut({ scope: 'global' })` for terminating all sessions across all devices.
  3. **Admin Reviews Technical Configuration & Health (A08):**
     - **System Health Diagnostics:** Live status monitoring across Database (connection latency query), Auth (GoTrue connectivity and session policy), Storage (bucket availability and privacy checks), and Governance (D01–D12 decision resolution status).
     - **Settings Inventory:** Grouped into 5 namespaces (`app`, `features`, `integrations`, `notifications`, `security`) with search, namespace filtering, and pagination.
     - **Secret Redaction Invariant:** Key-level regex (`system_settings_no_secrets_check`) and value-level regex (`system_settings_value_no_secrets_check`) check constraints guarantee that passwords, tokens, API keys, service role keys, and private keys can never be stored in `system_settings`. Secrets live exclusively in server environment variables.
  4. **Apply Authorized Changes with Audit Record & Integration Pre-Flight (A08):**
     - Authorization: Restricted to `platform_admin`; governance auditors have read-only inspection access; ordinary members have zero access.
     - **Pre-Flight Integration Testing:** Config validation runs pre-flight tests before applying changes. If pre-flight validation fails, the mutation is aborted and the previous configuration is strictly preserved.
     - **Revision History:** Every setting update automatically creates a historical record in `public.system_setting_revisions` capturing `changed_by`, `previous_value`, and `new_value`. Revisions are immutable (updates forbidden by trigger).
     - **Audit Logging:** Database trigger `private.audit_row_change()` logs all setting mutations to `public.audit_events` with actor ID and state diff.
     - **Sanitized Export:** Export modal provides sanitized JSON and CSV exports with explicit credential protection and actor attribution.
- **Database Hardening Migration:**
  - `supabase/migrations/20261120090000_f36_settings_and_system_configuration.sql`:
    - Fixed `private.guard_external_channel()` branching so `notification_deliveries` evaluates `new.channel` and `notification_preferences` evaluates `new.email_enabled`.
    - Added check constraint `system_settings_value_no_secrets_check` ensuring `value::text !~* '(service_role|bearer\s+[a-z0-9_-]{20,}|BEGIN (RSA|OPENSSH|EC) PRIVATE KEY)'`.
    - Added trigger `system_settings_set_updated_at` before update on `public.system_settings`.
    - Added trigger `system_settings_audit` after insert or update on `public.system_settings` executing `private.audit_row_change()`.
    - Added RLS read policies for `governance` on `system_settings` and `system_setting_revisions`.
    - Created lookup index `system_setting_revisions_lookup_idx`.
    - Seeded standard non-secret configuration keys: `app.maintenance_mode`, `app.session_policy`, `features.public_registration_open`, `features.showcase_public_visibility`, `integrations.github_api_config`, `integrations.email_gateway_config`, `notifications.digest_policy`.
- **Application & UI Deliverables:**
  - `src/features/identity/types/preferences.ts`: Zod schemas and TypeScript models for `NotificationPreferenceItem`, `SessionInfo`.
  - `src/features/identity/queries/get-notification-preferences.ts`: Server query resolving 5 categories with defaults and D09 resolution status.
  - `src/features/identity/queries/get-user-sessions.ts`: Resolves current session info and transparent provider architecture notice.
  - `src/features/identity/actions/update-notification-preferences.ts`: Server action validating inputs, asserting D09 for email, and updating preferences under user JWT.
  - `src/features/identity/actions/revoke-sessions.ts`: Server action calling `signOut({ scope: 'others' })` and `signOut({ scope: 'global' })`.
  - `src/features/identity/components/notification-preferences-form.tsx`: Category toggles with Decision D09 hold indicators and clear explanations.
  - `src/features/identity/components/active-sessions-card.tsx`: Session overview card, provider capability notice, and revocation modal triggers.
  - `src/app/(dashboard)/settings/profile/page.tsx`: Updated with sub-navigation, profile form, identity cards, notification preferences form, and active sessions card.
  - `src/features/administration/types/system.ts`: Zod schemas and models for `SystemSettingItem`, `SystemSettingRevisionItem`, `SystemHealthReport`, `IntegrationTestResult`.
  - `src/features/administration/queries/get-system-settings.ts`: Retrieves non-secret system settings with updater names and revision counts.
  - `src/features/administration/queries/get-system-health.ts`: Live health checks across database (latency), auth, storage, and governance status (D01–D12).
  - `src/features/administration/actions/test-system-integration.ts`: Pre-flight integration test validator.
  - `src/features/administration/actions/update-system-setting.ts`: Enforces secret rejection, pre-flight test failure abort (preserving previous config), and updates `system_settings`.
  - `src/features/administration/actions/get-system-setting-revisions.ts`: Server action returning full revision history.
  - `src/features/administration/actions/export-system-settings.ts`: Sanitized JSON and CSV export without secret credentials.
  - `src/features/administration/components/system-health-card.tsx`: Status panel for DB latency, Auth, Storage, and Governance.
  - `src/features/administration/components/setting-edit-dialog.tsx`: Modal for editing JSON configuration with "Test Integration Pre-flight" button.
  - `src/features/administration/components/setting-revisions-dialog.tsx`: Modal inspecting historical revisions and value diffs.
  - `src/features/administration/components/system-export-dialog.tsx`: Safe configuration export modal.
  - `src/features/administration/components/system-settings-view.tsx`: Platform Admin / System Settings desk (A08) view with search, namespace tabs, health card, and action modals.
  - `src/app/(dashboard)/settings/system/page.tsx`: Protected A08 page checking `platform_admin` / `governance` roles.
  - `src/features/identity/index.ts` & `src/features/administration/index.ts`: Updated barrel exports.
- **Testing & Verification:**
  - `supabase/tests/database/11_f36_settings_and_system_configuration.test.sql`: 24 pgTAP subtests covering secret rejection, value secret rejection, ordinary student read/write denial, platform admin permissions, governance read permissions and mutation blocking, revision tracking, audit event generation, delete/update immutability triggers, notification preferences isolation, D09 fail-closed protection, display profile updates and isolation, and identity link read-only protection.
  - **All 11 database test suites (349 tests total) passed with 100% success.**
  - `src/features/identity/__tests__/preferences.test.ts`: 11 unit tests passing.
  - `src/features/administration/__tests__/system.test.ts`: 10 unit tests passing.
  - `src/features/administration/__tests__/system-ui.test.ts`: 4 unit tests passing.
  - Total: 25 unit tests passing.
  - `npm run check`: ESLint, TypeScript, and Prettier checks passed with 0 errors.
  - `npm run build`: Production Next.js Turbopack build succeeded with 0 errors across all 24 routes.

---

## Task 24 — F35 Continue After Graduation & Alumni Desk (S16 / A01)

- **Date:** 2026-11-20
- **Git Branch:** `feat/auth-session-gate`
- **Objective:** Implement Feature Book F35 "Continue after graduation" across Student / Graduate Desk (`S16`) and Programme Director / Cohort Configuration Desk (`A01`), using an audit-first, security-first approach to preserve contribution history and balances while moving graduates into the continuing community.
- **Strict Module & Domain Boundaries:**
  1. **Dev (Module 8 - Portfolio, Recognition, Alumni):** Student and graduate desk (`S16`), alumni status queries, directory opt-in actions, alumni dashboard (`src/features/portfolio/`, `/alumni`).
  2. **Krishiv (Module 10 - Cohort Configuration & Governance):** Cohort membership lifecycle, graduation execution RPC and server action, cohort member inspection tab, graduation signing dialog (`src/features/administration/`, `/settings/cohorts/[id]`).
  3. **Arya (Module 1, 3, 4, 9):** Public showcase, learning curriculum, mentorship pods. Untouched.
  4. **Anuruddha (Module 6 & 7):** Wallets, XP/VC transactions, rewards inventory. Verified append-only preservation; untouched.
- **F35 Acceptance Criteria Matrix & Invariant Verification:**
  1. **Complete Learning Outcome & Handover:**
     - `public.complete_graduation` RPC mandates substantive `p_learning_outcome` (10..2000 characters) and historical or current `p_handover_completed_at` (`<= now()` and `>= joined_at`).
     - Future handover dates and backdates preceding cohort enrollment are strictly rejected (SQLSTATE `22023`).
  2. **Transition Membership to `graduated` with Immutability Invariant:**
     - Graduation transitions `cohort_memberships.status` to `'graduated'` and populates `graduated_at`.
     - Database trigger `guard_membership()` strictly forbids reversing `'graduated'` status back to `'active'`, `'paused'`, or `'withdrawn'` (SQLSTATE `P0001`).
     - Creates immutable `public.graduation_records` row and automatically triggers `public.alumni_memberships` row creation.
  3. **Preserve Account, XP, and VC History (Zero Ledger Resets):**
     - Each student has exactly one `public.wallets` record keyed to `user_id` for life, completely decoupled from cohort cycles.
     - Lifetime XP is calculated from immutable `public.xp_transactions` and remains 100% persistent and non-spendable.
     - Available VC equals posted VC minus active holds (`wallets.posted_vc - wallets.active_holds_vc`). Graduation never silently confiscates or zeroes balances.
  4. **Apply Published Alumni Eligibility & D12 Governance Gate:**
     - Verified that decision `D12` (`graduate_terms`) governs alumni eligibility and college-exit terms.
     - If `D12` is unresolved (`open`), graduation execution fails closed (SQLSTATE `P0001`), preventing arbitrary or unapproved graduation terms.
     - When resolved via an approved `graduate_terms` policy version, graduation binds the active `policy_version_id` to the graduation record.
     - Published terms (`redemption_window_days`, `benefits`, `vc_retention`) are displayed transparently on the S16 Alumni Desk.
  5. **Separate Admission of Subsequent Cohorts:**
     - Admitting new first-year cohort students creates distinct `cohort_memberships` rows under new cohort IDs.
     - Prior graduates' wallet IDs, lifetime XP, and VC balances are unaffected by subsequent admissions.
  6. **Privilege Separation (Zero Automatic Mentor Roles):**
     - Graduation creates an alumni membership only; it **never** grants `mentor` or `pod_mentor` roles in `public.role_grants`.
     - Alumni wishing to mentor must undergo an independent role request and governance approval cycle (`request_role_grant` / `decide_role_grant`).
  7. **Two-Person Separation of Duties:**
     - `complete_graduation` RPC enforces `actor <> user_id` (SQLSTATE `42501`), preventing students from self-signing graduation.
     - Requires `curriculum_lead` or `governance` authority scoped to the cohort.
  8. **Alumni Directory Privacy & Consent:**
     - Graduates control their visibility in the alumni directory via `updateDirectoryOptIn` (`alumni_memberships.directory_opt_in`).
     - Enforced via RLS: only the alumni user can update their opt-in preference; non-graduates cannot access directory opt-in.
- **Database Hardening Migration:**
  - `supabase/migrations/20261119210000_f35_graduation_and_alumni_hardening.sql`:
    - Hardened `public.complete_graduation` RPC with input validation, independent signer enforcement, D12 assertion, policy version binding, and `membership.graduated` audit logging.
    - Updated RLS on `alumni_memberships` to allow curriculum leads and governance staff scoped read access while preserving graduate self-read/update.
    - Added composite and unique indexes on `graduation_records` and `alumni_memberships`.
- **Application & UI Deliverables:**
  - `src/features/portfolio/types/alumni.ts`: Zod schemas and TypeScript models for alumni status, balances, published terms, and opt-in toggles.
  - `src/features/portfolio/queries/get-alumni-status.ts`: Comprehensive server query resolving membership, credential, wallet balances, published terms, and mentor role presence.
  - `src/features/portfolio/actions/update-directory-opt-in.ts`: RLS-enforced server action for directory opt-in.
  - `src/features/portfolio/components/alumni-dashboard.tsx`: S16 Student/Graduate desk displaying credential, balances preservation metrics, published terms, opt-in toggle, and mentor separation notices.
  - `src/app/(dashboard)/alumni/page.tsx`: Protected route for the S16 Alumni Desk.
  - `src/features/administration/queries/get-cohort-members.ts`: Staff query retrieving cohort members, academic years, statuses, graduation credentials, and alumni links.
  - `src/features/administration/actions/complete-graduation.ts`: Server action calling `complete_graduation` RPC with error sanitization.
  - `src/features/administration/components/graduate-member-dialog.tsx`: Staff modal for signing graduation with learning outcome, handover date, and D12 status notice.
  - `src/features/administration/components/cohort-members-tab.tsx`: Cohort member table with status filtering, search, graduation modal trigger, and credential inspection.
  - `src/features/administration/components/cohort-detail-view.tsx`: Updated with new Members tab and member counter.
  - `src/app/(dashboard)/settings/cohorts/[id]/page.tsx`: Integrated members data and graduation capabilities into cohort detail page.
- **Testing & Verification:**
  - `supabase/tests/database/10_f35_graduation_and_alumni.test.sql`: 22 pgTAP subtests covering D12 fail-closed protection, self-graduation denial, unauthorized actor denial, date/length validation, valid graduation execution, duplicate graduation prevention, status reversal immutability, wallet/XP preservation, mentor grant absence, subsequent cohort independence, and RLS isolation.
  - **All 10 database test suites (325 tests total) passed with 100% success.**
  - `src/features/portfolio/__tests__/alumni.test.ts`: 19 domain unit tests passing.
  - `src/features/portfolio/__tests__/alumni-ui.test.ts`: 13 UI logic unit tests passing.
  - `npm run check`: ESLint, TypeScript, and Prettier checks passed with 0 errors.
  - `npm run build`: Production Next.js Turbopack build succeeded with 0 errors.

---

## Task 23 — F34 Audit Trail & Provenance Inspection (A07)

- **Date:** 2026-11-19
- **Git Branch:** `feat/auth-session-gate`
- **Objective:** Perform an audit-first investigation into Feature Book F34 (A07) "Inspect the audit trail" requirements, evaluate existing DB audit infrastructure and residual concerns from F33 (approval payload binding and resumability semantics), close any gaps via a hardened database migration and full application layer (queries, actions, types, sanitization, export, UI inbox/timeline/dialogs), and add comprehensive pgTAP and unit test suites.
- **Strict Module & Domain Boundaries:**
  1. **Krishiv (Module 2 & 10):** Identity, Access Control, Governance, and Operations Audit Trail (`src/features/administration/` under `A07`).
  2. **Dev (Module 5 & 8):** GitHub contributions and student portfolio items. Untouched.
  3. **Arya (Module 1, 3, 4, 9):** Public showcase, learning curriculum, mentorship pods, and peer reviews. Untouched.
  4. **Anuruddha (Module 6 & 7):** Wallets, XP/VC transactions, rewards inventory, and capstones. Untouched.
- **F33 Residual Verification Outcomes:**
  1. **Approval Payload Binding:** Verified that approval is structurally and cryptographically bound to the exact staged payload via `source_checksum` SHA-256 and `private.guard_import_job_rows_mutation()` trigger. Any modification to staged rows after validation demotes the job back to `draft`, and changes when `approved`, `running`, or `completed` are rejected with SQLSTATE `42501`.
  2. **Resumable Execution Semantics:** Verified that `execute_import_job` selectively queries `status in ('pending', 'failed')`, executes target upserts idempotently, tracks granular row checkpoints in `import_jobs.checkpoint jsonb`, and preserves completed batches on partial failure.
- **F34 Audit Findings & Closed Implementation Gaps:**
  1. **Append-Only Immutability Invariant:**
     - Verified `audit_events_forbid_change` before update or delete on `public.audit_events`.
     - Confirmed there is no `INSERT` policy on `public.audit_events` for `authenticated` or `anon`. Application clients cannot forge or tamper with audit records directly.
  2. **Actor & Timestamp Authenticity:**
     - Verified that `private.record_audit()` uses `(select auth.uid())` and server `now()`. Clients cannot spoof `actor_id` or `occurred_at`.
     - Trigger `private.audit_row_change()` reliably captures all changes on `role_grants`, `approval_decisions`, and other governance objects.
  3. **Role Authorization & Cohort Boundary Isolation:**
     - Updated RLS policy `audit events: governance and admin read audit scope` to permit `governance` and `platform_admin`.
     - Enforced cohort boundary isolation via `private.has_role(array['governance', 'platform_admin'], cohort_id)`. Cohort-scoped auditors cannot access out-of-cohort events. Global governance members can inspect global events (`cohort_id is null`) and all cohorts.
  4. **Deterministic Ordering & Query Performance:**
     - Added composite indexes (`audit_events_scope_ordering_idx`, `audit_events_entity_ordering_idx`, `audit_events_actor_ordering_idx`, `audit_events_action_ordering_idx`) on `(cohort_id, occurred_at desc, id desc)`.
     - Ensured deterministic pagination for events that share the same transaction timestamp.
  5. **Data Sanitization & Credential Protection:**
     - Implemented `sanitizeAuditMetadata` in `src/features/administration/utils/audit-sanitizer.ts`.
     - Recursively redacts keys matching sensitive patterns (passwords, tokens, secret keys, hashes, auth cookies, session signatures).
  6. **Provenance & Linked Correction Traversal:**
     - Built `resolveSourceDecision` and `resolveLinkedCorrection` in `get-audit-event-detail.ts`.
     - Provides bi-directional navigation between administrative decisions, ledger adjustments (`wallets`, `xp_transactions`, `vc_transactions`), and superseding/reversal records.
  7. **Audited & Bounded Export:**
     - Implemented server action `exportAuditTrail` supporting CSV and JSON formats.
     - Strictly applies the caller's authorized scope and filters, bounds export size to a maximum of 1,000 records, sanitizes metadata, and records an audit log event (`audit_events.export`).
  8. **Design-Aligned Management UI:**
     - Built `AuditInbox`, `AuditFilterBar`, `AuditTimelineTable`, `AuditEventDetailDialog`, and `AuditExportDialog` in `src/features/administration/components/`.
     - Added protected dashboard page at `/settings/audit` with role validation, breadcrumb navigation, and filter persistence.
- **Database Hardening Migration Added:**
  - `supabase/migrations/20261119200000_f34_audit_trail_hardening.sql`
- **Database & Application Test Coverage:**
  - `supabase/tests/database/09_f34_audit_trail.test.sql`: 15 pgTAP tests (immutability triggers, direct insert rejection, anon denial, student/mentor 0-row read denial, governance read scope, cohort isolation, trigger logging, DB timestamps, ledger immutability, deterministic ordering, and credential exclusion).
  - All 9 database test suites (303 subtests total) passed with 100% success.
  - `src/features/administration/__tests__/audit.test.ts`: 21 unit tests passing.
  - `src/features/administration/__tests__/audit-ui.test.ts`: 27 unit tests passing.
- **Verification Outcomes:**
  - `npm run check`: ESLint, TypeScript, and Prettier checks passed with 0 errors.
  - `npm run build`: Production Next.js Turbopack build succeeded with 0 errors.
  - `npm run db:test`: All 9 pgTAP test suites passed with 0 failures.

---

## Task 22A — F33 Acceptance Criteria Audit & Gap Closure

- **Date:** 2026-11-19
- **Git Branch:** `feat/auth-session-gate`
- **Objective:** Perform a rigorous, evidence-driven acceptance criteria audit against the Feature Book F33 / A06 specification and close all confirmed architectural, database, and application layer gaps without modifying Dev's GitHub import pipeline or redesigning the feature.
- **Audit Findings & Closed Gaps:**
  1. **Gap A (Gift & Merchandise Planning Proposals):**
     - _Issue:_ F33 requires planned gift quantities to import as draft proposals (`inventory_plans`) with the strict invariant that planned merchandise never becomes received or redeemable stock without physical receipt/fulfillment. `inventory_plan` was defined in the DB enum but was unimplemented in `execute_import_job`, parser, schema, and UI.
     - _Resolution:_ Added `inventoryPlanRowSchema` to `imports.ts`, parser branch to `import-parser.ts`, variant lookup to `create-import-job.ts`, and full execution logic in `execute_import_job(p_job_id)`. Inserts into `public.inventory_plans` with `on conflict (source_import_job_id, variant_id) do update`. Verified that `available_qty` and `received_qty` in `reward_variants` remain strictly 0.
  2. **Gap B (Resumable Partial Failure Execution):**
     - _Issue:_ F33 specifies that partial failures must record results and reconcile failures using a resumable job record. Previously, `execute_import_job` strictly rejected jobs unless `status = 'approved'`, making partially failed jobs un-resumable.
     - _Resolution:_ Upgraded `execute_import_job` to accept both `'approved'` and `'partially_failed'` states. Implemented a resumable loop processing only `status in ('pending', 'failed')` staged rows. Added real-time row progress checkpoints to `import_jobs.checkpoint jsonb` tracking `last_row_number`, `batch_applied`, `batch_failed`, `batch_skipped`, and `previously_applied`.
  3. **Gap C (Staged Row Tamper Guard Trigger):**
     - _Issue:_ Staged rows could theoretically be modified after validation or approval without invalidating the job state.
     - _Resolution:_ Created database trigger `private.guard_import_job_rows_mutation()` on `public.import_job_rows`. Strictly forbids any payload or structural mutation once an import job is `approved`, `running`, or `completed` (raises 42501). Automatically demotes `validated` jobs back to `draft` if staged rows are modified prior to approval.
  4. **Gap D (Concurrency Protection & Separation of Duties):**
     - _Issue:_ Concurrent executions on the same job could conflict, and separation of duties required zero unresolved conflicts prior to approval.
     - _Resolution:_ Added row locking `FOR UPDATE` and explicit check raising an error if `status = 'running'`. Hardened `approve_import_job` to reject approval if unresolved conflicts (`action = 'conflict'`) or zero rows exist, while maintaining `approved_by <> requested_by`.
- **Database Hardening Migration Added:**
  - `supabase/migrations/20261119190000_f33_resumable_and_gift_imports.sql`
- **Database & Application Test Coverage:**
  - `supabase/tests/database/08_f33_import_pipeline.test.sql`: Expanded to 28 planned pgTAP tests (all 28 passed; all 288 tests across 8 suites pass 100%).
  - `src/features/administration/__tests__/imports.test.ts`: 23 unit tests passing.
  - `src/features/administration/__tests__/imports-ui.test.ts`: 19 unit tests passing.
- **Verification Outcomes:**
  - `npm run check`: ESLint, TypeScript, and Prettier checks passed with 0 errors.
  - `npm run build`: Production Next.js Turbopack build succeeded with 0 errors.
  - `npm run db:test`: All 8 pgTAP test suites passed with 0 failures.

---

## Task 22 — F33 Programme and Cohort Import Pipeline (A06)

- **Date:** 2026-11-19
- **Git Branch:** `feat/auth-session-gate`
- **Objective:** Implement assigned F33 scope for structured programme and cohort data ingestion workflows (Desk A06 / Feature Book F33), covering source & type configuration, Zod input validation, dry-run diff previewing, two-person separation of duties approval, and idempotent atomic execution into target domain tables.
- **Strict Module & Domain Boundaries:**
  1. **Krishiv (Module 10):** Programme, curriculum, and cohort data ingestion (`cohort_days`, `cohort_phases`, `sessions`, admissions planning) and administrative control desk (`src/features/administration/` under `A06`).
  2. **Dev (Module 5):** GitHub import and contribution sync pipelines (`F12`, `F33` repo/PR sync). Preserved untouched.
  3. **Arya (Module 3 & 4):** Student roadmap and learning session UX (`src/features/learning/`, `src/features/mentorship/`). Preserved untouched.
- **Architectural & Security Controls Enforced:**
  1. **Two-Person Approval Rule (Separation of Duties):**
     - Hardened command RPC `public.approve_import_job(p_job_id uuid)` enforces `approved_by <> requested_by`. The requester of an import job cannot approve their own job.
     - Both requester and approver must possess active `governance` or `curriculum_lead` role grants.
  2. **Atomic & Idempotent Live Execution:**
     - Command RPC `public.execute_import_job(p_job_id uuid)` operates within an atomic transaction.
     - Re-importing curriculum plans updates matching days/phases/sessions rather than duplicating them (`ON CONFLICT (cohort_id, day_number) DO UPDATE...`).
     - Every inserted or updated record stores `source_import_job_id` for immutable provenance and audit trails.
  3. **Row-Level Previews & Reconciliation:**
     - Client and server parsers compute content SHA-256 checksums and diff the incoming batch against existing database records to classify each row as `create`, `update`, `skip`, or `conflict`.
     - Internal batch duplicates (duplicate day numbers or session codes) fail closed before staging.
  4. **Strict Text Sanitization & Privilege Safeguards:**
     - Text payloads cannot grant roles or execute instructions.
     - Planned inventory items never become received or redeemable stock without finance/ops fulfillment (preserving F21 boundary).
- **Components & Artifacts Implemented:**
  - **Database Hardening Migration:** `supabase/migrations/20261119180000_f33_import_pipeline_hardening.sql`
    - RLS update policies on `public.import_jobs` for staging and validation.
    - RLS insert/update/delete policies on `public.import_job_rows` for draft/validated jobs.
    - Command RPC `public.cancel_import_job(p_job_id uuid, p_reason text)` with audit logging.
    - Command RPC `public.execute_import_job(p_job_id uuid)` with atomic upserts, row-level status recording, and `private.record_audit('import.executed')`.
  - **pgTAP Test Suite:** `supabase/tests/database/08_f33_import_pipeline.test.sql` (18 subtests covering unauthenticated rejection, student rejection, drafting, row staging, validation, separation of duties, idempotent re-importing, and cancellation).
  - **Types & Validators:** `src/features/administration/types/imports.ts`
  - **Parsing & Preview Utilities:** `src/features/administration/utils/import-parser.ts`
  - **Data Access Queries:**
    - `src/features/administration/queries/get-admin-import-jobs.ts`
    - `src/features/administration/queries/get-import-job-detail.ts`
  - **Server Actions:**
    - `src/features/administration/actions/create-import-job.ts`
    - `src/features/administration/actions/approve-import-job.ts`
    - `src/features/administration/actions/execute-import-job.ts`
    - `src/features/administration/actions/cancel-import-job.ts`
  - **UI Components:**
    - `src/features/administration/components/import-status-badge.tsx`
    - `src/features/administration/components/import-job-card.tsx`
    - `src/features/administration/components/create-import-dialog.tsx`
    - `src/features/administration/components/approve-import-dialog.tsx`
    - `src/features/administration/components/execute-import-dialog.tsx`
    - `src/features/administration/components/cancel-import-dialog.tsx`
    - `src/features/administration/components/import-detail-view.tsx`
    - `src/features/administration/components/imports-inbox.tsx`
  - **Pages & Navigation:**
    - `src/app/(dashboard)/settings/imports/page.tsx` (Desk A06 main surface)
    - `src/app/(dashboard)/settings/imports/[id]/page.tsx` (Single job inspector and reconciliation desk)
    - Subnav cross-linking on `/settings/cohorts`, `/settings/policies`, `/settings/roles`, and `/approvals`.
- **Verification Outcomes:**
  - `npm run db:test`: All 8 pgTAP test suites (278 tests) PASS 100%.
  - Unit tests: `imports.test.ts` (20 tests) and `imports-ui.test.ts` (18 tests) PASS.
  - Regression unit tests: All test suites in `src/features/*/__tests__/*.test.ts` PASS.
  - `npm run check` (ESLint, Prettier, TypeScript `next typegen && tsc --noEmit`): 0 errors, 0 warnings.
  - `npm run build`: Production build completed cleanly with all 21 static/dynamic routes.

---

## Task 21 — F30 Cohort Configuration & Management (A01 / S02)

- **Date:** 2026-11-19
- **Git Branch:** `feat/auth-session-gate`
- **Objective:** Implement assigned F30 Cohort Configuration & Management scope based on the Feature Book (F30 / A01 / S02), covering cohort lifecycle settings, academic year intake rules, calendar schedules and day mappings, track enrollment capacities, administrative controls, and calendar pause management.
- **Architectural & Design Principles Enforced:**
  1. **Strict Module Ownership Split:**
     - Module 10 (Krishiv): Administrative cohort settings, intake eligibility, calendar approvals, track capacity allocation, and desk surfaces (`src/features/administration/` under `A01` and `S02`).
     - Module 3 & 4 (Arya): Student roadmap, session detail, daily missions, and mentorship UX (`src/features/learning/`, `src/features/mentorship/`) preserved untouched.
  2. **Intake Eligibility Database Rule:**
     - Cohort 01 permits a mixed Year 1 and Year 2 intake; later cohorts (intake > 1) admit first-year students only per database check constraint `cohorts_later_intakes_first_year_check`.
  3. **Launch Gate D03 (Operational Timezone):**
     - Decision D03 remains unratified and open. UI and server actions surface D03 status transparently and gate live calendar approvals / active transitions until Governance resolves D03 in the policy catalogue.
  4. **Separation of Duties:**
     - The drafter of a calendar version cannot approve their own calendar. Pre-checks in server action and UI enforce recusal with actionable guidance.
  5. **Continuity & Append-Only Guarantees:**
     - Pausing a cohort produces revised calendar dates and pause records without modifying or erasing any student submissions, milestone evidence, or earned contribution XP/VC balances.
- **Components & Artifacts Implemented:**
  - **Types & Zod Schemas:** `src/features/administration/types/cohorts.ts`
  - **Data Access Queries:**
    - `src/features/administration/queries/get-admin-cohorts.ts`
    - `src/features/administration/queries/get-cohort-detail.ts`
    - `src/features/administration/queries/get-cohort-schedule.ts`
  - **Server Actions:**
    - `src/features/administration/actions/create-cohort.ts`
    - `src/features/administration/actions/update-cohort-settings.ts`
    - `src/features/administration/actions/draft-calendar-version.ts`
    - `src/features/administration/actions/add-calendar-pause.ts`
    - `src/features/administration/actions/approve-cohort-calendar.ts`
    - `src/features/administration/actions/update-cohort-track-capacity.ts`
    - `src/features/administration/actions/transition-cohort-status.ts`
  - **UI Components:**
    - `src/features/administration/components/cohort-status-badge.tsx`
    - `src/features/administration/components/cohort-card.tsx`
    - `src/features/administration/components/create-cohort-dialog.tsx`
    - `src/features/administration/components/draft-calendar-dialog.tsx`
    - `src/features/administration/components/add-pause-dialog.tsx`
    - `src/features/administration/components/approve-calendar-dialog.tsx`
    - `src/features/administration/components/pause-cohort-dialog.tsx`
    - `src/features/administration/components/cohorts-inbox.tsx`
    - `src/features/administration/components/cohort-detail-view.tsx`
  - **Pages & Navigation:**
    - `src/app/(dashboard)/settings/cohorts/page.tsx`
    - `src/app/(dashboard)/settings/cohorts/[id]/page.tsx`
    - Subnav integration in `/settings/policies` and `/settings/roles`.
- **Verification & Test Outcomes:**
  - `src/features/administration/__tests__/cohorts.test.ts`: 33/33 tests passed (100%).
  - `src/features/administration/__tests__/cohorts-ui.test.ts`: 18/18 tests passed (100%).
  - Total Unit Test Suite: 9 test suites, 370/370 tests PASSED across all modules.
  - Quality Pipeline:
    - `npm run check` (ESLint, TypeScript `next typegen && tsc --noEmit`, Prettier): Passed with 0 errors and 0 warnings.
    - `npm run build` (Next.js Turbopack): Production build completed successfully across all 20 routes.

---

## Task 20 — F32 Policy Management UI (Design-Aligned Implementation)

- **Date:** 2026-11-19
- **Git Branch:** `feat/auth-session-gate`
- **Objective:** Implement the complete F32 Policy Management frontend UI, seamlessly integrating with the hardened F32 database and application layer while strictly maintaining design, typography, color tokens, and layout consistency with Arya's Module 1 public website and the established dashboard design system.
- **Design Alignment & Components Implemented:**
  1. **Policy Status & Decision Badges:**
     - `src/features/administration/components/policy-status-badge.tsx`: Visual badge for all 5 lifecycle states (`draft`, `in_review`, `approved`, `superseded`, `withdrawn`) with dedicated icons, background, and ring tokens.
     - `src/features/administration/components/policy-decision-badge.tsx`: Displays launch decision status (`open` / `resolved`) with alert and checkmark badges.
  2. **Policy Card:**
     - `src/features/administration/components/policy-card.tsx`: Catalogue card rendering policy title, key, description, active version badge, total version counts, authoritative decision mappings (`contribution_awards` $\rightarrow$ D01, D06; `consent` $\rightarrow$ D07; `graduate_terms` $\rightarrow$ D12), and governance action buttons.
  3. **Interactive Dialogs:**
     - `src/features/administration/components/create-policy-draft-dialog.tsx`: Modal for authoring versioned policy drafts with JSON config validation, template loader, unresolved keys input, public summary textarea, and server-side submission via `createPolicyDraft`.
     - `src/features/administration/components/edit-policy-draft-dialog.tsx`: Modal for editing unapproved drafts/in-review versions via `updatePolicyDraft`, with immutability guards for approved/superseded/withdrawn versions.
     - `src/features/administration/components/submit-for-review-dialog.tsx`: Modal for submitting drafts for governance review via `submitPolicyForReview`.
     - `src/features/administration/components/approve-policy-version-dialog.tsx`: Modal for approving policy versions via `approvePolicyVersion`. Enforces Separation of Duties (drafter self-approval blocked), non-retroactive effective date picking, authorized launch decision resolution selection, and unresolved keys warnings.
     - `src/features/administration/components/withdraw-policy-version-dialog.tsx`: Irreversible cancellation confirmation modal for draft and in-review versions via `withdrawPolicyVersion`.
  4. **Desk & Detail Views:**
     - `src/features/administration/components/policies-inbox.tsx`: Comprehensive desk with 3 tabs: "Catalogue" (grid of `PolicyCard`s), "All Versions" (paginated versions table with status filter pills), and "Launch Decisions" (Feature Book D01–D12 register with blocker descriptions).
     - `src/features/administration/components/policy-detail-view.tsx`: Detailed policy inspector displaying version pills, metadata, public summary, unresolved keys warning, resolved decisions, collapsible JSON configuration viewer (`JsonPayloadViewer`), audit/comment timeline, add-comment form, and capability-aware lifecycle action controls.
  5. **Pages & Routing:**
     - `src/app/(dashboard)/settings/policies/page.tsx`: Server component at `/settings/policies` with authentication, governance authorization check, parallel data fetching, top navigation header, subnav links, and `PoliciesInbox`.
     - `src/app/(dashboard)/settings/policies/[id]/page.tsx`: Server component at `/settings/policies/[id]` rendering `PolicyDetailView` with flexible identifier resolution (policy ID, policy key, or version ID).
     - `src/app/(public)/policies/page.tsx`: Enhanced public policies surface (`P05`) fetching active approved policy versions dynamically via `getActivePolicyVersions()`, displaying public summaries and link to Governance Desk (`/settings/policies`).
     - `src/app/(dashboard)/settings/roles/page.tsx`: Added navigation link to `/settings/policies` (`Policies & Governance`).
- **Governance & Boundary Safety:**
  - Launch decisions D01–D12 remain open and unratified; UI surfaces them transparently with blocker warnings.
  - Zero hardcoding of assumed governance values.
  - Separation of Duties strictly enforced: drafter self-approval is disabled with an actionable explanation banner.
  - Approved versions are rendered immutable; mutations are blocked in UI and database.
  - Read-only users view policies under RLS without administrative mutation controls.
- **Verification & Test Outcomes:**
  - New UI Test Suite (`src/features/administration/__tests__/policies-ui.test.ts`): 14/14 checks passed (100%).
  - Total Unit Test Suite: 8 test suites, 319/319 tests PASSED across identity and administration modules.
  - pgTAP Database Tests: 7/7 suites, 260/260 tests passed (`npm run db:test`).
  - Quality Pipeline:
    - `npm run check` (ESLint, TypeScript `next typegen && tsc --noEmit`, Prettier): Passed with 0 errors and 0 warnings.
    - `npm run build` (Next.js Turbopack): Production build completed successfully across all 19 routes.
- **Files Touched / Created:**
  - `src/features/administration/components/policy-status-badge.tsx`
  - `src/features/administration/components/policy-decision-badge.tsx`
  - `src/features/administration/components/policy-card.tsx`
  - `src/features/administration/components/create-policy-draft-dialog.tsx`
  - `src/features/administration/components/edit-policy-draft-dialog.tsx`
  - `src/features/administration/components/submit-for-review-dialog.tsx`
  - `src/features/administration/components/approve-policy-version-dialog.tsx`
  - `src/features/administration/components/withdraw-policy-version-dialog.tsx`
  - `src/features/administration/components/policies-inbox.tsx`
  - `src/features/administration/components/policy-detail-view.tsx`
  - `src/features/administration/index.ts`
  - `src/app/(dashboard)/settings/policies/page.tsx`
  - `src/app/(dashboard)/settings/policies/[id]/page.tsx`
  - `src/app/(public)/policies/page.tsx`
  - `src/app/(dashboard)/settings/roles/page.tsx`
  - `src/features/administration/__tests__/policies-ui.test.ts`
  - `docs/engineering/IMPLEMENTATION_LOG.md`

---

## Task 19B — F32 Policy Application Layer Audit Remediation

- **Date:** 2026-11-19
- **Git Branch:** `feat/auth-session-gate`
- **Objective:** Remediate the three findings identified in Task 19A's read-only security and contract audit of the F32 Policy Management application layer:
  - **SEC-F32-01 (Medium):** Governance capability detection did not account for grant expiration (`valid_until`), potentially treating expired governance grants as active.
  - **SEC-F32-02 (Low):** Fallback error handler in `approvePolicyVersion` leaked raw PostgreSQL error strings to the client for unmapped exceptions.
  - **SEC-F32-03 (Low):** Version list pagination query relied solely on `created_at desc` without secondary tie-breaker, risking non-deterministic ordering across page boundaries when timestamps coincide.
- **Audit Remediation Implementation:**
  1. **Fix 1 — Expired Governance Capability Enforcement (`SEC-F32-01`):**
     - Updated `src/features/administration/queries/get-policy-version-detail.ts` to strictly mirror database authorization semantics (`private.holds_any_role` in `foundation.sql`).
     - Added PostgREST filter: `.or(\`valid_until.is.null,valid_until.gt.${nowIso}\`)`combined with`.is("revoked_at", null)`.
     - Added defense-in-depth in-memory verification: `!grant.revoked_at && (!grant.valid_until || new Date(grant.valid_until) > now)`.
     - Preserved fail-closed posture: on any database error or empty result, `isGovernance` defaults to `false`.
  2. **Fix 2 — Sanitized Unexpected Approval Errors (`SEC-F32-02`):**
     - Updated `src/features/administration/actions/approve-policy-version.ts`.
     - Preserved all 12 explicit mappings for known database SQLSTATE codes and business rule constraints (Separation of Duties, non-retroactivity, awaiting approval, malformed codes, duplicate codes, already resolved, unassociated decision, unresolved keys, missing config paths, notes without decisions, permission denied).
     - For unexpected/unmapped database errors, logged full diagnostics on the server (`console.error("[POLICY_APPROVAL_UNEXPECTED_ERROR]", ...)`) while returning a safe, generic message to the client: `"Approval failed due to an unexpected system error. Please verify the policy configuration and launch decisions, or contact an administrator."`.
     - Handled unhandled exceptions in the outer catch block with server diagnostics (`console.error("[POLICY_APPROVAL_UNHANDLED_EXCEPTION]", err)`) and sanitized return.
  3. **Fix 3 — Deterministic Pagination Ordering (`SEC-F32-03`):**
     - Updated `src/features/administration/queries/get-policy-versions.ts`.
     - Added secondary sort key: `.order("created_at", { ascending: false }).order("id", { ascending: false })`.
     - Guarantees deterministic, stable pagination across page boundaries even when multiple versions are created within the same second.
- **Test Suite Enhancements & Outcomes:**
  - Expanded `src/features/administration/__tests__/policies.test.ts` from 40 to 48 tests (+8 new tests):
    - Tests 41–45: Verified governance capability logic under null expiry (active), future expiry (active), past expiry (denied), revocation (denied), and query failure (fail closed).
    - Test 46: Verified unexpected approval DB errors return sanitized generic message without leaking PostgreSQL internals (deadlocks, relation IDs, pg_catalog).
    - Test 47: Verified all 12 known approval error contract mappings remain fully intact.
    - Test 48: Verified secondary ordering (`id desc`) produces deterministic pagination when timestamps match.
    - Explicitly documented in test suite that action and query testing is performed via a deterministic simulation/mock harness rather than live Server Action network invocations.
  - All 48 tests in `policies.test.ts` passed (100%).
  - All 7 application unit test suites passed (305/305 total tests).
  - pgTAP Database Tests: 7/7 suites, 260/260 tests passed (`npm run db:test`).
  - Quality Pipeline:
    - `npm run check` (ESLint, TypeScript `next typegen && tsc --noEmit`, Prettier): Passed with 0 errors and 0 warnings.
    - `npm run build` (Next.js Turbopack): Production build succeeded across all 18 routes.
- **Scope Discipline & Governance:**
  - Audit remediation only; no UI components created.
  - No database migrations added or modified.
  - D01–D12 launch decisions remain open and unratified in the database.
  - No remote operations or environment modifications performed.
- **Files Touched:**
  - `src/features/administration/queries/get-policy-version-detail.ts`
  - `src/features/administration/actions/approve-policy-version.ts`
  - `src/features/administration/queries/get-policy-versions.ts`
  - `src/features/administration/__tests__/policies.test.ts`
  - `docs/engineering/IMPLEMENTATION_LOG.md`

---

## Task 19 — F32 Policy Management Application Layer

- **Date:** 2026-11-19
- **Git Branch:** `feat/auth-session-gate`
- **Objective:** Implement the application and data-access layer for F32 (Version Policies and Approvals) on top of the hardened PostgreSQL schema, lifecycle constraints, and RPC contracts (`approve_policy_version`). Strictly application/data layer only — no UI.
- **Database Contract Audit:**
  - Audited `public.policies`, `public.policy_versions`, `public.policy_version_comments`, `public.policy_decisions`, RLS policies, and triggers (`policies_set_updated_at`, `policy_versions_forbid_delete`, `policy_versions_guard_update`, `policy_version_comments_forbid_change`, `policy_decisions_forbid_delete`).
  - Confirmed `public.approve_policy_version(uuid, timestamptz, text[], text)` enforces caller role `governance`, separation of duties (`drafted_by <> auth.uid()`), non-retroactivity (`effective_from >= now() - interval '5 minutes'`), decision format (`^D[0-9]{2}$`), existence, unicity, resolution status, and authoritative policy-to-decision associations (`contribution_awards` $\rightarrow$ `D01`, `D06`; `consent` $\rightarrow$ `D07`; `graduate_terms` $\rightarrow$ `D12`), blocking resolution if required paths are unresolved or missing.
  - Confirmed DB contract permits transitions to `'withdrawn'` only from `'draft'` or `'in_review'`. Approved, superseded, or withdrawn versions are immutable under `guard_policy_version_update` and RLS.
- **Application Architecture & Implemented Components:**
  1. **Types & Zod Validation (`src/features/administration/types/policies.ts`):**
     - Defined TypeScript types: `PolicyItem`, `PolicyVersionItem`, `PolicyVersionCommentItem`, `PolicyDecisionItem`, `PolicyVersionDetail`, `PolicyVersionFilterOptions`, `PolicyActionResult`.
     - Built Zod boundary validators:
       - `createPolicyDraftSchema` & `validateCreatePolicyDraftInput`: UUID policyId, object-type config, non-empty unresolved keys, <=2000 char public summary.
       - `updatePolicyDraftSchema` & `validateUpdatePolicyDraftInput`: UUID versionId, object-type config, non-empty unresolved keys, <=2000 char public summary.
       - `submitPolicyForReviewSchema` & `validateSubmitPolicyForReviewInput`: UUID versionId, <=1000 char notes.
       - `addPolicyVersionCommentSchema` & `validateAddPolicyVersionCommentInput`: UUID versionId, 1..5000 char non-whitespace body.
       - `approvePolicyVersionSchema` & `validateApprovePolicyVersionInput`: UUID versionId, valid ISO effective date >= now - 5m, array of valid unique D## decision codes, <=2000 char notes; cross-field refinement rejecting notes without decisions.
       - `withdrawPolicyVersionSchema` & `validateWithdrawPolicyVersionInput`: UUID versionId, <=1000 char reason.
  2. **Data Access Queries:**
     - `getPolicies()`: Retrieves policy catalogue ordered by title.
     - `getPolicyVersions(filters)`: Retrieves paginated policy versions joined with parent policy and drafter/approver profiles, ordered by `version_number desc, created_at desc`.
     - `getPolicyVersionDetail(versionId)`: Retrieves full details including comments, resolved decisions, and caller capabilities (`canEdit`, `canSubmit`, `canApprove`, `canWithdraw`, `isDrafter`).
     - `getPolicyVersionComments(versionId)`: Retrieves audit and discussion comments ordered chronologically.
     - `getPolicyDecisions(status?)`: Retrieves launch decisions (D01-D12).
     - `getActivePolicyVersions()`: Retrieves currently approved active versions.
  3. **Server Actions:**
     - `createPolicyDraft`: Strictly derives actor from session (`drafted_by = user.id`), calculates next version number atomically, writes to `policy_versions`.
     - `updatePolicyDraft`: Checks status is `draft` or `in_review`; blocks mutation of approved/superseded/withdrawn versions.
     - `submitPolicyForReview`: Transitions draft to `in_review`, appends optional submission comment.
     - `addPolicyVersionComment`: Strictly derives author from session, writes to `policy_version_comments` (append-only).
     - `approvePolicyVersion`: Calls hardened RPC `approve_policy_version`, mapping all database error codes and constraints to actionable user feedback.
     - `withdrawPolicyVersion`: Enforces withdrawal of unapproved versions only; rejects withdrawal of approved versions.
- **Verification & Test Outcomes:**
  - Unit Tests (`src/features/administration/__tests__/policies.test.ts`): 40/40 PASSED (100%).
  - Total Unit Test Suite: 297/297 PASSED across approvals, roles, policies, application drafts, auth verification, onboarding diagnostics, and profile identity.
  - pgTAP Database Tests: 7/7 suites, 260/260 tests PASSED (`npm run db:test`).
  - Quality Pipeline:
    - `npm run check` (ESLint, TypeScript `next typegen && tsc --noEmit`, Prettier): Passed with 0 errors and 0 warnings.
    - `npm run build` (Next.js Turbopack): Production build completed successfully across all 18 routes.
- **Scope Discipline & Governance:**
  - No UI components built.
  - No database migrations added or modified.
  - D01–D12 launch decisions remain open and unratified in the database.
  - No remote operations or environment modifications performed.
- **Files Touched:**
  - `src/features/administration/types/policies.ts`
  - `src/features/administration/queries/get-policies.ts`
  - `src/features/administration/queries/get-policy-versions.ts`
  - `src/features/administration/queries/get-policy-version-detail.ts`
  - `src/features/administration/queries/get-policy-version-comments.ts`
  - `src/features/administration/queries/get-policy-decisions.ts`
  - `src/features/administration/queries/get-active-policy-versions.ts`
  - `src/features/administration/actions/create-policy-draft.ts`
  - `src/features/administration/actions/update-policy-draft.ts`
  - `src/features/administration/actions/submit-policy-for-review.ts`
  - `src/features/administration/actions/add-policy-version-comment.ts`
  - `src/features/administration/actions/approve-policy-version.ts`
  - `src/features/administration/actions/withdraw-policy-version.ts`
  - `src/features/administration/index.ts`
  - `src/features/administration/__tests__/policies.test.ts`
  - `docs/engineering/IMPLEMENTATION_LOG.md`

---

## Task 18C — Fix Applicant OAuth Callback Routing (SEC-M01)

- **Date:** 2026-11-19
- **Git Branch:** `feat/auth-session-gate`
- **Objective:** Resolve SEC-M01 where un-enrolled prospective students signing in with Google from the `/apply` page were redirected to `/access-denied` because the post-OAuth callback gate strictly required active student cohort membership or staff role grants. Enable prospective students to return to `/apply` safely to draft and submit their admissions applications while strictly preserving dashboard authorization boundaries for all protected dashboard surfaces (`/welcome`, `/onboarding`, `/settings`, `/approvals`, `/app`, `/work`, `/admin`).
- **Root Cause Analysis:**
  - In `src/app/auth/callback/route.ts`, after exchanging Google OAuth authorization codes for an active Supabase session, `getUserAuthorization(supabase, user.id)` was called.
  - If `!authResult.isAuthorized` (i.e. user has neither an active/graduated cohort membership nor a permitted staff role grant), the handler unconditionally redirected to `${origin}/access-denied`.
  - On `/apply`, prospective applicants sign in via Google OAuth to create/edit their admission application draft (F03). Because prospective applicants are by definition not yet enrolled in a cohort, this unconditional redirect prevented them from ever accessing the admissions application form after Google authentication.
- **Security & Implementation Architecture:**
  1. **Strict Admissions Route Detection (`isAdmissionsRoute`):**
     - Implemented in `src/features/identity/utils/redirect.ts`.
     - Validates destination string using standard URL parser (`new URL(targetPath, "http://localhost")`).
     - Normalizes trailing slashes and verifies `url.pathname.replace(/\/+$/, "") === "/apply"`.
     - Preserves valid admissions query parameters (e.g. `/apply?cohort=c01&step=1`).
     - Strictly rejects substring attacks (`/apply-evil`, `/application`, `/apply_extra`), path manipulations (`/apply/evil`, `/apply/../admin`), protocol-relative URLs (`//attacker.com/apply`), backslashes (`/apply\\evil`), and CRLF injection.
  2. **Authoritative Callback Redirection (`determineCallbackRedirect`):**
     - If user is authorized (`isAuthorized: true`), permits any sanitized destination path (defaults to `/welcome` if null/empty or external).
     - If user is un-enrolled (`isAuthorized: false`), checks `isAdmissionsRoute(sanitized)`.
       - If true: safely permits the redirect to `/apply` (with query parameters preserved).
       - If false (e.g. attempting `/welcome`, `/settings`, `/admin`, or empty/tampered target): strictly redirects to `/access-denied`.
  3. **Route Handler Integration:**
     - Updated `src/app/auth/callback/route.ts` to call `determineCallbackRedirect({ isAuthorized, destination: next })`.
  4. **Interactive Applicant Sign-In Client Component (`ApplicantSignInButton`):**
     - Built `src/features/identity/components/applicant-sign-in-button.tsx` with `"use client"`.
     - Initiates Google OAuth via `supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${origin}/auth/callback?next=/apply` } })`.
     - Replaced static placeholder button in `src/app/(auth)/apply/page.tsx`.
  5. **Parameter Forwarding in `LoginCard`:**
     - Updated `src/features/identity/components/login-card.tsx` to inspect `window.location.search` and forward any existing `returnTo` or `next` parameters into the OAuth callback URL (`/auth/callback?next=...`).
- **Verification & Testing:**
  - Expanded `src/features/identity/__tests__/auth-verification.test.ts` with 13 comprehensive new test cases (Tests 23–35):
    - Legitimate admissions paths (`/apply`, `/apply/`, `/apply?cohort=c01`) recognized.
    - Substring bypasses, protocol-relative URLs, directory traversal, and backslash/CRLF injections rejected.
    - Authorized students and staff redirected to requested destinations (`/welcome`, `/settings`, `/admin/policies`).
    - Un-enrolled applicants signing in from `/apply` permitted to return to `/apply`.
    - Un-enrolled users attempting `/welcome`, `/settings`, `/admin`, or empty targets strictly redirected to `/access-denied`.
  - All test suites executed:
    - Auth Verification: 35/35 PASSED (100%).
    - Application Draft: 31/31 PASSED.
    - Onboarding & Diagnostic: 18/18 PASSED.
    - Profile & Identity: 15/15 PASSED.
    - Administration Approvals: 89/89 PASSED.
    - Administration Roles: 69/69 PASSED.
    - Total Unit Tests: 257 PASSED, 0 FAILED.
    - pgTAP Database Tests: 7/7 suites, 260/260 tests PASSED.
  - Quality Pipeline:
    - `npm run check` (ESLint, TypeScript `next typegen && tsc --noEmit`, Prettier) passed with 0 errors.
    - `npm run build` (Next.js Turbopack) compiled successfully.
- **Files Touched:**
  - `src/features/identity/utils/redirect.ts`
  - `src/features/identity/index.ts`
  - `src/features/identity/components/applicant-sign-in-button.tsx`
  - `src/features/identity/components/login-card.tsx`
  - `src/app/(auth)/apply/page.tsx`
  - `src/app/auth/callback/route.ts`
  - `src/features/identity/__tests__/auth-verification.test.ts`
  - `docs/engineering/IMPLEMENTATION_LOG.md`

---

## Task 18A — Safe Integration of Latest `development` (Module 01 Public Website)

- **Date:** 2026-11-19
- **Git Branch:** `feat/auth-session-gate`
- **Objective:** Safely integrate Arya's recently merged Module 01 PR (`origin/development` at commit `0669d56`) into `feat/auth-session-gate` while preserving all local uncommitted changes, untracked files, and Module 02 / Module 10 feature work.
- **Integration Summary:**
  1. **Reconnaissance & Fetch:**
     - Fetched remote `origin/development`, discovering Arya's commit `0669d56` (`feat(module-01): implement public programme website (F01)`).
     - Inspected 30 incoming files spanning `src/app/(public)/*`, `src/app/globals.css`, `src/components/layout/*`, `src/components/shared/*`, `src/features/public-content/*`, and `src/proxy.ts`.
     - Confirmed zero schema/migration changes in incoming commit.
  2. **Conflict Analysis & Reconciliation:**
     - **`src/proxy.ts` (Session Refresh Proxy):**
       - Arya introduced a preliminary proxy implementation, which was owned by Krishiv under Module 02/10 (`TEAM_DEVELOPMENT.md`).
       - Reconciled both implementations: preserved strict `Database` typing, server-validated `auth.getUser()`, cookie forwarding on redirects, robust protected route matcher (`/welcome`, `/onboarding`, `/settings`, `/approvals`, `/app`, `/work`, `/admin`), graceful missing-env handling, and static/brand asset exclusions.
     - **`/apply` Route Group Collision:**
       - Incoming commit introduced a placeholder page `src/app/(public)/apply/page.tsx`.
       - Our branch contains Krishiv's complete, functional admissions application in `src/app/(auth)/apply/page.tsx` (F03).
       - Next.js Turbopack threw: `You cannot have two parallel pages that resolve to the same path. Please check /(auth)/apply and /(public).`
       - Removed the temporary public stub `src/app/(public)/apply/page.tsx` so all public links to `/apply` route cleanly to the real F03 application form.
     - **Root Page Transition:**
       - Arya deleted the scaffold `src/app/page.tsx` in favor of `src/app/(public)/page.tsx` as the public landing page.
  3. **Verification & Testing:**
     - `npm run db:test`: 7/7 test suites passed, 260/260 tests passed (100% PASS).
     - Identity Unit Tests: 22/22 tests passed (`auth-verification.test.ts`).
     - Administration Unit Tests: 89/89 tests passed (`approvals.test.ts`).
     - Other Unit Tests: 47/47 passed (`roles.test.ts`), 31/31 passed (`application-draft.test.ts`), 25/25 passed (`onboarding-diagnostic.test.ts`), 15/15 passed (`profile-identity.test.ts`). Total unit tests: 229 passed, 0 failed.
     - `npm run check`: lint, typecheck, format:check all passed cleanly with 0 errors.
     - `npm run build`: Next.js Turbopack compiled production build successfully with 18 static/dynamic routes.
- **Merge Commit:** `1a916a463869089fc40db6567bd0d3245728417b`
- **Files Modified in Integration Commit:**
  - `src/proxy.ts` (reconciled proxy)
  - 28 new files from Module 01 (`src/app/(public)/*`, `src/components/*`, `src/features/public-content/*`)
  - Deletion of `src/app/page.tsx` and conflicting stub `src/app/(public)/apply/page.tsx`

---

## Task 17 — F32 Policy Lifecycle: Database Hardening & pgTAP Regression Tests

- **Date:** 2026-11-18
- **Git Branch:** `feat/auth-session-gate`
- **Objective:** Harden the F32 (Version Policies and Approvals) database infrastructure based on the Task 16 audit findings:
  1. **Decision Code Validation:**
     - Enforced decision code format validation (`^D[0-9]{2}$`) on `approve_policy_version` input arguments (SQLSTATE `22023`).
     - Added existence verification in `public.policy_decisions` (`SELECT ... FOR UPDATE`), raising an explicit exception for nonexistent decision codes (SQLSTATE `22023`).
     - Added duplicate decision code detection in array payloads (`COUNT(DISTINCT d) = CARDINALITY(...)`), failing closed (SQLSTATE `22023`).
  2. **Protection of Resolved Decisions:**
     - Prohibited re-resolving already-resolved decisions (`v_decision.status = 'resolved'`), preventing historical overwrite or policy reassignment (SQLSTATE `22023`).
  3. **Policy-to-Decision Fail-Closed Association:**
     - Enforced strict authorization boundaries mapping policies to open launch decisions:
       - `contribution_awards` is permitted to resolve only `D01` and `D06`.
       - `consent` is permitted to resolve only `D07`.
       - `graduate_terms` is permitted to resolve only `D12`.
       - Any other policy key or unassociated decision code raises SQLSTATE `42501` (fail closed), strictly preventing arbitrary decision resolution.
  4. **Unresolved Configuration Safety:**
     - Added machine-readable configuration inspection preventing decision resolution when required policy paths remain unresolved:
       - For `D01`: throws SQLSTATE `22023` if `tiers.B1.xp` is present in `unresolved_keys` or missing from `config`.
       - For `D06`: throws SQLSTATE `22023` if `first_merge_bonus.coauthors_eligible` is in `unresolved_keys` or missing from `config`.
       - For `D07`: throws SQLSTATE `22023` if `consent` or `retention` is in `unresolved_keys`.
       - For `D12`: throws SQLSTATE `22023` if `redemption_window` or `graduate_terms` is in `unresolved_keys`.
  5. **Resolution Notes & Audit Integrity:**
     - Added optional 4th parameter `p_resolution_notes text default null` to `public.approve_policy_version(uuid, timestamptz, text[], text)`.
     - Validated that resolution notes cannot be provided without resolving at least one decision (SQLSTATE `22023`), and cannot exceed 2,000 characters (SQLSTATE `22023`).
     - Stored trimmed resolution notes atomically on `public.policy_decisions.resolution_notes`.
     - Automatically recorded an approval rationale comment in `public.policy_version_comments` (`Approval: <notes>`).
     - Recorded audit event `policy.version.approved` with metadata.
  6. **Separation of Duties & Non-Retroactivity:**
     - Verified that drafters cannot approve their own policy versions (`drafted_by <> approved_by`, SQLSTATE `42501`).
     - Enforced non-retroactivity: `effective_from` backdated by more than 5 minutes is rejected (SQLSTATE `P0001`).
  7. **Comprehensive pgTAP Test Suite:**
     - Created `supabase/tests/database/07_policy_versions_lifecycle.test.sql` containing 30 assertions across 14 test sections covering authorization, drafting lifecycle, separation of duties, non-retroactivity, decision validation, association fail-closed, unresolved config blocking, resolution notes, approval execution, protection of resolved decisions, immutability, supersession, append-only comments, and audit ledger integrity.
     - 100% of test suites pass (7/7 suites, 260/260 tests).
  8. **Strict Adherence to Baseline Decision Status:**
     - Confirmed that baseline database tables `public.policies`, `public.policy_versions`, and `public.policy_decisions` remain untouched.
     - All launch decisions D01–D12 remain open and unratified in the repository foundation.
- **Files Created:**
  - `supabase/migrations/20261118190000_policy_versions_hardening.sql`
  - `supabase/tests/database/07_policy_versions_lifecycle.test.sql`
- **Files Modified:**
  - `src/types/database.ts` (regenerated from local database schema)
  - `docs/engineering/IMPLEMENTATION_LOG.md`
- **Database Changes:**
  - Added migration `20261118190000_policy_versions_hardening.sql` replacing `public.approve_policy_version(uuid, timestamptz, text[])` with `public.approve_policy_version(uuid, timestamptz, text[], text)`.
- **Tests Executed & Results:**
  - `npm run db:reset`: Clean reset and migration application.
  - `npm run db:test`: 7/7 test suites passed, 260/260 tests passed (100% PASS).
  - `npm run db:types`: Generated updated types including `p_resolution_notes?: string`.
  - `npm run check`: Passed cleanly (ESLint, TypeScript `next typegen && tsc --noEmit`, Prettier format check).
  - `npm run build`: Next.js Turbopack production build compiled successfully in 578ms.
- **Remaining Issues & Blockers:**
  - Launch decisions D01–D12 remain open in accordance with Feature Book constraints. Live policy version ratification must be performed by authorized human governance actors.

---

## Task 15 — F31 End-to-End Security, Authorization & Integration Audit

- **Date:** 2026-11-18
- **Git Branch:** `feat/auth-session-gate`
- **Objective:** Perform a rigorous end-to-end security audit and integration verification of F31 (Grant Scoped Roles and Access) across database constraints, command RPCs, Server Actions, typed queries, and the administrative UI:
  1. **Direct Database Boundary Verification:**
     - Verified that unauthenticated callers are denied execution on `request_role_grant`, `decide_role_grant`, and `revoke_role_grant` (SQLSTATE `42501`).
     - Verified that ordinary authenticated callers (e.g. students, applicants) cannot request, decide, or revoke grants (SQLSTATE `42501`).
     - Verified that platform administrators receive zero decision authority on role grants (SQLSTATE `42501`).
     - Verified separation of duties: requester recusal (`decided_by <> requested_by`) and grantee recusal (`decided_by <> user_id`) are enforced by table constraints and RPC logic (SQLSTATE `42501`).
     - Verified that self-revocation is strictly blocked for both governance and platform administrators (SQLSTATE `42501`).
     - Verified safe failure modes: nonexistent grant IDs and repeated decisions/revocations fail cleanly without state corruption.
  2. **Audit Gap Hardening (Empty/Whitespace Reasons & Reason Length Constraints):**
     - Discovered that `public.revoke_role_grant` previously lacked reason validation, allowing empty (`''`) or whitespace (`'   '`) strings to be recorded in `role_grants.revoke_reason`.
     - Discovered that `public.decide_role_grant` permitted whitespace strings and unbounded length payloads.
     - Added versioned migration `supabase/migrations/20261118180000_role_grants_reason_validation.sql`:
       - Added table check constraint `role_grants_reasons_length_check` enforcing trimmed non-empty strings up to 1,000 characters for both `decision_reason` and `revoke_reason`.
       - Updated `public.decide_role_grant` and `public.revoke_role_grant` to validate trimmed reasons and enforce the 1,000 character maximum.
  3. **Expired Grant Lifecycle & Revocation Semantics:**
     - Proved that expired-but-active grants (`valid_until <= now()`, `status = 'active'`) dynamically confer zero privileges across all 7 database authorization helpers (`user_has_role`, `holds_any_role`, `require_role`, `can_see_profile`, `reviewer_is_eligible`, `assign_support_case`, `is_approved_request`).
     - Proved that `public.revoke_role_grant` allows revoking expired-but-active grants to attach a formal audit reason on the permanent ledger (audit hygiene).
  4. **Revocation Freshness:**
     - Verified that role grants are never cached in the client JWT or proxy session.
     - All authorization checks (RLS, Server Actions, dashboard layout server gate) query `public.role_grants` dynamically. Revocations take effect immediately on the very next HTTP request or action.
  5. **Member Enumeration Defense-in-Depth (`searchGrantMembers`):**
     - Hardened `src/features/administration/queries/search-grant-members.ts` to require an active `governance` or `platform_admin` role before executing candidate searches.
     - Enforced secondary deterministic sorting (`order("id", { ascending: false })`) across all administrative pagination queries (`getActiveRoleGrants`, `getPendingRoleGrants`, `getRoleGrantHistory`).
  6. **D04 Policy Text Alignment:**
     - Updated the D04 notice banner in `RoleGrantsInbox` to reflect authoritative Feature Book and Database Guide wording without asserting unratified ratification procedures.
  7. **pgTAP Database Test Suite Expansion:**
     - Created `supabase/tests/database/06_role_grants_authorization.test.sql` containing 24 comprehensive database tests covering unauthenticated access, role privilege boundaries, SoD recusal, repeated decisions, reason validation, expired grant audit revocation, and check constraint integrity.
- **Files Created:**
  - `supabase/migrations/20261118180000_role_grants_reason_validation.sql`
  - `supabase/tests/database/06_role_grants_authorization.test.sql`
- **Files Modified:**
  - `src/features/administration/queries/search-grant-members.ts`
  - `src/features/administration/queries/get-pending-role-grants.ts`
  - `src/features/administration/queries/get-active-role-grants.ts`
  - `src/features/administration/queries/get-role-grant-history.ts`
  - `src/features/administration/components/role-grants-inbox.tsx`
  - `src/types/database.ts`: Regenerated database types.
  - `docs/engineering/IMPLEMENTATION_LOG.md`: Added Task 15 audit and verification record.
- **Verification & Testing Results:**
  - **Database pgTAP Tests (`npm run db:test`):** **230/230 tests passed (100% PASS)** across all 6 test files (`01`–`06`).
  - **Roles Unit Tests (`jiti`):** **69/69 passed (100% PASS)**.
  - **Approvals Unit Tests (`jiti`):** **89/89 passed (100% PASS)**.
  - **Identity Unit Tests (`jiti`):** **86/86 passed (100% PASS)** across 4 test files.
  - **Static Analysis & Formatting (`npm run check`):** **0 ESLint errors, 0 TypeScript errors, 100% Prettier formatting**.
  - **Production Build (`npm run build`):** Turbopack build compiled in 1052ms with all 14 routes intact.

---

## Task 14 — F31 Scoped Roles & Access: Administrative UI (Read, Review & Governance Actions)

- **Date:** 2026-11-18
- **Git Branch:** `feat/auth-session-gate`
- **Objective:** Build the administrative interface for F31 (Grant Scoped Roles and Access) on top of the Task 13 data-access layer without changing the underlying authorization model or inventing governance policy:
  1. **UI Components (`src/features/administration/components/`):**
     - `RoleGrantStatusBadge`: Clean badges for statuses (`active`, `pending_approval`, `rejected`, `revoked`) with dynamic computation for `expired` grants when `valid_until <= now()`.
     - `RoleGrantCard`: Expandable card displaying grantee, requested role, scope type and identifier, senior flag, validity window, audit details (decider, decider reason, revoker, revoke reason), and context-aware action triggers.
     - `DecideRoleGrantDialog`: Governance decision modal supporting approval and rejection workflows, requiring mandatory reason ($1 \le \text{length} \le 1000$), action confirmation, error display, and in-flight submission lock.
     - `RevokeRoleGrantDialog`: Destructive action dialog requiring explicit confirmation, security warning, mandatory reason, error display, and in-flight submission lock.
     - `RoleGrantsInbox`: Tabbed administrative management desk ("Active Grants", "Pending Requests", "Grant History") with status, role, and scope filtering, search/filter reset, pagination controls, and D04 governance notice banner.
  2. **Administrative Page Route (`src/app/(dashboard)/settings/roles/page.tsx`):**
     - Server-side administrative route under the dashboard layout boundary.
     - Evaluates caller session and active role grants via server-side queries.
     - Renders an informative Access Restricted banner with zero leaked records for users lacking `governance` or `platform_admin` roles.
     - Loads initial datasets for active grants, pending requests, and grant history in parallel.
  3. **Separation of Duties & Authorization Enforcement:**
     - `canDecide`: Strictly restricted to callers with active `governance` role grants. Denied for `platform_admin` (platform admins cannot decide role grants). Enforces grantee self-recusal (`callerId !== grant.user_id`) and requester recusal (`callerId !== grant.requested_by`).
     - `canRevoke`: Allowed for active `governance` or `platform_admin` callers, but strictly blocks self-revocation (`callerId !== grant.user_id`) to uphold database constraint rules.
     - Expired grants (`valid_until <= now()`) are presented with dynamic expired badges and revocation triggers disabled.
  4. **Strict D04 Gating (No Creation UI):**
     - Honored Decision D04 (Approver Roster) boundary: No "Create Role Grant" modal or request trigger is exposed in the UI.
     - Rendered prominent warning banners informing administrators that role request submission remains unlisted pending formal two-person governance ratification of D04.
  5. **Unit Test Suite Expansion (`src/features/administration/__tests__/roles.test.ts`):**
     - Expanded test suite from 52 to 69 tests (+17 tests) covering empty state handling, pagination calculations, query error tolerance, UI capability evaluation (`canDecide`, `canRevoke`), separation of duties recusal invariants, and dialog form validation constraints.
- **Files Created:**
  - `src/features/administration/components/role-grant-status-badge.tsx`
  - `src/features/administration/components/role-grant-card.tsx`
  - `src/features/administration/components/decide-role-grant-dialog.tsx`
  - `src/features/administration/components/revoke-role-grant-dialog.tsx`
  - `src/features/administration/components/role-grants-inbox.tsx`
  - `src/app/(dashboard)/settings/roles/page.tsx`
- **Files Modified:**
  - `src/features/administration/index.ts`: Re-exported all new UI components.
  - `src/features/administration/__tests__/roles.test.ts`: Added 17 UI and capability logic unit tests.
  - `docs/engineering/IMPLEMENTATION_LOG.md`: Documented Task 14 UI implementation, capability rules, and test results.
- **Verification & Testing Results:**
  - **Roles Unit Test Suite (`jiti`):** **69/69 tests passed (100% PASS)**.
  - **Approvals Unit Test Suite (`jiti`):** **89/89 tests passed (100% PASS)**.
  - **Static Analysis & Formatting (`npm run check`):** Passed cleanly with 0 ESLint errors, 0 TypeScript errors, 100% Prettier formatting.
  - **Production Build (`npm run build`):** Turbopack production build compiled cleanly with all 14 routes intact (including `/settings/roles`).
  - **Database pgTAP Tests (`npm run db:test`):** **206/206 tests passed (100% PASS)** across all 5 test files (`01`–`05`).
- **Policy Invariants & Governance State:**
  - No database migrations created; zero database schema changes.
  - Decision D04 remains open and unratified.
  - No seed grants or automatic role promotions introduced.

---

## Task 13 — F31 Data Access Layer, Validation & Server Actions

- **Date:** 2026-11-18
- **Git Branch:** `feat/auth-session-gate`
- **Objective:** Implement the application-layer foundation for F31 (Grant Scoped Roles and Access) under `src/features/administration/`, covering Zod validation schemas, secure Server Actions, typed paginated queries, and unit tests without building UI or modifying database migrations:
  1. **Zod Validation Schemas (`src/features/administration/types/roles.ts`):**
     - Defined `requestRoleGrantSchema`, `decideRoleGrantSchema`, and `revokeRoleGrantSchema`.
     - Validates UUIDs, `app_role` (14 roles), and `grant_scope_type` (7 scopes). Explicitly excludes unsupported `'case'` scope (which belongs to `support_case_assignments`).
     - Enforces scope consistency: global scope requires `scopeId` to be null; non-global scopes require a valid UUID `scopeId`.
     - Enforces role terms: `isSenior` is restricted exclusively to `scorer` (matches DB constraint `role_grants_senior_check`).
     - Enforces time validity: `validUntil` must be an ISO-8601 string representing a future timestamp.
     - Enforces reason constraints ($1 \le \text{length} \le 1000$).
  2. **Secure Server Actions (`src/features/administration/actions/`):**
     - Implemented `requestRoleGrant`, `decideRoleGrant`, and `revokeRoleGrant`.
     - Validates input structure using Zod; authenticates caller server-side via `@/lib/supabase/server`.
     - Never accepts client-supplied actor, requester, or status fields; derives caller from session.
     - Invokes PostgreSQL command RPCs (`public.request_role_grant`, `public.decide_role_grant`, `public.revoke_role_grant`), preserving database authorization and separation of duties as the authoritative boundary.
     - Maps PostgreSQL error codes (`42501`, `23503`, `23P01`, `23514`) into actionable user-friendly messages while suppressing internal database details and stack traces.
     - Revalidates administrative route caches upon successful mutation.
  3. **Typed Read Queries (`src/features/administration/queries/`):**
     - `getPendingRoleGrants`: Reads pending requests awaiting governance approval with pagination and grantee/requester profile joins.
     - `getActiveRoleGrants`: Reads unexpired active grants (`status = 'active'`, `valid_from <= now`, `valid_until > now`), joining grantee, requester, and decider profiles.
     - `getRoleGrantHistory`: Reads historical grants with dynamic `isExpired` calculation and status filtering (`active`, `rejected`, `revoked`, `expired`, `all`).
     - `searchGrantMembers`: Member search query with query trimming, ILIKE character escaping (`%`, `_`), clamped limits (1–50), and projection restricted to minimal public fields (`id`, `full_name`, `display_name`, `avatar_url`).
  4. **Unit Test Suite (`src/features/administration/__tests__/roles.test.ts`):**
     - Implemented 52 test cases covering Zod validations, global/non-global scope consistency, senior flag exclusivity, future date enforcement, reason boundaries, Server Action authentication guards, RPC error mapping (42501 SoD, 23503, 23P01, status conflicts), pagination clamping, and query filtering.
- **Files Created:**
  - `src/features/administration/types/roles.ts`
  - `src/features/administration/actions/request-role-grant.ts`
  - `src/features/administration/actions/decide-role-grant.ts`
  - `src/features/administration/actions/revoke-role-grant.ts`
  - `src/features/administration/queries/get-pending-role-grants.ts`
  - `src/features/administration/queries/get-active-role-grants.ts`
  - `src/features/administration/queries/get-role-grant-history.ts`
  - `src/features/administration/queries/search-grant-members.ts`
  - `src/features/administration/__tests__/roles.test.ts`
- **Files Modified:**
  - `src/features/administration/index.ts`: Re-exported F31 types, actions, and queries.
  - `docs/engineering/IMPLEMENTATION_LOG.md`: Added Task 13 record.
- **Verification & Testing Results:**
  - **Roles Unit Test Suite (`jiti`):** **52/52 tests passed (100% PASS)**.
  - **Approvals Unit Test Suite (`jiti`):** **89/89 tests passed (100% PASS)**.
  - **Static Analysis & Formatting (`npm run check`):** Passed cleanly with 0 ESLint errors, 0 TypeScript errors, 100% Prettier formatting.
  - **Production Build (`npm run build`):** Turbopack production build compiled cleanly in 854ms.
  - **Database pgTAP Tests (`npm run db:test`):** **206/206 tests passed (100% PASS)** across all 5 test files (`01`–`05`).
- **Governance & Policy Invariants:**
  - No changes made to database schemas or migrations.
  - Unratified approver roster under D04 remains untouched.
  - No seed grants or automatic role promotions introduced.

---

## Task 11.3 — Final F38 Authorization Invariant Check (`role_grants` Revocation Invariant)

- **Date:** 2026-11-18
- **Git Branch:** `feat/auth-session-gate`
- **Objective:** Inspect database constraints and triggers governing `public.role_grants` to verify whether the database guarantees that an active grant cannot possess a non-null `revoked_at`:
  1. **Invariant Investigation & Vulnerability Proof:**
     - Compared application capability helpers (which reject grants where `revoked_at IS NOT NULL`) with `private.holds_any_role()` / `private.user_has_role()` (which check `status = 'active'` without checking `revoked_at`).
     - Inspected foundation check constraint `role_grants_revocation_check`:
       `check ((status = 'revoked') = (revoked_by is not null and revoked_at is not null and revoke_reason is not null))`
     - Demonstrated boolean flaw: When `status = 'active'`, `(status = 'revoked')` evaluates to `FALSE`. If `revoked_at` was set while leaving `revoked_by` or `revoke_reason` as `NULL`, the right-hand side `(revoked_by is not null and revoked_at is not null and revoke_reason is not null)` evaluated to `FALSE`. Because `FALSE = FALSE` is `TRUE`, the row passed constraint checks.
     - Furthermore, `private.guard_role_grant_update()` checks immutability only for `(user_id, role, scope_type, scope_id, is_senior, reason, valid_from, valid_until, requested_by)`. `revoked_at` is omitted from the immutable tuple.
     - Executed a live proof against the database: an active grant could indeed be inserted or updated with a non-null `revoked_at`, creating an anomalous state where `holds_any_role()` considered it active, while `is_approved_request()` and application capability helpers considered it revoked.
  2. **Database-Side Hardening:**
     - Added migration `supabase/migrations/20261118170000_role_grants_revocation_invariant.sql` introducing table check constraint:
       ```sql
       alter table public.role_grants
         add constraint role_grants_non_revoked_clean_check
         check (status = 'revoked' or (revoked_by is null and revoked_at is null and revoke_reason is null));
       ```
     - This guarantees the database-level invariant: If `status <> 'revoked'`, then `revoked_by`, `revoked_at`, and `revoke_reason` must all be strictly `NULL`.
     - In combination with `role_grants_revocation_check`, `status = 'revoked'` if and only if all three revocation fields are non-null. It is now impossible for an active grant to carry a non-null `revoked_at`.
  3. **pgTAP Regression Test Suite:**
     - Added Test 21 (21a, 21b, 21c) to `supabase/tests/database/05_operational_approvals.test.sql` (expanded assertions from 42 to 45):
       - Test 21a: Attempting to insert an active role grant with non-null `revoked_at` throws `role_grants_non_revoked_clean_check` (SQLSTATE `23514`).
       - Test 21b: Attempting to update an active role grant to set `revoked_at` while status remains `active` throws `role_grants_non_revoked_clean_check` (SQLSTATE `23514`).
       - Test 21c: Valid revocation setting `status = 'revoked'` alongside complete metadata (`revoked_by`, `revoked_at`, `revoke_reason`) succeeds.
- **Files Created:**
  - `supabase/migrations/20261118170000_role_grants_revocation_invariant.sql`: Enforces `role_grants_non_revoked_clean_check`.
- **Files Modified:**
  - `supabase/tests/database/05_operational_approvals.test.sql`: Added Test 21 suite (45 plan assertions).
  - `docs/engineering/IMPLEMENTATION_LOG.md`: Documented Task 11.3 invariant verification, SQL proof, constraint fix, and test results.
- **Verification & Testing Results:**
  - **Database pgTAP Tests (`npm run db:test`):** **206/206 tests passed (100% PASS)** across all 5 test files (`01`–`05`).
  - **Runtime Unit Tests (`jiti`):** **89/89 approvals tests passed (100% PASS)**.
  - **Static Analysis & Formatting (`npm run check`):** Passed cleanly with 0 ESLint errors, 0 TypeScript errors, 100% Prettier formatting.
  - **Production Build (`npm run build`):** Turbopack production build compiled cleanly in 555ms with all routes intact.
- **Governance & Policy Invariants:**
  - Role scopes, governance rules, and approval routing remain unchanged.
  - Direct `INSERT` into `approval_requests` remains strictly disabled fail-closed.
  - Contested launch decisions D01–D12 remain untouched.

---

## Task 11.2 — F38 Final Database/Application Authorization and Lifecycle Audit

- **Date:** 2026-11-18
- **Git Branch:** `feat/auth-session-gate`
- **Objective:** Conduct a narrow, rigorous final audit of F38 authorization equivalence, `changes_requested` lifecycle behavior, and historical approval safety across database functions, triggers, RLS policies, Server Actions, and UI components:
  1. **Withdrawal Authorization Equivalence:**
     - Verified exact SQL equivalence between `public.withdraw_approval_request` / `private.holds_any_role` and application capability computation (`canWithdraw` in `getApprovalRequestDetail.ts`).
     - Confirmed: revoked grants (`revoked_at is not null` or `status = 'revoked'`) are rejected; expired grants (`valid_until <= now`) are rejected; future grants (`valid_from > now`) are rejected; requesters can only withdraw their own requests; non-requesters must hold active `governance` or `platform_admin` role.
  2. **`changes_requested` Lifecycle Verification:**
     - Audited the full lifecycle:
       - Viewing: Requesters view `changes_requested` requests in `getMySubmittedRequests` and `getApprovalRequestDetail`. Approvers view them in `getApprovalHistory`.
       - Database Contract: Trigger `guard_approval_request` explicitly permits updating `(payload, title, summary, subject_table, subject_id)` when status is `changes_requested`. An update automatically increments `request_version := old.request_version + 1` and resets `status := 'submitted'`. Decision history remains append-only and intact.
       - Withdrawal: Requesters and governance can withdraw requests while in `changes_requested` status.
       - Application Boundary: The application layer currently implements Read, Decision, and Withdrawal workflows. Resubmission/editing UI is not yet implemented at the application layer, aligning with the "no creation / minimal write" boundary. Documented as an application boundary limitation.
  3. **Historical Approval Safety (`private.is_approved_request`):**
     - Confirmed that `private.is_approved_request` validates:
       - Current version match (`request_version = v_request.request_version`).
       - Separation of duties (`decided_by <> requested_by`).
       - Historical validity of role grant at the decision timestamp (`g.valid_from <= v_decision.created_at`, `g.valid_until > v_decision.created_at`, `g.revoked_at > v_decision.created_at`).
       - Financial containment: `budget`, `quote`, `commitment` kinds require `approver_role in ('finance_lead', 'governance')` and fail closed otherwise.
     - Added dedicated pgTAP test coverage (Tests 20c and 20d) verifying that a grant revoked _after_ decision preserves validity, while a grant revoked _before_ decision timestamp fails closed.
- **Files Modified:**
  - `supabase/tests/database/05_operational_approvals.test.sql`: Added pgTAP Tests 20c and 20d (expanded suite from 40 to 42 assertions).
  - `docs/engineering/IMPLEMENTATION_LOG.md`: Documented Task 11.2 findings, equivalence matrix, and test evidence.
- **Verification & Testing Results:**
  - **Database pgTAP Tests (`npm run db:test`):** **203/203 tests passed (100% PASS)** across all 5 test files (`01`–`05`).
  - **Runtime Unit Tests (`jiti`):** **175/175 tests passed (100% PASS)** (89 approvals + 86 identity).
  - **Static Analysis & Formatting (`npm run check`):** Passed cleanly with 0 ESLint errors, 0 TypeScript errors, 100% Prettier formatting.
  - **Production Build (`npm run build`):** Turbopack build succeeded with dynamic `/approvals` and `/approvals/[id]`.
- **Governance Boundary Confirmation:**
  - Direct `INSERT` into `approval_requests` remains strictly disabled fail-closed (`approval_requests_guard_insert` trigger raising `42501`).
  - Unratified routing matrix was not implemented; launch decisions D01–D12 and D07/D08 remain untouched.
  - Anuruddha's procurement/inventory workflows remain untouched.

---

## Task 11.1 — F38 Approval Workflows: Security, Completeness & Zod Review

- **Date:** 2026-11-18
- **Git Branch:** `feat/auth-session-gate`
- **Objective:** Perform a rigorous security, completeness, and standards audit of the F38 application layer:
  1. **Zod Standard Validation:** Added `zod` explicitly to `package.json` `dependencies` and replaced manual custom validation in `src/features/administration/types/approvals.ts` with typed Zod schemas (`decideApprovalSchema`, `withdrawApprovalSchema`), enforcing UUID format, positive integer versions, allowed decision enums, trimmed non-empty reasons, and character limits (5,000 for decisions, 1,000 for withdrawals).
  2. **Approval History Completeness:** Fixed query exclusion in `getApprovalHistory` to include requests with `status = 'changes_requested'` by default alongside `approved`, `declined`, and `withdrawn`. Added status filter dropdown support to `ApprovalsInbox` and route parameter parsing in `/approvals/page.tsx`.
  3. **Authorization Mismatch Resolution:**
     - In `getApprovalRequestDetail.ts`, `hasActiveGrant` previously allowed `grant.role === "governance"` to grant `canDecide = true` for requests where `approver_role` was not governance. In PostgreSQL's `decide_approval_request` RPC, `private.require_role(array[v_request.approver_role], v_request.cohort_id)` strictly requires the exact `approver_role`. Aligned `hasActiveGrant` to strictly require `grant.role === request.approver_role`.
     - Added `revoked_at` verification and active time window verification (`valid_from <= now` and `valid_until > now`) for both `hasActiveGrant` and `isGovOrAdmin` in `getApprovalRequestDetail.ts`.
  4. **Query & Data-Leak Audit:**
     - Verified all 4 queries (`getPendingApprovals`, `getMySubmittedRequests`, `getApprovalHistory`, `getApprovalRequestDetail`) derive caller identity strictly from `auth.getUser()` and rely on RLS.
     - Confirmed `payload` is strictly isolated to `getApprovalRequestDetail` and omitted from all list/inbox queries.
     - Confirmed RLS policy `approval decisions: readers of the request` protects decision history from unauthorized callers.
  5. **Expanded Test Suite:**
     - Expanded `src/features/administration/__tests__/approvals.test.ts` from 45 to 89 assertions (+44 tests), covering direct Zod schema parsing, separation of duties recusal, role-grant scope/expiry edge cases, history query status filtering, and pagination clamps.
- **Files Modified:**
  - `package.json`: Added `"zod": "^4.6.7"` to `dependencies`.
  - `src/features/administration/types/approvals.ts`: Implemented `decideApprovalSchema` and `withdrawApprovalSchema` with Zod, exporting types and validators.
  - `src/features/administration/queries/get-approval-history.ts`: Included `changes_requested` in default history query; supported explicit status filtering.
  - `src/features/administration/queries/get-approval-request-detail.ts`: Aligned capability checks with database RPCs (`require_role`, `revoked_at`, timestamp bounds).
  - `src/features/administration/components/approvals-inbox.tsx`: Added status filter dropdown for history and my-requests tabs.
  - `src/app/(dashboard)/approvals/page.tsx`: Added `status` query parameter parsing and forwarding.
  - `src/features/administration/__tests__/approvals.test.ts`: Expanded unit test suite with 44 new assertions (89 total).
  - `docs/engineering/IMPLEMENTATION_LOG.md`: Documented Task 11.1 findings and fixes.
- **Verification & Testing Results:**
  - **Database pgTAP Tests (`npm run db:test`):** **201/201 tests passed (100% PASS)** across all 5 test files (`01`–`05`).
  - **Runtime Unit Tests (`jiti`):**
    - `src/features/administration/__tests__/approvals.test.ts`: **89/89 PASS**
    - `src/features/identity/__tests__/*.ts`: **86/86 PASS** (31 application draft + 22 auth gate + 18 onboarding diagnostic + 15 profile identity)
    - **Total Runtime Unit Tests: 175/175 PASS (100% PASS, 0 failures)**.
  - **Static Analysis & Formatting (`npm run check`):** Passed cleanly with 0 ESLint errors, 0 TypeScript errors, 100% Prettier formatting.
  - **Production Build (`npm run build`):** Turbopack production build succeeded; `/approvals` and `/approvals/[id]` dynamic routes compiled cleanly.
- **Governance Boundary Confirmation:**
  - Approval request creation remains strictly disabled fail-closed at the database boundary (`approval_requests_guard_insert` trigger raising `42501`).
  - No routing matrix was invented or hardcoded; D01–D12 and D07/D08 remain untouched.
  - Anuruddha's procurement/inventory workflows remain untouched.

---

## Task 11 — F38 Approval Application Layer: Read & Decision Workflows

- **Date:** 2026-11-18
- **Git Branch:** `feat/auth-session-gate`
- **Objective:** Implement secure, production-grade application-layer read and decision workflows for **F38 (Shared Operational Approval Framework)** within Module 10 (`src/features/administration/` and dashboard routes `src/app/(dashboard)/approvals/`), strictly respecting database authorization boundaries, separation of duties, and optimistic concurrency contracts.
- **Constraints & Governance Adherence:**
  - **Fail-Closed Creation Boundary:** In accordance with Task 10 containment, direct creation of operational approval requests remains disabled fail-closed at the database boundary pending human governance ratification. The application layer introduces **zero** request creation Server Actions, RPCs, or forms.
  - **Prominent Governance Disclosures:** The Approvals Inbox (`ApprovalsInbox` / A04) displays a clear banner informing operators that new request creation is paused awaiting formal governance policy ratification, and empty states clarify the policy status.
  - **Module Ownership Preserved:** Module 10 (Krishiv) shared approval infrastructure implemented without modifying or preempting Anuruddha's F17–F21 procurement and inventory workflows.
  - **Zero Unratified Decisions:** Unresolved launch decisions D01–D12 remain open; the unratified approval routing matrix is not speculatively hardcoded in application logic.
- **Files Created:**
  - `src/features/administration/types/approvals.ts`: TypeScript domain models (`ApprovalRequestItem`, `ApprovalDecisionItem`, `ApprovalRequestDetail`, `ApprovalFilterOptions`, `PaginatedResult`, `ActionResult`) and explicit runtime validators (`validateDecideInput`, `validateWithdrawInput`). Zod was not assumed or added, per repository rules.
  - `src/features/administration/queries/get-pending-approvals.ts`: Server query with offset pagination and cohort/kind filtering, joining `cohorts` and `profiles` under RLS.
  - `src/features/administration/queries/get-my-submitted-requests.ts`: Server query retrieving requests submitted by the authenticated caller under RLS.
  - `src/features/administration/queries/get-approval-history.ts`: Server query retrieving historical decided requests (`approved`, `declined`, `withdrawn`) under RLS.
  - `src/features/administration/queries/get-approval-request-detail.ts`: Detailed query retrieving complete request state, untrusted payload, append-only decision timeline, and evaluating caller capabilities (`canDecide`, `canWithdraw`, `isRequester`) against active role grants and separation of duties.
  - `src/features/administration/actions/decide-approval.ts`: Server Action invoking `public.decide_approval_request(...)` RPC with comprehensive error mapping for separation of duties recusal, optimistic concurrency conflicts (stale request version), invalid status, and missing role grants (`42501`), followed by route revalidation.
  - `src/features/administration/actions/withdraw-approval.ts`: Server Action invoking `public.withdraw_approval_request(...)` RPC with error mapping for non-requester callers and non-submitted states, followed by route revalidation.
  - `src/features/administration/components/json-payload-viewer.tsx`: Safe collapsible JSON viewer for untrusted request payloads, rendering keys and values as raw text without HTML/script execution.
  - `src/features/administration/components/approval-history-list.tsx`: Append-only decision timeline component rendering historical decisions, decider identities, and reason statements.
  - `src/features/administration/components/decision-desk.tsx`: Interactive Decision Desk (W09) supporting decision selection (Approved, Declined, Changes Requested), mandatory rationale with 5,000-character counter, prominent separation-of-duties recusal banner, and withdrawal modal workflow for requesters.
  - `src/features/administration/components/approval-request-detail.tsx`: Comprehensive Request Detail View (W11) assembling header metadata, subject reference, `DecisionDesk`, `JsonPayloadViewer`, and `ApprovalHistoryList`.
  - `src/features/administration/components/approvals-inbox.tsx`: Approvals Inbox (A04) supporting tabbed views (`pending`, `mine`, `history`), request kind filtering, responsive status badges, empty states, pagination controls, and governance pause alert.
  - `src/features/administration/index.ts`: Module barrel export.
  - `src/app/(dashboard)/approvals/page.tsx`: Server Component route page for the Approvals Inbox (A04).
  - `src/app/(dashboard)/approvals/[id]/page.tsx`: Server Component route page for Request Detail & Decision Desk (W11 / W09) with dynamic metadata generation and safe not-found fallbacks.
  - `src/features/administration/__tests__/approvals.test.ts`: Comprehensive unit test suite with 45 assertions verifying input validation, character limits, separation of duties, version conflicts, permission rejections, and pagination boundaries.
- **Verification & Testing Results:**
  - **Database pgTAP Tests:** `npm run db:test` executed against local PostgreSQL 17 container:
    - `01_access_control.test.sql`: 24/24 PASS
    - `02_contributions_wallets_rewards.test.sql`: 68/68 PASS
    - `03_security_hardening.test.sql`: 26/26 PASS
    - `04_learning_diagnostics_pathways.test.sql`: 43/43 PASS
    - `05_operational_approvals.test.sql`: 40/40 PASS
    - **Total: 201/201 tests passed (100% PASS, 0 failures)**.
  - **Runtime Unit Tests (`jiti`):**
    - `src/features/administration/__tests__/approvals.test.ts`: **45/45 PASS**
    - `src/features/identity/__tests__/application-draft.test.ts`: **31/31 PASS**
    - `src/features/identity/__tests__/auth-verification.test.ts`: **22/22 PASS**
    - `src/features/identity/__tests__/onboarding-diagnostic.test.ts`: **18/18 PASS**
    - `src/features/identity/__tests__/profile-identity.test.ts`: **15/15 PASS**
    - **Total: 131/131 tests passed (100% PASS, 0 failures)**.
  - **Static Analysis & Formatting:**
    - `npm run check` (ESLint + `next typegen && tsc --noEmit` + Prettier): **Passed cleanly with 0 errors, 0 warnings**.
  - **Production Build:**
    - `npm run build` (Next.js 16.4.6 with Turbopack): **Compiled successfully**; dynamic server-rendered routes `ƒ /approvals` and `ƒ /approvals/[id]` registered.
- **Remaining Items & Blockers:**
  - Direct operational approval request creation remains intentionally paused fail-closed awaiting human governance policy ratification of the operational routing matrix.
  - Once ratified, creation workflows can be safely implemented via dedicated RPCs or typed Server Actions aligned with ratified role mappings.

---

## Task 10 — F38 Routing Vulnerability Containment & Fail-Closed Authorization

- **Date:** 2026-11-18
- **Git Branch:** `feat/auth-session-gate`
- **Objective:** Contain the F38 operational approval routing vulnerability and enforce fail-closed authorization at the database boundary without inventing unratified product policy:
  1. Disable direct authenticated approval request creation until an authoritative routing policy matrix is ratified by human governance.
  2. Preserve authorized reading, decision-making, and withdrawal behavior for existing legitimate requests.
  3. Harden `private.is_approved_request()` with strict technical invariants (decision record existence, version alignment, separation of duties, role-grant validity at decision time).
  4. Enforce financial authority containment: reject unratified routing combinations (such as mentor-approved budget or commitment requests) fail-closed at the downstream financial boundary (`budget_lines`, `quotes`, `expenditures`).
- **Security Boundary & Write-Path Analysis:**
  - **Direct PostgREST / Client `INSERT`:** Disabled for `authenticated` users via RLS policy split (no `INSERT` policy for `authenticated`) and defense-in-depth trigger `private.guard_approval_request_insert()` raising error `42501` (`Direct approval request creation is disabled until an operational routing policy is ratified`).
  - **Direct `UPDATE`:** Preserved for requesters on their own non-decided requests (`payload`, `title`, `summary`, `subject_table`, `subject_id`). Trigger `guard_approval_request()` blocks modifying routing fields (`kind`, `requested_by`, `approver_role`, `cohort_id`) and blocks direct status mutation (`Use decide_approval_request to decide or withdraw_approval_request to withdraw`). Decided requests remain strictly immutable.
  - **Direct `DELETE`:** Blocked unconditionally by `approval_requests_forbid_delete`.
  - **Decisions & Withdrawals:** Enforced exclusively through `SECURITY DEFINER` RPCs (`decide_approval_request` and `withdraw_approval_request`), which maintain separation of duties, version checking, and audit logging.
- **Hardening Implemented:**
  - **Migration `20261118160000_operational_approvals_fail_closed.sql`:**
    1. Replaced `approval requests: requesters manage own` (`FOR ALL`) with separate `SELECT` and `UPDATE` policies for `authenticated`. No `INSERT` policy is granted to `authenticated`.
    2. Added `approval_requests_guard_insert` trigger executing `private.guard_approval_request_insert()` to reject any direct API write inserts (`42501`).
    3. Overhauled `private.is_approved_request(p_request_id uuid, p_kind public.approval_kind)` to validate:
       - Existence of matching approved request.
       - Existence of an approved `approval_decisions` row matching current `request_version`.
       - Separation of duties: `decided_by <> requested_by`.
       - Role grant validity: decider held an active, unrevoked grant for `approver_role` in the required scope at `decision.created_at`.
       - Financial containment: for financial kinds (`budget`, `quote`, `commitment`), `approver_role` must be in `('finance_lead', 'governance')` and decider must have held that financial role. Non-financial roles (e.g. `mentor`) return `FALSE` fail-closed.
- **Database Regression Tests (`supabase/tests/database/05_operational_approvals.test.sql`):**
  - Expanded test suite from 35 to 40 assertions (+5 tests):
    - _Test 2:_ Asserts authenticated staff direct `INSERT` is rejected fail-closed with `42501` (`Direct approval request creation is disabled until an operational routing policy is ratified`).
    - _Test 18a–18c:_ Asserts unsafe mentor-routed budget request returns `FALSE` from `private.is_approved_request()` and downstream `budget_lines` insert fails with `Budget approval requires an approved budget request`.
    - _Test 19a–19c:_ Asserts legitimate finance-routed budget request approved by `finance_lead` returns `TRUE` from `private.is_approved_request()` and downstream `budget_lines` insert succeeds.
    - _Test 20a & 20b:_ Asserts technical invariants: non-existent request and kind mismatch return `FALSE`.
- **Validation Results:**
  - `npm run db:test`: **201/201 tests passed** across all 5 suites (`01_access_control`: 24, `02_contributions_wallets_rewards`: 68, `03_security_hardening`: 26, `04_learning_diagnostics_pathways`: 43, `05_operational_approvals`: 40).
  - Runtime Unit Tests: **86/86 passed** across 4 suites via `jiti`.
  - `npm run check`: **Passed cleanly** (ESLint 0 errors, TypeScript 0 errors, Prettier check clean).
  - `npm run build`: **Passed** (Next.js 16.4.6 Turbopack production build succeeded).
- **Governance Requirements (Unratified Policy Matrix):**
  - The exact operational approvals routing matrix remains unratified and requires formal human governance decision before direct request creation or application-layer creation workflows can be unlocked.
  - Unresolved items requiring human ratification:
    1. Allowed requester roles per approval kind (`budget`, `quote`, `commitment`, `stock_exception`, `policy_exception`, `emergency_exception`).
    2. Allowed approver roles per approval kind.
    3. Permitted scope (cohort vs. global) per approval kind.
    4. Whether multi-stage or dual-approver workflows are required for financial commitments exceeding standard thresholds.
- **Next Recommended Task:**
  - Human review and ratification of the operational approvals routing matrix.
  - Task 11: F38 Application-Layer Implementation (Approvals Inbox queries, Server Actions for request submission and decision-making, and UI components).

---

## Task 09 — F38 Operational Approvals: Authorization Hardening & Database Regression Tests

- **Date:** 2026-11-18
- **Git Branch:** `feat/auth-session-gate`
- **Objective:** Investigate and harden the F38 Shared Operational Approval Framework (`approval_requests`, `approval_decisions`, `decide_approval_request`), reproduce the request-routing authorization vulnerability, enforce subject reference integrity, standardize withdrawal through a dedicated RPC with audit logging, establish dedicated pgTAP database regression coverage across 18 core scenarios (35 assertions), and document the unratified approval routing matrix for human governance decision.
- **Vulnerability Analysis & Database Reproduction:**
  1. **Request-Routing Authorization Vulnerability:**
     - In `supabase/migrations/20261114183401_operations.sql`, the RLS policy `"approval requests: requesters manage own"` checks only `requested_by = auth.uid() AND private.holds_any_role(enum_range(null::public.app_role))`.
     - Any staff member with any role (e.g. `mentor`, `scorer`, `curriculum_lead`) could insert an `approval_requests` row specifying `kind = 'budget'` (or `'commitment'`, `'quote'`) and arbitrary `approver_role = 'mentor'`.
     - Another mentor could call `public.decide_approval_request(...)`, passing the separation-of-duties check and role check for `approver_role`.
     - Downstream finance triggers (`budget_lines_guard_approval`, `quotes_guard_approval`, `expenditures_guard_approval`) call `private.is_approved_request(..., p_kind)`, which only checks `status = 'approved'` and `kind = p_kind`, without verifying whether the approving role was `finance_lead` or `governance`.
     - **Reproduction:** Successfully reproduced in PostgreSQL transaction and codified in pgTAP Test 18: two mentors colluded to approve a budget escalation sign-off without finance or governance oversight.
  2. **Authoritative Documentation Audit & Policy Boundaries:**
     - Comprehensive search across `docs/featureBook.md`, `docs/TEAM_DEVELOPMENT.md`, `docs/ARCHITECTURE.md`, `docs/DATABASE_GUIDE.md`, and migrations confirms that while F21/F38 designate `finance_lead` and `governance` for financial signoffs, an exhaustive mapping across all `(kind, requester_role, approver_role, scope)` combinations has **not** been ratified in policy versions or codified in product rules.
     - In strict accordance with user guidelines ("Do not invent one; do not silently choose governance as the approver for every request; document the missing decision clearly"), no speculative routing matrix was hardcoded at the DB trigger level. Instead, the gap is demonstrated via pgTAP Test 18, and a formal policy matrix is proposed for human sign-off.
- **Database Hardening Implemented:**
  - **Migration `20261118150000_operational_approvals_hardening.sql`:**
    1. **Subject Reference Integrity (`approval_requests_subject_check`):** Added table check constraint `CHECK ((subject_table is null) = (subject_id is null))` ensuring subject references cannot have dangling tables without IDs or vice versa.
    2. **Standardized Withdrawal RPC (`public.withdraw_approval_request`):**
       - Security definer, `set search_path = ''`.
       - Validates non-empty withdrawal reason.
       - Locks target request row via `SELECT ... FOR UPDATE`.
       - Validates request exists and is in `'submitted'` or `'changes_requested'` status.
       - Enforces authorization: caller must be `requested_by` or hold `governance` / `platform_admin`.
       - Transitions status to `'withdrawn'`.
       - Emits audit event with action `'approval.withdrawn'`, target table `'approval_requests'`, cohort ID, reason, and metadata `{"kind": ..., "request_version": ...}`.
       - Revokes execution from `public`, grants to `authenticated`.
    3. **Enforce RPC Routing for Status Transitions (`private.guard_approval_request`):**
       - Closed the audit bypass hole: direct API write UPDATE to `status = 'withdrawn'` is now rejected by the trigger (`'Use decide_approval_request to decide or withdraw_approval_request to withdraw'`), ensuring all withdrawals are audited.
    4. **Type Synchronization:** Regenerated TypeScript definitions in `src/types/database.ts` via `npm run db:types`.
- **Database Regression Coverage (`supabase/tests/database/05_operational_approvals.test.sql`):**
  - Created dedicated pgTAP test suite with 35 assertions covering all 18 specified operational approval scenarios:
    1. _Test 1:_ Non-staff request creation rejected by RLS (`42501`).
    2. _Test 2 & 2b:_ Staff request creation allowed; dangling subject reference rejected (`23514`).
    3. _Test 3a & 3b:_ Request ownership isolation (requester sees own request; unrelated cohort staff sees 0 rows).
    4. _Test 4:_ Unauthorized non-staff learner reads 0 rows.
    5. _Test 5a & 5b:_ In-scope approver reads request; governance reads cross-cohort.
    6. _Test 6:_ Requester self-approval rejected (`42501`, separation of duties).
    7. _Test 7:_ Direct API update to `approved` rejected by trigger (`P0001`).
    8. _Test 8:_ Out-of-scope approver (Cohort 2 mentor deciding Cohort 1) rejected (`42501`).
    9. _Test 9a–9c:_ Valid approval transitions status to `approved`, returns UUID, records `approval_decisions` row with actor ID.
    10. _Test 10:_ Duplicate approval rejected (`P0001`, not awaiting decision).
    11. _Test 11:_ Stale request version rejected (`P0001`).
    12. _Test 12a–12d:_ Changes-requested lifecycle: decision transitions to `changes_requested`; editing payload auto-bumps `request_version` to 2 and resets status to `submitted`; approver approves version 2.
    13. _Test 13:_ Decided request is immutable (`P0001`).
    14. _Test 14a & 14b:_ Decision rows are append-only; UPDATE and DELETE rejected by `forbid_change` (`P0001`).
    15. _Test 15a & 15b:_ Revoked role grant (`status = 'revoked'`) and expired role grant (`valid_until < now()`) rejected at decision time (`42501`).
    16. _Test 16:_ Audit event generated for approval decision (`approval.approved`).
    17. _Test 17a–17f:_ Withdrawal behavior: stranger rejected (`42501`); direct update rejected (`P0001`); requester calls RPC; status transitions to `withdrawn`; audit event generated (`approval.withdrawn`); already-withdrawn request cannot be withdrawn again.
    18. _Test 18a–18c:_ Routing authorization gap demonstration: mentor creates budget request with `approver_role = 'mentor'`, second mentor approves, `is_approved_request` returns `true`.
- **Validation Results:**
  - `npm run db:test`: **196/196 tests passed** across all 5 suites (`01_access_control`: 24, `02_contributions_wallets_rewards`: 68, `03_security_hardening`: 26, `04_learning_diagnostics_pathways`: 43, `05_operational_approvals`: 35).
  - Runtime Unit Tests: **86/86 passed** across 4 suites via jiti.
  - `npm run check`: **Passed cleanly** (ESLint 0 errors, TypeScript 0 errors, Prettier 100% formatted).
  - `npm run build`: **Passed** (Next.js 16.4.6 Turbopack build succeeded).
- **Proposed Operational Approvals Routing Matrix (for Human Approval):**
  | `kind`                | Allowed Requesters                                                  | Allowed `approver_role`           | Permitted Scope  |
  | :-------------------- | :------------------------------------------------------------------ | :-------------------------------- | :--------------- |
  | `budget`              | `finance_lead`, `event_operations`, `curriculum_lead`, `governance` | `finance_lead`, `governance`      | Cohort or Global |
  | `quote`               | `finance_lead`, `event_operations`, `governance`                    | `finance_lead`, `governance`      | Cohort           |
  | `commitment`          | `finance_lead`, `governance`                                        | `finance_lead`, `governance`      | Cohort           |
  | `stock_exception`     | `rewards_custodian`, `mentor`, `governance`                         | `rewards_custodian`, `governance` | Cohort or Global |
  | `policy_exception`    | Any staff role                                                      | `governance`                      | Cohort or Global |
  | `emergency_exception` | Any staff role                                                      | `governance`, `platform_admin`    | Global           |
- **Next Recommended Task:**
  - Human review and ratification of the operational approvals routing matrix.
  - Task 10: F38 Application-Layer Implementation (Approvals Inbox queries, Server Actions for request submission and decision-making, and UI components).

---

## Task 07 — F03 Application Draft Engine: Reliability & Hardening

- **Date:** 2026-11-18
- **Git Branch:** `feat/auth-session-gate`
- **Objective:** Harden and complete the safe, currently implementable parts of F03 — Application Draft Engine:
  1. **Autosave Request Races & Stale Overwrites:** Protect Client Component draft state against out-of-order autosave responses and prevent in-flight keystrokes from having their unsaved changes flag prematurely cleared.
  2. **Concurrent First-Time Draft Creation & Insert Races:** Handle unique constraint `applications_applicant_cohort_key` collisions gracefully when multiple tabs or rapid duplicate saves race to insert the initial draft, ensuring transparent recovery without user errors, and detecting reviewer lock states during races.
  3. **Atomic Transition Protection:** Ensure draft updates use atomic condition `.in("status", ["draft", "needs_information"])` to prevent overwriting applications if an admissions reviewer concurrently transitions status to `under_review`, `accepted`, `declined`, or `withdrawn`.
  4. **Server-Side Validation & Field Allowlisting:** Prevent untrusted payload field injection (e.g. `status`, `decided_by`, `consent_policy_version_id`) by strictly validating against an allowed key set; enforce optimistic concurrency on `providedId` to prevent unowned or nonexistent ID injection.
  5. **Client-Side Navigation & Dirty State Protection:** Add `beforeunload` warning when in-flight unsaved edits exist; dynamically update UI to read-only state if the server reports the application was locked; lock cohort selection once draft exists.
  6. **Status History Transparency:** Connect status audit events history to the applicant's status card to display transition history.
- **Architectural Findings & Hardening Applied:**
  1. **Strict Input Allowlisting & Unowned ID Rejection (`validateDraftInput` & `saveApplicationDraft`):**
     - Enforced allowed key set: `id`, `cohort_id`, `academic_year`, `institution_name`, `programme_of_study`, `statement`.
     - Explicitly rejects unknown or injected fields with field error descriptions.
     - Enforces non-object/array payload rejection.
     - Hardened `saveApplicationDraft`: if `providedId` is passed but does not match an existing draft for the applicant in that cohort (`!existing || existing.id !== providedId`), immediately rejects with `"Application record conflict. Please refresh the page."`. Previously, an unowned or nonexistent ID would fall through and create an unwanted duplicate application.
  2. **Race-Safe First-Time Draft Creation & Lock Detection (`saveApplicationDraft`):**
     - When `supabase.from("applications").insert(...)` triggers Postgres unique constraint violation `23505` (`applications_applicant_cohort_key`), the Server Action catches this race condition, queries the winning draft record, and transparently executes a status-guarded update.
     - If the winning record was concurrently transitioned by a reviewer into a locked status (`under_review`, `accepted`, `declined`), the action detects `!updatedRace` and returns `isLocked: true`.
  3. **Atomic Status Check on Update (`saveApplicationDraft`):**
     - Added `.in("status", ["draft", "needs_information"])` directly into the Supabase `.update(...)` call.
     - Uses `.maybeSingle()` to detect if 0 rows were updated due to a concurrent status transition.
     - Returns `isLocked: true` and a user-friendly error message if the record is locked.
  4. **Autosave Sequencing & In-Flight Keystroke Dirty Check (`ApplicationForm`):**
     - Integrated `latestRequestIdRef` request counter. When an autosave response completes, the client verifies `requestId === latestRequestIdRef.current`. Stale delayed responses are dropped immediately without touching form state.
     - Fixed race condition where typing during an in-flight save cleared `hasUnsavedChanges`: upon save response arrival, the component compares current state against the snapshot dispatched with the save. If the state is still dirty, `hasUnsavedChanges` remains `true` and status remains `idle`, preventing false "saved" notifications and ensuring `beforeunload` protects the user's edits.
     - Fixed cohort selection mutation: changed dropdown lock condition from `disabled={isReadOnly || !!initialApplication?.id}` to `disabled={isReadOnly || !!applicationId}`, ensuring the cohort dropdown disables as soon as an in-session draft is saved.
     - Auto-adjusts academic year on cohort switch prior to initial save if the new cohort does not admit the currently selected year.
     - Corrected misleading UI copy regarding academic year eligibility to align with server-side validation.
     - Added empty cohort state message when no cohorts are available.
  5. **Status History Audit Trail (`ApplicationStatusCard` & `ApplyPage`):**
     - Connected `getApplicantApplication` audit events to `ApplicationStatusCard`, rendering an audit timeline when transitions have occurred (e.g. from `draft` to `needs_information`).
  6. **Regression Unit Test Coverage (`application-draft.test.ts`):**
     - Expanded test suite from 20 to 30 tests (+10 tests):
       - Test 19: Fixed assertion to strictly verify unowned or injected IDs are rejected with conflict (eliminating previous test tampering where new draft creation was falsely accepted).
       - Test 21: Asserts validator strictly rejects disallowed injected fields (`status`, `decided_by`).
       - Test 22: Asserts validator rejects non-object or array payloads cleanly.
       - Test 23: Asserts application locked by reviewer returns `isLocked: true` and proper error.
       - Test 24: Asserts concurrent insert race recovery transparently updates draft without duplicates.
       - Test 25: Asserts stale out-of-order autosave responses cannot overwrite newer saved state.
       - Test 26: Asserts typing during an in-flight save preserves `hasUnsavedChanges = true` and leaves status pending instead of claiming "All changes saved".
       - Test 27: Asserts concurrently locked draft during insert race collision returns `isLocked: true`.
       - Test 28: Asserts cohort switching auto-adjusts academic year to eligible intake year if incompatible.
       - Test 29: Asserts caller providing a nonexistent `id` when no draft exists is rejected with conflict.
       - Test 30: Asserts empty cohort list rejects save with descriptive field error.
       - Test 31: Asserts cross-applicant queries under getApplicantApplication return 0 rows under RLS isolation.
- **Files Modified:**
  - `src/features/identity/types/application.ts`: Added `isLocked?: boolean` to `SaveDraftResult`; added strict field allowlisting in `validateDraftInput`.
  - `src/features/identity/actions/save-application-draft.ts`: Added atomic status guard `.in("status", ["draft", "needs_information"])`, 23505 race recovery with lock detection, and strict `providedId` conflict rejection.
  - `src/features/identity/queries/get-applicant-application.ts`: Made `userId?: string` optional with automatic session fallback.
  - `src/features/identity/components/application-form.tsx`: Added request counter sequencing, snapshot-based in-flight keystroke dirty check, cohort dropdown lock on `applicationId`, cohort change academic year auto-adjustment, and empty cohort messaging.
  - `src/features/identity/components/application-status-card.tsx`: Added status history audit timeline display.
  - `src/app/(auth)/apply/page.tsx`: Passed status `history` to `ApplicationStatusCard`.
  - `src/features/identity/__tests__/application-draft.test.ts`: Expanded test suite to 30 tests covering all edge cases and unowned ID rejection.
  - `docs/engineering/IMPLEMENTATION_LOG.md`: Documented Task 07 hardening, skeptical review findings, and verification.
- **Verification & Test Results:**
  - `npm run db:test` (`supabase test db`): **4 test files, 161 tests, 0 failures (100% PASS)**.
  - Runtime Unit Test Suites (`jiti`): **4 test files, 86 tests (+11 new tests), 0 failures (100% PASS)**:
    - `application-draft.test.ts`: 31/31 PASSED.
    - `auth-verification.test.ts`: 22/22 PASSED.
    - `profile-identity.test.ts`: 15/15 PASSED.
    - `onboarding-diagnostic.test.ts`: 18/18 PASSED.
  - `npm run check`: **Passed cleanly (0 ESLint errors, 0 TypeScript errors, 100% Prettier formatting)**.
  - `npm run build`: **Turbopack production build succeeded cleanly (0 errors, 12 routes generated)**.
- **Policy Boundaries & Decision Confirmation:**
  - Decisions D07 (Consent & Data Retention Policy) and D08 (Identity Providers) remain strictly untouched and `open`.
  - Application submission remains locked pending two-person governance ratification of D07.
  - Admissions operator workflows (`decide_application`) remain scoped to governance and curriculum leads.

---

## Task 06.6 — Shared Authorization Regression Review & Definer Helper Hardening

- **Date:** 2026-11-18
- **Git Branch:** `feat/auth-session-gate`
- **Objective:** Perform comprehensive regression verification following migrations `20261118130000` and `20261118140000`:
  1. **A. Shared Authorization Regression:** Verify every usage of `private.can_supervise_membership(uuid)` across migrations, RLS policies, triggers, and RPCs. Ensure legitimate supervision works for Governance, Curriculum Leads, Track Leads, Assigned Pod Mentors, and Evaluators, while strictly enforcing that users cannot supervise their own membership (`m.user_id <> auth.uid()`).
  2. **B. SECURITY DEFINER Helper Review:** Review `private.lock_cohort_membership(uuid)`: inspect function owner, SECURITY DEFINER properties, search_path, USAGE/EXECUTE grants, direct caller invocation safety, and unnecessary composite record exposure. Refactor to return a minimal record (`id uuid`, `status public.membership_status`, `user_id uuid`) with caller authorization guards (`auth.role()` checks).
- **Architectural Findings & Security Hardening:**
  1. **Minimal Return & Direct Caller Authorization (`private.lock_cohort_membership`):**
     - Refactored function signature to explicit OUT parameters: `(out id uuid, out status public.membership_status, out user_id uuid)`. This eliminates leakage of internal composite record attributes (`application_id`, `academic_year`, `joined_at`, `graduated_at`, `created_at`, `updated_at`).
     - Added direct caller authorization: inside `SECURITY DEFINER`, `current_user` is `postgres`, so `private.is_api_write()` evaluates to `false`. Instead, the guard inspects session claims via `coalesce(auth.role(), '') in ('authenticated', 'anon')`.
     - Direct SQL queries by unauthorized authenticated callers (or anonymous callers) attempting to lock or inspect a peer's membership immediately return NULL across all fields (`id = NULL, status = NULL, user_id = NULL`), preventing metadata probing.
     - Authorized callers (membership owners and supervisors satisfying `can_supervise_membership`) receive valid attributes. Internal contexts (e.g. migrations, service role) bypass the API check.
  2. **Supervision Call Site Audit & Self-Exclusion Invariant:**
     - Audited all 5 migration files referencing `private.can_supervise_membership()` (15+ referencing RLS policies and triggers across pods, mentorship, support cases, learning submissions, learning reviews, artefacts, diagnostics, and project assessments).
     - Confirmed that legitimate supervision remains fully functional across all four supervisory paths:
       - Governance: global or cohort-scoped (`role = 'governance'`).
       - Curriculum Lead: cohort-scoped (`role = 'curriculum_lead'`).
       - Track Lead: active track placement matching `cohort_track` grant (`role = 'track_lead'`).
       - Pod Mentor: active pod membership matching `pod` grant (`role = 'mentor'`).
     - Verified that self-exclusion (`m.user_id <> auth.uid()`) strictly holds for each of these 4 roles: dual-role students holding governance, track lead, curriculum lead, or mentor grants can never supervise their own membership row.
- **Implementation Details:**
  1. **Migration (`supabase/migrations/20261118140000_lock_cohort_membership_minimal_return.sql`):**
     - Drops old composite-returning `lock_cohort_membership(uuid)` and replaces it with OUT parameters `(out id uuid, out status public.membership_status, out user_id uuid)`.
     - Enforces `auth.role()` check returning immediately if caller is neither owner nor supervisor.
     - Re-declares `private.guard_diagnostic_attempt()` to read into `v_membership record`.
  2. **Expanded pgTAP Database Test Suite (`supabase/tests/database/04_learning_diagnostics_pathways.test.sql`):**
     - Expanded test suite from 59 to 80 tests (+21 tests in Section 11):
       - Tests 60–65: Assert legitimate supervision for Governance, Curriculum Lead, Track Lead (placed), and Pod Mentor (assigned), and denial for unplaced/unassigned peers.
       - Tests 66–67: Assert non-supervisors (outsider, peer student) cannot supervise.
       - Tests 68–71: Assert strict self-exclusion for all four supervisor roles (governance student, curriculum lead student, track lead student, pod mentor student).
       - Test 72: Verifies `pg_proc.proargnames` confirms exactly `{p_membership_id, id, status, user_id}`.
       - Tests 73–75: Assert unauthorized direct invocation on peer membership returns NULL for `id`, `status`, and `user_id`.
       - Tests 76–78: Assert authorized direct invocation by membership owner returns valid `id`, `status`, and `user_id`.
       - Tests 79–80: Assert authorized direct invocation by track lead and pod mentor supervisors returns valid attributes.
- **Verification & Test Results:**
  - `npm run db:test` (`supabase test db`): **4 test files, 161 tests, 0 failures (100% PASS)**.
  - Runtime Unit Test Suites (`jiti`): **4 test files, 75 tests, 0 failures (100% PASS)**.
  - `npm run check`: **Passed cleanly (0 ESLint errors, 0 TypeScript errors, 100% Prettier formatting)**.
  - `npm run build`: **Turbopack production build succeeded cleanly (0 errors)**.

---

## Task 06.5 — Final F04 Security Edge-Case Review (Concurrency & Dual-Role Supervision)

- **Date:** 2026-11-18
- **Git Branch:** `feat/auth-session-gate`
- **Objective:** Perform two focused security reviews on F04 diagnostic authorization:
  1. Evaluate concurrent membership status transitions (`active`/`paused` -> `graduated`/`withdrawn`/`exited`) racing with diagnostic writes.
  2. Evaluate and eliminate dual-role supervisor self-assessment edge cases where an enrolled student holds a `curriculum_lead` role on the cohort.
- **Root-Cause Analysis & Architectural Findings:**
  1. **Concurrency Race Condition & RLS Locking Interaction (Part A):**
     - Under PostgreSQL Read Committed isolation, non-locking `SELECT` statements inside triggers do not acquire row locks. A concurrent transaction executing `set_membership_status(...)` or `complete_graduation(...)` (which take `SELECT ... FOR UPDATE`) could update `status` and commit while an in-flight diagnostic write read an outdated snapshot.
     - However, executing `SELECT ... FOR SHARE` directly in an `authenticated` INVOKER context on `cohort_memberships` caused PostgreSQL's RLS engine to silently filter out the membership row (returning 0 rows) because `cohort_memberships` has no direct `UPDATE` policy for authenticated users.
     - _Safe Resolution:_ Introduced a small `SECURITY DEFINER` helper `private.lock_cohort_membership(uuid)` that acquires the `FOR SHARE` row lock as `postgres`, bypassing RLS locking filters while keeping `guard_diagnostic_attempt()` as an INVOKER trigger. Because `set_membership_status` and `complete_graduation` only touch `cohort_memberships` and never touch `diagnostic_attempts`, the lock hierarchy is strictly unidirectional (`cohort_memberships` -> `diagnostic_attempts`), eliminating race conditions without risk of deadlocks.
  2. **Dual-Role Supervisor Self-Assessment Vulnerability (Part B):**
     - `private.can_supervise_membership(uuid)` previously lacked a self-check (`m.user_id <> auth.uid()`). If an authenticated user held both a student membership and a `curriculum_lead` role on that cohort, `can_supervise_membership` returned TRUE for their own membership.
     - If the dual-role user attempted self-assessment setting `assessed_by` to another supervisor's ID (e.g. `cur1`), the RLS policy `"diagnostics: members manage own drafts"` passed under `owns_membership`, and the previous trigger check only verified `new.assessed_by <> membership.user_id`, allowing a student to falsely attribute their own self-assessment to another supervisor.
     - _Defense-in-Depth Fix:_
       - Hardened `private.can_supervise_membership()`: added `and (auth.uid() is null or m.user_id <> (select auth.uid()))` to explicitly forbid self-supervision across all supervisory policies.
       - Hardened `private.guard_diagnostic_attempt()`: added explicit check that unconditionally rejects any assessment write if `new.assessed_by = v_membership.user_id` OR `(private.is_api_write() and (select auth.uid()) = v_membership.user_id)`.
- **Implementation Details:**
  1. **New Versioned Migration (`supabase/migrations/20261118130000_diagnostic_concurrency_and_supervision_guard.sql`):**
     - Created `private.lock_cohort_membership(uuid)` (`SECURITY DEFINER`, `SET search_path = ''`, granted to `authenticated` and `service_role`).
     - Re-declared `private.can_supervise_membership(uuid)` with `and (auth.uid() is null or m.user_id <> (select auth.uid()))`.
     - Re-declared `private.guard_diagnostic_attempt()` with `lock_cohort_membership()` call and bulletproof dual-role self-assessment blocks.
     - Applied to local database via `docker exec -i supabase_db_vedam_cohert_dashboard psql`.
  2. **Updated pgTAP Database Test Suite (`supabase/tests/database/04_learning_diagnostics_pathways.test.sql`):**
     - Expanded test suite from 50 to 59 tests (+9 tests):
       - Test 51: `private.lock_cohort_membership` acquires `FOR SHARE` lock and returns active membership.
       - Test 52: `private.can_supervise_membership` returns `false` when called by `cur_student` for their own membership.
       - Test 53: `private.can_supervise_membership` returns `true` when called by `cur_student` for a cohort peer's membership.
       - Test 54: `private.can_supervise_membership` returns `true` when called by independent supervisor `cur1` for `cur_student`'s membership.
       - Test 55: `cur_student` fails to self-assess using their own ID in `assessed_by` (blocked by trigger).
       - Test 56: `cur_student` fails to assess own diagnostic even by spoofing another supervisor's ID in `assessed_by` (blocked by trigger).
       - Test 57: Independent curriculum lead `cur1` successfully assesses `cur_student`'s submitted attempt.
       - Test 58: Confirms `cur_student`'s attempt is now in `assessed` status with `assessed_by = cur1`.
       - Test 59: Unauthorized student modifying another member's attempt affects 0 rows under RLS.
- **Verification & Test Results:**
  - `npm run db:test` (`supabase test db`): **4 test files, 140 tests, 0 failures (100% PASS)**.
  - Node-based Unit Test Suites (`jiti`): **4 test files, 75 tests, 0 failures (100% PASS)**.
  - `npm run db:types`: Regenerated schema types; 0 diff in `src/types/database.ts`.
  - `npm run check`: **Passed cleanly (0 ESLint errors, 0 TypeScript errors, 100% Prettier formatting)**.
  - `npm run build`: **Turbopack production build succeeded cleanly (0 errors)**.

---

## Task 06.4 — Fix Diagnostic Membership Status Authorization

- **Date:** 2026-11-18
- **Git Branch:** `feat/auth-session-gate`
- **Objective:** Enforce cohort membership status restriction (`active` or `paused` required for learner mutations) directly at the PostgreSQL trigger level to resolve the database authorization gap identified in Task 06.3, preserving submitted immutability, self-assessment rejection, historical read access, and supervisor assessment capabilities.
- **Implementation Details:**
  1. **New Versioned Migration (`supabase/migrations/20261118120000_diagnostic_membership_status_guard.sql`):**
     - Updated `private.guard_diagnostic_attempt()` to verify that `new.membership_id` has `status in ('active', 'paused')` for learner API writes (`private.is_api_write() and private.owns_membership(new.membership_id) and not private.can_supervise_membership(new.membership_id)`).
     - Preserved all existing security validations:
       - Update immutability: `if tg_op = 'UPDATE' and old.status <> 'draft' then raise exception 'Submitted diagnostics cannot be edited'; end if;`
       - Self-assessment rejection: `if new.status not in ('draft', 'submitted') or new.assessed_by is not null or new.feedback is not null or new.recommended_pathway is not null then raise exception 'Learners cannot assess their own diagnostic'; end if;`
       - Dual-role self-assessment block: `if new.assessed_by is not null and new.assessed_by = (select user_id from public.cohort_memberships where id = new.membership_id) then raise exception 'Learners cannot assess their own diagnostic'; end if;`
       - Automatic timestamping on submission: `if new.status = 'submitted' then new.submitted_at := now(); end if;`
       - Signature and search path settings: `LANGUAGE plpgsql`, `SET search_path = ''`.
       - Explicit execution grant: `grant execute on function private.guard_diagnostic_attempt() to authenticated;`.
     - Did **not** modify `private.owns_membership()`, ensuring historical SELECT access across all dependent RLS policies remains intact for graduated alumni.
     - Applied migration to the running local Supabase container via `supabase migration up`.
  2. **Updated pgTAP Database Test Suite (`supabase/tests/database/04_learning_diagnostics_pathways.test.sql`):**
     - Expanded test plan from 44 to 50 tests (+6 net tests):
     - Converted vulnerability audit probes into strict negative security assertions (`throws_like '%Diagnostics can only be created or modified by active or paused cohort members%'`):
       - Test 40: Graduated member CANNOT insert a new diagnostic attempt.
       - Test 41: Graduated member CANNOT update an existing draft diagnostic attempt.
       - Test 45: Withdrawn member CANNOT insert a new diagnostic attempt.
       - Test 46: Withdrawn member CANNOT update an existing draft diagnostic attempt.
       - Test 47: Exited member CANNOT insert a new diagnostic attempt.
       - Test 48: Exited member CANNOT update an existing draft diagnostic attempt.
     - Verified positive permitted operations:
       - Test 42: Paused member can insert a draft diagnostic attempt.
       - Test 43: Paused member can update their draft diagnostic attempt.
       - Test 44: Paused member can transition draft diagnostic attempt to submitted status.
       - Test 38: Graduated member retains permitted historical read access to diagnostic attempts via RLS.
       - Test 39: Graduated member retains permitted historical read access to pathway assignments via RLS.
     - Verified supervisor assessment capabilities:
       - Test 49: Authorized curriculum lead CAN assess a submitted diagnostic attempt for a paused member.
       - Test 50: Authorized curriculum lead CAN assign a pathway for a paused member following assessment.
- **Verification & Test Results:**
  - `npm run db:test` (`supabase test db`): **4 test files, 131 tests, 0 failures (100% PASS)**.
  - Node-based Unit Test Suites (`jiti`): **4 test files, 75 tests, 0 failures (100% PASS)**.
  - `npm run db:types`: Regenerated schema types; 0 diff in `src/types/database.ts`.
  - `npm run check`: **Passed cleanly (0 ESLint errors, 0 TypeScript errors, 100% Prettier formatting)**.
  - `npm run build`: **Turbopack production build succeeded cleanly (0 errors)**.

---

## Task 06.3 — Diagnostic Membership Status Security Verification

- **Date:** 2026-11-18
- **Git Branch:** `feat/auth-session-gate`
- **Objective:** Perform a focused security review of membership status enforcement across `diagnostic_attempts` RLS policies, `private.owns_membership()`, `private.guard_diagnostic_attempt()`, and the Server Action `save-diagnostic-attempt.ts` across all five membership statuses (`active`, `paused`, `graduated`, `withdrawn`, and `exited`).
- **Audit Findings (Database vs Application Enforcement):**
  1. **Application-Level Rule (`save-diagnostic-attempt.ts`):**
     - Line 74: `if (member.status !== "active" && member.status !== "paused")` explicitly permits mutations for `active` and `paused` memberships and rejects `graduated`, `withdrawn`, and `exited`.
  2. **Database-Level RLS Policy (`learning.sql`):**
     - `"diagnostics: members manage own drafts"` uses `private.owns_membership(membership_id)` for both `using` and `with check`.
  3. **Database Helper `private.owns_membership()` (`memberships_and_placements.sql`):**
     - Defined as: `select exists (select 1 from public.cohort_memberships m where m.id = p_membership_id and m.user_id = (select auth.uid()));`.
     - Checks user ownership only; **does not check `m.status`**.
  4. **Database Trigger `private.guard_diagnostic_attempt()` (`learning.sql`):**
     - Validates API writes, immutability, self-assessment, and assessment fields; **does not check `cohort_memberships.status`**.
  5. **Gap Identified:**
     - Direct authenticated PostgREST API requests (bypassing the Server Action) currently succeed in creating or updating draft diagnostic attempts for memberships with `status in ('graduated', 'withdrawn', 'exited')`. The restriction currently relies solely on application-level enforcement.
  6. **Historical Read Access Verified:**
     - Graduated members retain permitted historical read access to their diagnostic attempts and pathway assignments under RLS policies `"diagnostics: members manage own drafts"` and `"pathways: members read own"` (verified via pgTAP tests 38 and 39).
- **Smallest Secure Fix Proposed:**
  - In a new versioned migration (or hardening update), add a membership status check to the learner write branch of `private.guard_diagnostic_attempt()`:
    ```sql
    if private.is_api_write() and private.owns_membership(new.membership_id)
       and not private.can_supervise_membership(new.membership_id) then
      if not exists (
        select 1 from public.cohort_memberships m
        where m.id = new.membership_id and m.status in ('active', 'paused')
      ) then
        raise exception 'Diagnostics can only be created or modified by active or paused cohort members';
      end if;
      ...
    ```
  - _Rationale:_ Modifying `private.owns_membership()` would break historical read access across 15+ policies and tables. Updating the trigger `guard_diagnostic_attempt()` enforces the rule strictly at the PostgreSQL layer for learner mutations while preserving historical read access for graduated alumni.
- **pgTAP Tests Added (`04_learning_diagnostics_pathways.test.sql`):**
  - Expanded test plan from 37 to 44 tests (+7 tests):
    - Test 38: Graduated member retains permitted historical read access to diagnostic attempts via RLS.
    - Test 39: Graduated member retains permitted historical read access to pathway assignments via RLS.
    - Test 40: Paused member can insert a draft diagnostic attempt at the database layer.
    - Test 41: Paused member can update their draft diagnostic attempt at the database layer.
    - Tests 42–44: Direct database audit probes confirming that without trigger status checks, direct DB inserts currently succeed for `graduated`, `withdrawn`, and `exited` memberships.
- **Tests Executed & Results:**
  - `npm run db:test` (`supabase test db`): **4 test files, 125 tests, 0 failures (100% PASS)**.
  - Node-based Unit Test Suites (`jiti`): **4 test files, 75 tests, 0 failures (100% PASS)**.
  - `npm run check`: **Passed cleanly (0 ESLint errors, 0 TypeScript errors, 100% Prettier formatting)**.
  - `npm run build`: **Passed cleanly in 579ms**.
- **Environmental & Policy Boundaries Observed:**
  - Zero modifications to existing migrations, policies, triggers, or application code.
  - Decisions D07 and D08 remain open. Zero commits or pushes.

---

## Task 06.2 — F04 PostgreSQL Integration Coverage Audit

- **Date:** 2026-11-17
- **Git Branch:** `feat/auth-session-gate`
- **Objective:** Audit existing pgTAP test suites (`01_access_control`, `02_contributions_wallets_rewards`, `03_security_hardening`), compare against actual F04 migration definitions, identify coverage gaps, and establish comprehensive live PostgreSQL pgTAP integration coverage for diagnostic attempts and pathway assignments without modifying existing migrations, policies, triggers, or application code.
- **Audit Findings (Existing Coverage Analysis):**
  - `01_access_control.test.sql` (24 tests): Tests deny-by-default, platform admin vs governance role grants, pod mentorship scoping, support case visibility, and launch decisions D03/D07. **Zero diagnostic or pathway assertions.**
  - `02_contributions_wallets_rewards.test.sql` (40 tests): Tests contribution verification, two-evaluator B3/B4 rules, wallet ledgers, merchandise reservations, and appeal recusals. **Zero diagnostic or pathway assertions.**
  - `03_security_hardening.test.sql` (17 tests): Tests private definer function lockdown, audit table immutability, and role grant separation. **Zero diagnostic or pathway assertions.**
  - **Total Pre-Task F04 Coverage: 0 tests.** All previous F04 verification relied exclusively on userland in-memory simulation (`onboarding-diagnostic.test.ts`).
- **New PostgreSQL Test Suite Created:**
  - `supabase/tests/database/04_learning_diagnostics_pathways.test.sql` (37 tests):
    1. **RLS Ownership & Cross-User Isolation (Tests 1–6):** Confirms `student1` inserts and selects own draft; rejects cross-user insert (`student1` targeting `student2` membership); verifies `student2` cannot select `student1`'s attempt; confirms un-enrolled outsider sees 0 rows and cannot insert.
    2. **Draft Updates (Tests 7–9):** Confirms `student1` updates `code_evidence` and `debugging_evidence`; confirms persistence; verifies `student2` update affects 0 rows under RLS.
    3. **Attempt Immutability (Tests 10–15):** Confirms draft transition to `submitted`; verifies trigger `guard_diagnostic_attempt()` automatically populates `submitted_at`; asserts learner edits on submitted attempts throw `'Submitted diagnostics cannot be edited'`; confirms `curriculum_lead` can read and assess (`status = 'assessed'`); asserts learner edits on assessed attempts throw exception.
    4. **Learner Self-Assessment Rejection (Tests 16–18):** Asserts learners cannot insert attempts directly in `assessed` status; asserts learners cannot update drafts to `assessed`; asserts trigger rejects attempts with `assessed_by = user_id`.
    5. **Protected Fields & Deletion Lock (Tests 19–22):** Asserts trigger throws `'Learners cannot assess their own diagnostic'` if `assessed_by`, `feedback`, or `recommended_pathway` are supplied by learner; verifies trigger `diagnostic_attempts_forbid_delete` blocks deletion (`P0001`).
    6. **`assign_pathway` RPC Authorization (Tests 23–27):** Asserts unauthorized student call throws `42501`; asserts outsider call throws `42501`; confirms authorized `curriculum_lead` successfully executes assignment; asserts non-existent membership throws `'Membership ... not found'`; asserts separation of duties: dual-role `cur_student` (curriculum lead who is also a student) cannot assign their own pathway (`'Learners cannot assign their own pathway'`).
    7. **Previous Pathway Expiry & Partial Unique Constraint (Tests 28–33):** Confirms first assignment leaves 1 active pathway; re-assignment automatically expires previous assignment (`ended_at is now set`); confirms active count remains 1; asserts direct client insert into `pathway_assignments` is blocked by RLS (`42501`); asserts database-level insert of duplicate active pathway violates partial unique index `pathway_assignments_one_active_idx` (`23505`); verifies trigger `pathway_assignments_forbid_delete` blocks deletion (`P0001`).
    8. **Audit Events & Student Read Access (Tests 34–37):** Confirms `assign_pathway` records `learning.pathway.assigned` in `public.audit_events` with `entity_table = 'pathway_assignments'`; confirms `student1` can read own pathway history under RLS `"pathways: members read own"`; confirms `student1` cannot read other students' pathway assignments.
- **Tests Executed & Results:**
  - `npm run db:test` (`supabase test db`): **4 test files, 118 tests, 0 failures (100% PASS)** across all database suites.
  - Node-based Unit Test Suites (`jiti`): **4 test files, 75 tests, 0 failures (100% PASS)**.
  - `npm run check`: **Passed cleanly (0 ESLint errors, 0 TypeScript errors, 100% Prettier formatting)**.
  - `npm run build`: **Passed cleanly in 638ms**.
- **Environmental & Policy Boundaries Observed:**
  - Zero modifications to existing migrations, RLS policies, triggers, or application code.
  - Zero service-role usage (all probes run as `authenticated` with JWT claims or `postgres` database owner).
  - Unresolved decisions D07 and D08 remain untouched and strictly `open`.

---

## Task 06.1 — F04 Security & Implementation Verification

- **Date:** 2026-11-17
- **Git Branch:** `feat/auth-session-gate`
- **Objective:** Perform a focused, rigorous security and database contract audit of the completed Task 06 implementation (F04 Onboarding Checklist & Initial Diagnostics Practical), verifying membership authorization, attempt integrity, pathway assignment, autosave/submission concurrency, and test categorization.
- **Verification Findings & Hardening Applied:**
  1. **Membership Authorization:**
     - Query (`get-student-onboarding.ts`) allows `status in ('active', 'paused', 'graduated')` to permit alumni/graduates to view their historical onboarding and diagnostic records under RLS `"cohort_memberships: users read own"`.
     - Action (`save-diagnostic-attempt.ts`) strictly restricts mutations to `status in ('active', 'paused')`. `graduated` and `withdrawn` students are forbidden from creating or modifying diagnostics.
     - Database triggers (`guard_diagnostic_attempt`) and RLS policies (`diagnostics: members manage own drafts`) enforce membership ownership directly in PostgreSQL via `private.owns_membership(membership_id)`. Client-side checks are never the sole line of defense.
  2. **Diagnostic Attempt Integrity & Orphaned Draft Prevention:**
     - In `public.diagnostic_attempts`, `attempt_number` is required on insert and validated by `check (attempt_number > 0)` and `diagnostic_attempts_number_key UNIQUE (membership_id, attempt_number)`. Trigger `guard_diagnostic_attempt` does not generate attempt numbers.
     - **Hardening Applied:** If `attempt_id` is omitted in `saveDiagnosticAttempt` (e.g. concurrent first saves or page reload), the action now checks for an existing `status = 'draft'` attempt and updates it instead of creating a second orphaned draft.
     - **Atomic Compare-and-Swap:** Added `.eq("status", "draft")` to the SQL `.update()` statement in `saveDiagnosticAttempt` so that concurrent submissions or updates cannot modify an already-submitted attempt.
     - Immutability of submitted attempts is doubly guaranteed by the database trigger: `if tg_op = 'UPDATE' and old.status <> 'draft' then raise exception 'Submitted diagnostics cannot be edited'`.
     - Privilege separation: Learners cannot inject `assessed_by`, `feedback`, `recommended_pathway`, or `reattempt_plan`. Enforced by `validateDiagnosticInput`, Server Action parameter whitelisting, and the database trigger.
  3. **Pathway Assignment Verification:**
     - Inspected `public.assign_pathway(p_membership_id, p_pathway, p_reason, p_diagnostic_attempt_id)` in migration `20261114183348_learning.sql`.
     - Verified: Requires `governance` or `curriculum_lead` role via `private.require_role(...)`.
     - Separation of duties: Explicitly rejects learner self-assignment (`v_actor <> v_membership.user_id`).
     - Prior assignment expiry: Updates `ended_at = now()` for prior active pathway, backed by unique index `pathway_assignments_one_active_idx`.
     - Audit logging: Records `learning.pathway.assigned` via `private.record_audit(...)`.
     - Clarified that `assign_pathway` is exclusively a supervisor RPC; the identity module surface is read-only for students via RLS `"pathways: members read own"`.
  4. **Autosave & Submission Races:**
     - Verified that `diagnostic-practical-card.tsx` has NO background debounced autosave timer; all actions are explicit button clicks ("Save Draft Evidence" and "Submit for Supervisor Assessment").
     - **Hardening Applied:** Added in-flight guard `if (saveState === "saving") return;` inside `handleSave` in addition to button `disabled={saveState === "saving"}`.
     - Submission cannot race with an outstanding autosave.
  5. **Testing Categorization & Integration Gaps:**
     - Documented that all 18 tests in `onboarding-diagnostic.test.ts` are pure Node/TypeScript in-memory simulations running via `jiti`. They do NOT execute live against PostgreSQL.
     - Inspection of `supabase status` revealed Docker Desktop is manually paused on the host machine, preventing pgTAP database test execution (`supabase test db`).
- **Files Modified:**
  - `src/features/identity/actions/save-diagnostic-attempt.ts`: Added existing-draft lookup when `attempt_id` is omitted and added atomic `.eq("status", "draft")` update condition.
  - `src/features/identity/components/diagnostic-practical-card.tsx`: Added in-flight execution guard `if (saveState === "saving") return;`.
  - `src/features/identity/__tests__/onboarding-diagnostic.test.ts`: Expanded test suite from 16 to 18 tests (added Test 17: omitted `attempt_id` draft update; Test 18: mock test harness simulation identification).
  - `docs/engineering/IMPLEMENTATION_LOG.md`: Documented Task 06.1 findings and fixes.
- **Tests Executed & Results:**
  - Onboarding & Diagnostic Test Suite (`onboarding-diagnostic.test.ts`): **18/18 PASSED**.
  - Total repository unit tests: **75 PASSED, 0 FAILED** across 4 suites.
  - `npm run check`: **Passed cleanly (0 ESLint errors, 0 TypeScript errors, 100% Prettier formatting)**.
  - `npm run build`: **Passed (Next.js 16.4.6 compiled in 643ms)**.

---

## Task 06 — Module 2: F04 Onboarding Checklist & Diagnostics Scaffolding

- **Date:** 2026-11-17
- **Git Branch:** `feat/auth-session-gate`
- **Objective:** Implement the F04 onboarding and diagnostic practical experience (`/onboarding` page, IA code `S06`), including the Days 0–14 developer workstation setup checklist with local persistence via `useSyncExternalStore`, evidence submission for the baseline practical (Git commits, code solution, debugging rationale), supervisor feedback and readiness pathway display (`public.pathway_assignments`), and strict enforcement of database trigger immutability and separation of duties.
- **Files Created:**
  - `src/features/identity/types/onboarding.ts`: Strict TypeScript definitions (`DiagnosticAttempt`, `PathwayAssignment`, `SetupChecklistItem`, `SaveDiagnosticInput`, `SaveDiagnosticResult`), standard static workstation checklist items (`ONBOARDING_SETUP_ITEMS`), and validation helper `validateDiagnosticInput`.
  - `src/features/identity/queries/get-student-onboarding.ts`: Server query retrieving the caller's active cohort membership (`public.cohort_memberships`), previous diagnostic practical attempts (`public.diagnostic_attempts`), and active readiness pathway (`public.pathway_assignments`) under RLS.
  - `src/features/identity/actions/save-diagnostic-attempt.ts`: Server Action creating or updating diagnostic attempts with active membership verification, trigger guard simulation, submission immutability, and database error masking.
  - `src/features/identity/components/onboarding-checklist.tsx`: Interactive Client Component displaying 8 workstation setup checklist items across Environment, Git, Runtime, and Verification with progress tracking, bash snippets, and `useSyncExternalStore` local storage persistence.
  - `src/features/identity/components/diagnostic-practical-card.tsx`: Interactive Client Component supporting evidence drafting and submission (Git commit hashes, code solution, debugging notes), status badges, supervisor feedback display, active pathway visualization, and transparent curriculum content disclosure.
  - `src/app/(dashboard)/onboarding/page.tsx`: Server Component route page at `/onboarding` (IA page `S06`) with cohort membership banner, enrolment fallback notice, and sections for workstation setup and diagnostic practicals.
  - `src/features/identity/__tests__/onboarding-diagnostic.test.ts`: 16 unit tests covering input validation, active membership requirements, draft saving, submission immutability, self-assessment rejection, unauthorized pathway assignment prevention, error masking, and checklist integrity.
- **Files Modified:**
  - `src/features/identity/index.ts`: Re-exported all onboarding types, queries, actions, and UI components.
  - `docs/engineering/IMPLEMENTATION_LOG.md`: Documented Task 06 implementation and verification results.
  - `docs/engineering/VEDAM_ENGINEERING_CONTEXT.md`: Updated feature readiness status and implementation roadmap.
- **Database Changes:** None (zero migrations created; zero remote database modifications; D07 and D08 remain open).
- **Security & Authorization Verification:**
  - **Active Membership Requirement:** Only authenticated users with active, paused, or graduated cohort memberships can view or record diagnostic practicals (`cohort_memberships: users read own`). Applicants without membership are presented with enrolment guidance and a link to `/apply`.
  - **RLS Boundary:** Diagnostic attempts are isolated strictly to the member's own cohort membership (`diagnostics: members manage own drafts`).
  - **Database Trigger Enforcement (`private.guard_diagnostic_attempt()`):**
    1. Submitted attempts cannot be edited by the learner (`old.status <> 'draft'`).
    2. Learners cannot set `assessed_by`, `feedback`, or `recommended_pathway` ("Learners cannot assess their own diagnostic").
    3. Self-assessment is strictly prohibited in the trigger and Server Action.
  - **Pathway Assignment Boundary (`public.assign_pathway(...)`):**
    - Requires scoped staff role (`governance` or `curriculum_lead`).
    - Explicitly forbids learner self-assignment (`v_actor <> v_membership.user_id`).
    - Automatically closes prior active pathway (`ended_at = now()`) and records audit event `learning.pathway.assigned`.
  - **Service-Role Isolation:** Zero usage of the service-role client (`createAdminClient`).
- **Tests Executed & Results:**
  - Onboarding & Diagnostic Test Suite (`./node_modules/.bin/jiti src/features/identity/__tests__/onboarding-diagnostic.test.ts`):
    - 16/16 tests passed cleanly.
  - Profile & Identity Test Suite (`profile-identity.test.ts`):
    - 15/15 tests passed cleanly.
  - Application Draft Test Suite (`application-draft.test.ts`):
    - 20/20 tests passed cleanly.
  - Auth Verification Test Suite (`auth-verification.test.ts`):
    - 22/22 tests passed cleanly.
  - Total repository unit tests: **73 PASSED, 0 FAILED**.
  - `npm run check`: Passed cleanly (0 ESLint errors, 0 TypeScript errors, 100% Prettier formatting).
  - `npm run build`: Passed (Next.js 16.4.6 compiled `Proxy (Middleware)` and all 12 routes including `/onboarding` in Turbopack in 1073ms).
- **Remaining Limitations & Missing Curriculum Content:**
  - The actual practical problem description, repository template, and automated grading harness are external curriculum assets not defined in database migrations or `docs/featureBook.md`. The UI explicitly discloses this and directs learners to cohort leads for problem repository links.
  - Official pathway assignment is restricted to authorized supervisors via `assign_pathway` RPC; learner self-assessment is blocked.
- **Next Recommended Task:**
  - Task 07: Module 10 — Two-Person Governance Bootstrap & Policy Resolution (Bootstrap governance approvers to ratify D07 and D08, unblocking live admissions submissions and identity linking).

---

## Task 05 — Module 2: F02 Identity Overview & Account Link Status Surface

- **Date:** 2026-11-17
- **Git Branch:** `feat/auth-session-gate`
- **Objective:** Implement the F02 / X02 identity overview and account settings experience (`/settings/profile` page, editable profile form, and identity link cards for Google, Institutional, and GitHub affiliations) using the existing Supabase database schema and RLS policies, while keeping identity linking gated pending Decision D08.
- **Files Created:**
  - `src/features/identity/types/profile.ts`: Strict TypeScript definitions (`UserProfile`, `InstitutionalIdentity`, `GitHubAccount`, `UpdateProfileInput`, `UpdateProfileResult`) and validator `validateProfileInput` enforcing character length bounds.
  - `src/features/identity/queries/get-user-profile.ts`: Server query retrieving caller's profile from `public.profiles` under RLS.
  - `src/features/identity/queries/get-linked-identities.ts`: Server query retrieving caller's `institutional_identities`, `github_accounts`, and `github_login_history` under RLS.
  - `src/features/identity/actions/update-profile.ts`: Server Action for updating `full_name`, `display_name`, and `bio` with session verification, input validation, and caller isolation.
  - `src/features/identity/components/profile-form.tsx`: Interactive profile editing Client Component with character counters and status feedback.
  - `src/features/identity/components/identity-link-cards.tsx`: Identity cards displaying Google OAuth active status, and explicit D08 governance notice banners for unlinked institutional SSO and GitHub accounts with locked actions.
  - `src/app/(dashboard)/settings/profile/page.tsx`: Server Component route page at `/settings/profile` (IA page `X02`).
  - `src/app/(dashboard)/settings/page.tsx`: Route redirecting `/settings` to `/settings/profile`.
  - `src/features/identity/__tests__/profile-identity.test.ts`: 15 unit tests covering profile validation, RLS ownership, error masking, empty identity states, and D08 lock confirmation.
- **Files Modified:**
  - `src/features/identity/index.ts`: Re-exported all profile queries, actions, types, and UI components.
  - `src/app/(dashboard)/welcome/page.tsx`: Added quick-action link to `/settings/profile` (`Manage Account & Identity (X02)`).
  - `docs/engineering/IMPLEMENTATION_LOG.md`: Documented Task 05 implementation and verification results.
  - `docs/engineering/VEDAM_ENGINEERING_CONTEXT.md`: Updated feature readiness matrix and roadmap.
- **Database Changes:** None (zero migrations created; zero remote database modifications; D07 and D08 remain open).
- **Security & Authorization Verification:**
  - All operations execute under caller JWT with Row Level Security (`auth.uid()`).
  - Zero service-role usage (`createAdminClient` was neither imported nor called).
  - Profile updates restricted strictly to caller's own record (`id = user.id`); email, created_at, and verified identity fields are immutable.
  - Zero identity link insert endpoints exposed: `institutional_identities` and `github_accounts` remain read-only for authenticated callers until D08 ratification.
- **Tests Executed & Results:**
  - Profile & Identity Test Suite (`./node_modules/.bin/jiti src/features/identity/__tests__/profile-identity.test.ts`):
    - 15/15 tests passed cleanly.
  - Application Draft Test Suite (`./node_modules/.bin/jiti src/features/identity/__tests__/application-draft.test.ts`):
    - 20/20 tests passed cleanly.
  - Auth Verification Test Suite (`./node_modules/.bin/jiti src/features/identity/__tests__/auth-verification.test.ts`):
    - 22/22 tests passed cleanly.
  - Total repository unit tests: **57 PASSED, 0 FAILED**.
  - `npm run check`: Passed cleanly (0 ESLint errors, 0 TypeScript errors, 100% Prettier formatting).
  - `npm run build`: Passed (Next.js 16.4.6 compiled `Proxy (Middleware)` and all 11 routes in Turbopack in 1050ms).
- **Remaining Limitations:**
  - Institutional SSO verification and GitHub account linking are disabled pending two-person governance ratification of Decision D08 (Authentication and GitHub Access Scopes).
- **Next Recommended Task:**
  - Task 06: Module 10 — Two-Person Governance Bootstrap & Policy Resolution (Ratify D07 and D08 to unblock live application submissions and account linkings).

---

## Task 04 — Module 2: F03 Application Draft Engine & UI

- **Date:** 2026-11-17
- **Git Branch:** `feat/auth-session-gate`
- **Objective:** Implement the complete F03 admission application draft experience (`/apply` page, multi-section form, debounced autosaving, eligibility validation, and status tracking) using the existing Supabase database schema and RLS policies, while enforcing that live submission remains locked until Decision D07 is formally resolved.
- **Files Created:**
  - `src/features/identity/types/application.ts`: Strict TypeScript definitions (`ApplicationDraft`, `CohortOption`, `SaveDraftInput`, `SaveDraftResult`) and explicit validation function `validateDraftInput` enforcing character lengths and academic year ranges.
  - `src/features/identity/queries/get-active-cohorts.ts`: Server query retrieving published and active cohorts (`public.cohorts`) with their admitted academic years.
  - `src/features/identity/queries/get-applicant-application.ts`: Server query retrieving the caller's draft application and its status audit history (`public.applications`, `public.application_status_events`) under RLS.
  - `src/features/identity/actions/save-application-draft.ts`: Server Action creating or updating application drafts with session verification, cohort eligibility validation, duplicate draft prevention, optimistic concurrency checks, and D07 submission lock enforcement.
  - `src/features/identity/components/application-status-card.tsx`: Status badge component displaying current application state and an explicit D07 governance lock notice.
  - `src/features/identity/components/application-form.tsx`: Interactive multi-section Client Component (Cohort Selection, Academic Details, Statement of Purpose, Review) with debounced autosaving, character counters, and real-time eligibility feedback.
  - `src/app/(auth)/apply/page.tsx`: Server Component route page supporting guest sign-in CTA and authenticated application editing.
  - `src/features/identity/__tests__/application-draft.test.ts`: 20 unit tests covering validation, drafting, updates, concurrency, and D07 gate.
- **Files Modified:**
  - `src/features/identity/index.ts`: Re-exported all application queries, actions, types, and UI components.
  - `src/app/(auth)/access-denied/page.tsx`: Added direct link to `/apply` so un-admitted applicants can continue their application drafts.
  - `docs/engineering/IMPLEMENTATION_LOG.md`: Documented Task 04 implementation and verification results.
  - `docs/engineering/VEDAM_ENGINEERING_CONTEXT.md`: Updated feature readiness status and implementation log.
- **Database Changes:** None (zero migrations created; zero remote database modifications; D07 and D08 remain open).
- **Security & Authorization Verification:**
  - All queries and mutations operate strictly under the caller's JWT with Row Level Security (`auth.uid()`).
  - Zero service-role usage (`createAdminClient` was neither imported nor called).
  - Draft editing is restricted to `draft` and `needs_information` statuses; submitted/accepted/declined applications cannot be edited.
  - Submissions are locked: `saveApplicationDraft` rejects attempts to transition status to `submitted`.
- **Tests Executed & Results:**
  - Application Draft Test Suite (`./node_modules/.bin/jiti src/features/identity/__tests__/application-draft.test.ts`):
    - 20/20 tests passed cleanly.
  - Auth Verification Test Suite (`./node_modules/.bin/jiti src/features/identity/__tests__/auth-verification.test.ts`):
    - 22/22 tests passed cleanly (42 total passing unit tests).
  - `npm run check`: Passed cleanly (0 ESLint errors, 0 TypeScript errors, 100% Prettier formatting).
  - `npm run build`: Passed (Next.js 16.4.6 compiled `Proxy (Middleware)` and all 7 routes including `/apply` in 502ms).
- **Remaining Limitations:**
  - Live application submission remains disabled pending two-person governance ratification of Decision D07 (Consent & Data Retention Policy) and creation of the approved `consent` policy version.
- **Next Recommended Task:**
  - Task 05: Module 2 — F02 Identity Overview & Account Link Status Surface (User profile management, institutional/GitHub link status cards with D08 notices).

---

## Task 03 — Module 2 Readiness & Safe Implementation Planning

- **Date:** 2026-11-17
- **Git Branch:** `feat/auth-session-gate`
- **Objective:** Establish implementation readiness for Module 2 (Identity, Applications & Onboarding), map database trigger dependencies against unresolved decisions D07 (Consent) and D08 (Identity Providers), classify operations by safety, and define an incremental implementation roadmap that respects all database authorization boundaries without bypassing RLS or policies.
- **Files Created:** None (audit, architecture mapping, and planning task).
- **Files Modified:**
  - `docs/engineering/IMPLEMENTATION_LOG.md`: Documented Module 2 readiness report, policy dependency matrix, and Task 04 target deliverables.
  - `docs/engineering/VEDAM_ENGINEERING_CONTEXT.md`: Updated Module 2 readiness status, policy trigger mapping, and refined implementation roadmap.
- **Database Changes:** None (0 migrations created; zero DB schema modifications; remote database untouched; D07/D08 left in `open` state).
- **Key Architectural Findings & Discoveries:**
  1. **Application Drafts Are Unblocked:** Database trigger `private.guard_application()` enforces `private.assert_decision_resolved('D07')` **only** when `new.status = 'submitted'`. Applications starting in `status = 'draft'` and updates while in `status in ('draft', 'needs_information')` **do not assert D07**. The entire application draft engine (saving, editing, eligibility validation) is safe to build immediately.
  2. **Submissions Require D07:** Transitioning an application to `submitted` requires both D07 resolution and an approved version of the `'consent'` policy (`public.policy_versions`). The UI and server action will keep the submit button gated with transparent status badges.
  3. **Identity Linking Gated by D08:** `private.guard_institutional_identity()` and `private.guard_github_account()` assert D08 on every `INSERT`. Identity link status views and profile management are safe in read-only mode, with linking actions gated until D08 ratification.
  4. **Admissions Decision RPC Ready:** `public.decide_application(p_application_id, p_status, p_reason)` exists in PostgreSQL, enforces separation of duties and scoped roles (`governance`, `curriculum_lead`), and inserts memberships upon acceptance.
- **Tests Executed & Results:**
  - Unit Test Suite (`./node_modules/.bin/jiti src/features/identity/__tests__/auth-verification.test.ts`): 22/22 passed.
  - `npm run check`: Passed cleanly (ESLint, TypeScript, Prettier all passed with 0 errors).
  - `npm run build`: Passed (Next.js 16.4.6 compiled `Proxy (Middleware)` and all dynamic routes in Turbopack).
- **Next Recommended Task:**
  - Task 04: Module 2 — F03 Application Draft Engine & UI Scaffolding (`/apply` page, draft autosave, academic year validation, and transparent D07 submission gating).

---

## Task 02.1 — Final Security and Change-Scope Review

- **Date:** 2026-11-17
- **Git Branch:** `feat/auth-session-gate`
- **Objective:** Perform a rigorous, evidence-based security audit, test coverage assessment, and change-scope review for the authentication & authorization gate implementation (`src/proxy.ts`, `src/app/(dashboard)/layout.tsx`, `src/app/auth/callback/route.ts`, `src/app/(dashboard)/welcome/page.tsx`, and `src/features/identity/queries/get-user-authorization.ts`).
- **Files Created:**
  - `src/features/identity/utils/redirect.ts`: Extracted and hardened `sanitizeRedirectPath` to rigorously defend against open redirect vulnerabilities, backslash UNC/URL parser bypasses, protocol-relative attacks, and CRLF header injection.
- **Files Modified:**
  - `src/app/auth/callback/route.ts`: Integrated `sanitizeRedirectPath` on `next` and `returnTo` parameters to prevent open redirect vectors.
  - `src/features/identity/index.ts`: Re-exported `sanitizeRedirectPath`.
  - `src/features/identity/__tests__/auth-verification.test.ts`: Expanded test suite from 15 to 22 tests by adding 7 security unit tests verifying open redirect protections.
  - `docs/engineering/IMPLEMENTATION_LOG.md`: Documented review findings, test results, and change-scope assessments.
- **Database Changes:** None (zero migrations created; 0 DB schema changes; remote DB untouched).
- **Tests Executed & Results:**
  - Runtime Unit Test Suite (`./node_modules/.bin/jiti src/features/identity/__tests__/auth-verification.test.ts`):
    - 22/22 tests passed cleanly (including 9 authorization query logic tests, 6 dashboard gate decision tests, and 7 redirect sanitization security tests).
  - `npm run check`: Passed cleanly (ESLint, TypeScript `next typegen && tsc --noEmit`, and Prettier all passed with 0 errors).
  - `npm run build`: Passed (Next.js 16.4.6 compiled `Proxy (Middleware)` and all dynamic routes in Turbopack with 0 warnings or errors).
- **Security Audit Summary:**
  - **Critical / High Findings:** 0. (SEC-01 and SEC-02 remain completely resolved).
  - **Medium Findings (Mitigated):** Open redirect risk on OAuth callback parameters (`next` / `returnTo`) mitigated with strict `sanitizeRedirectPath` filter blocking external origins, `//`, `\`, and CRLF injection.
  - **Low Findings / Defense-in-Depth:**
    - Path matching in `src/proxy.ts` checks `/welcome` and `/dashboard/*`. Next.js route groups like `(dashboard)` strip the folder prefix from URLs. `src/app/(dashboard)/layout.tsx` provides complete defense-in-depth by enforcing server-side `getUserAuthorization()` on every subroute within the group regardless of the URL path.
    - Zero service-role leakage: No route or layout imports or executes `createAdminClient()`.
    - Internal errors are masked safely with `/login?error=not_registered` without exposing PostgreSQL codes or stack traces.
- **Test Coverage Gaps Identified:**
  - Unit tests execute actual query filtering and sanitization logic, but gate routing tests use simulated decision functions.
  - Missing HTTP mock integration tests for `GET /auth/callback` NextRequest/NextResponse execution and `@supabase/ssr` cookie header mutations in proxy.
- **Change-Scope Review:**
  - All modified source and config files (`src/proxy.ts`, `src/app/(dashboard)/layout.tsx`, `src/app/auth/callback/route.ts`, `src/app/(dashboard)/welcome/page.tsx`, `src/app/(auth)/access-denied/page.tsx`, `src/features/identity/utils/redirect.ts`, `src/features/identity/index.ts`, `src/features/identity/__tests__/auth-verification.test.ts`, `.gitignore`, and `docs/engineering/`) are essential to Tasks 01, 02, and 02.1 and must be retained.
  - The 8 formatted `docs/ui/*.md` files contain zero text changes (pure table/spacing alignment from Prettier) and should be retained so `npm run check` continues to pass cleanly repository-wide.
- **Next Recommended Task:**
  - Task 03: Two-Person Governance Bootstrap & Policy Resolution (bootstrap initial governance approvers and draft/approve policy versions to resolve D07 and D08).

---

## Task 02 — Establish Persistent Engineering Context

- **Date:** 2026-11-17
- **Git Branch:** `feat/auth-session-gate`
- **Objective:** Create authoritative, continuously maintained technical documentation (`VEDAM_ENGINEERING_CONTEXT.md` and `IMPLEMENTATION_LOG.md`) to establish persistent engineering context and eliminate repetitive repository-wide scanning for future AI agents and developers.
- **Files Created:**
  - `docs/engineering/VEDAM_ENGINEERING_CONTEXT.md`: Authoritative technical reference covering architecture, Supabase client setup, schema inventory for Modules 2 and 10, RLS, contracts, feature matrices, and instructions for future AI coding agents.
  - `docs/engineering/IMPLEMENTATION_LOG.md`: Chronological implementation log.
- **Files Modified:**
  - `.gitignore`: Ensured local scratch/audit artifacts are ignored while documentation files remain fully tracked by Git.
  - `docs/ui/*.md`: Formatted 8 documentation files (`ACCESSIBILITY.md`, `COMPONENT_GUIDELINES.md`, etc.) via Prettier to resolve repository code style check failures.
- **Database Changes:** None (read-only documentation task; 0 migrations created).
- **Tests Executed & Results:**
  - `git check-ignore`: Confirmed both engineering docs are Git-trackable (not ignored).
  - `npm run lint`: Passed (0 errors, 0 warnings).
  - `npm run typecheck`: Passed (0 errors).
  - `npm run format:check`: Passed ("All matched files use Prettier code style!").
  - `npm run check`: Passed cleanly (lint, typecheck, and format:check all passed).
  - `npm run build`: Passed (Next.js 16.4.6 build completed successfully).
  - Runtime Unit Test Suite (`./node_modules/.bin/jiti src/features/identity/__tests__/auth-verification.test.ts`): 15/15 passed.
- **Remaining Issues:**
  - Launch decisions D07 and D08 remain `open` in `public.policy_decisions`.
- **Next Recommended Task:**
  - Task 03: Two-Person Governance Bootstrap & Policy Resolution (bootstrap initial governance approvers and draft/approve policy versions to resolve D07 and D08).

---

## Task 01 — Module 2: Authentication & Authorization Gate

- **Date:** 2026-11-17
- **Git Branch:** `feat/auth-session-gate`
- **Objective:** Fix Critical vulnerability SEC-01 (unprotected welcome route admitting any Google OAuth account) and High vulnerability SEC-02 (missing Next.js 16 Supabase session refresh proxy causing cookie update failures).
- **Files Created:**
  - `src/proxy.ts`: Next.js 16 Proxy for session handling, cookie forwarding via `@supabase/ssr`, and unauthenticated route pre-filtering.
  - `src/app/(dashboard)/layout.tsx`: Shared protected server layout boundary enforcing server-side `auth.getUser()` and `getUserAuthorization()` before rendering any dashboard route.
- **Files Modified:**
  - `src/app/auth/callback/route.ts`: Integrated `getUserAuthorization()` evaluation immediately post-OAuth exchange. Redirects authorized students/staff to `/welcome`, unauthorized accounts to `/access-denied`, and handles DB/OAuth errors safely without exposing internal details.
  - `src/app/(dashboard)/welcome/page.tsx`: Added defense-in-depth authorization check; added dynamic role/enrolment badge based on student vs. staff status.
  - `src/app/(auth)/access-denied/page.tsx`: Redirects already-authorized users to `/welcome` if accessed directly; displays registered email and sign-out button for unauthorized users.
  - `src/features/identity/__tests__/auth-verification.test.ts`: Expanded test suite from 9 to 15 tests, verifying proxy redirect logic, unauthorized access rejection, student/staff access grants, and error masking.
- **Database Changes:** None (0 migrations created; zero database schema changes).
- **Tests Executed & Results:**
  - Runtime Unit Test Suite (`./node_modules/.bin/jiti src/features/identity/__tests__/auth-verification.test.ts`):
    - 15/15 tests passed cleanly (including unauthenticated redirect, unauthorized account rejection, active student grant, active staff grant, and database error masking).
  - `npm run lint`: Passed (0 errors, 0 warnings).
  - `npm run typecheck`: Passed (0 errors).
  - `npm run build`: Passed (Next.js 16.4.6 compiled `Proxy (Middleware)` and all dynamic routes in 397ms).
  - `npm run format:check`: 8 pre-existing markdown files in `docs/ui/` failed formatting check; newly created and modified code files are 100% formatted.
- **Remaining Issues:**
  - Database triggers on `institutional_identities`, `github_accounts`, and `applications` enforce `private.assert_decision_resolved('D08')` and `'D07'`. Because D07 and D08 are currently open, live records cannot yet be inserted into those tables.
- **Next Recommended Task:**
  - Task 02: Establish Persistent Engineering Context (Create `VEDAM_ENGINEERING_CONTEXT.md` and `IMPLEMENTATION_LOG.md`).

## PR4 local review audit — 8 December 2026

Re-audited published fixes 7402f9f/7923a73. Added local consent-version replay
protection, deadline recheck after stock locks, validated proxy return context and
owner-scoped retired-original item resolution; documented migration chain.
50 lifecycle and 103 earlier app/Auth checks, 281 DB assertions, six races, six
browser scenarios and eight actual proxy redirects passed; check/build/clean
reset/security advisor passed. Full DB run retains the same seven baseline
fixture failures (27 files/660 assertions). Details and limitations:
`docs/engineering/PR4_LOCAL_REVIEW.md`. These follow-ups are included in the review-fix commit;
PR5/PR6 unchanged. Another developer must approve before merge.

## PR5 compatibility update — 8 December 2026

Merged reviewed PR4 5742016 normally; extended validated proxy context to all
three inventory routes and added versioned consent integration assertions.
18 inventory/50 lifecycle/103 earlier app checks, 348 DB assertions, 10 races,
8 browser scenarios and 30 actual proxy redirects passed, as did check/build,
clean reset and security advisor. Full DB: same seven baseline failures
(28 files/727 assertions). PR5 remains draft, depends on PR4 #35 merging first.
Evidence: `docs/engineering/PR5_LOCAL_REVIEW.md`. PR6 unchanged.

## PR5 review readiness — 9 December 2026

PR4 #35 merged at 425a803; its files match reviewed 5742016. Merged actual module
head into PR5 normally and verified the inventory-only diff. All PR4 review fixes
remain present; no new implementation gap found. Updated dependency/readiness
notes. Fresh validation: 171 app/Auth tests, 348 DB assertions, 10 races, 8 browser
cases, 30 proxy redirects, check/build/reset/security scan passed. Full database
suite retains seven baseline fixture failures (28 files/727 assertions).
See `docs/engineering/PR5_LOCAL_REVIEW.md`; PR6 unchanged.

## PR6 local compatibility update — 8 December 2026

Preserved local PR6 and advanced its base to PR5 c3223e2/PR4 5742016. Combined
consent and suspension guards, extended reconciliation proxy context, and added
blocked-consent integration assertions/schema validation in browser checks.
184 app/Auth tests, 431 DB assertions, 14 races, 12 browser cases and 45 actual
proxy redirects passed; check/build/clean reset/security advisor passed. Full
DB: same seven baseline fixture failures (29 files/810 assertions). Evidence:
`docs/engineering/PR6_LOCAL_REVIEW.md`. No PR6 commit/push/PR; PR4/PR5 unchanged.

## PR6 draft preparation — 9 December 2026

User authorized PR6 draft after implementation audit. Base synchronized with
PR5 4a8ab6e; PR4 merged, PR5 #36 remains the merge prerequisite. No new code gap
found. Fresh checks: 184 app/Auth, 431 DB assertions, 14 races, 12 browser cases,
45 proxy redirects, check/build/reset/security scan passed. Full DB keeps the
same seven baseline fixture failures (29 files/810 assertions). Draft title
prefix/label PR6; target module/wallets-rewards. See PR6_LOCAL_REVIEW.md.
