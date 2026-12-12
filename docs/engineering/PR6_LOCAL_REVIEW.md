# PR6 — F20 physical counts and stock reconciliation

**Ready-for-review audit. Contribution PR6 #40.**

PR5 #36 merged at `befb87c`. PR6 includes that actual merge and targets
`module/wallets-rewards` with a standalone stock reconciliation diff.

Rechecked direct route access, scoped RPC authorization, independent review,
immutable retry intent, stock locks, linked approval payloads, terms rollover,
approved price, reservation snapshots and post-save cursor preservation.
Adjustment controls now hide Apply if the approval link is missing or the
reviewed count or counters are stale. Independent rejection remains available.
The database still verifies the exact approval and stock under locks.

Fresh validation passed 187 app/Auth tests, 473 targeted DB assertions,
16 concurrency cases, 12 browser control checks, six live form journeys and
45 proxy checks. Check, build, clean schema initialization, generated public
types, security advisor and credential scan passed. The full DB run still
reports seven existing fixture failures (29 files and 852 assertions).
Full Google OAuth remains pending.

## Local compatibility update with PR5 review fixes — 11 December 2026

Integrated PR5 commit `00ddbcc` and reconciled the shared forms and navigation
helpers. The draft remains open while PR5 is under review. When PR5 merges,
synchronize with the actual merged branch before marking PR6 ready.

- Terms rollover stays available for the item while a size is suspended. The
  reviewed-price publication command still respects the PR6 variant gate.
  pgTAP verifies the gate after rollover, denial with current terms and the
  exact price, and publication after an independent reconciliation.
- Count and adjustment routes keep both history cursors through sign-in, the
  request-ID redirect, save, and recovery of an already recorded request.
  Switching variants clears the previous variant's history cursors.
- Manual proposal immutability, F33 import retries, draft/record navigation,
  and the reviewed-price signature come from PR5. No new PR6 migration was
  required.

Local verification passed 187 app/Auth tests, 473 focused DB assertions
(including 94 PR6), 16 concurrent database scenarios and 12 browser control
scenarios. Six authenticated live form journeys and 45 proxy redirects also
passed. Check, build, isolated clean reset, security advisor and credential scan
passed. The full DB run executed 852 assertions across 29 files and reproduced
the same seven baseline fixture failures. Google OAuth remains pending.

## Publication audit — 9 December 2026

Rechecked physical counts, exact source-bound F38 approvals, independent checking,
immutable retry outcomes, stale snapshots, stock capacity and held/quarantined
units, suspension/explicit release, owner-only visibility and validated proxy
navigation against current PR4/PR5. No additional application implementation gap found. The final concurrency run
exposed race-dependent fixture wallet exhaustion. The runner now asserts the
losing holds, explicitly releases unfinished requests through owner commands,
and uses the second member for the later handover scenario. No grants or wallet
balances were fabricated to make the test pass.
Preserved PR6 work while advancing its base; resolved documentation overlaps
without changing existing migrations or prerequisite implementation. Updated
stale prerequisite and local-only notes; historical sections below describe
prior local snapshots rather than current publication status.

Fresh validation passed: 184 application/Auth tests, 431 DB assertions across
ten relevant suites, 14 real concurrent-session scenarios, 12 browser scenarios,
45 actual proxy redirects, check, production build, isolated clean reset,
security advisor (no findings) and credential scan (568 paths, no real findings;
actual local secrets absent from browser assets; env ignored/untracked, 0600).
Full database suite still fails only in the seven existing fixture files
(29 files/810 executed assertions). No failing suite was skipped or weakened.
Google OAuth acceptance and inherited dependency advisories remain disclosed.
Another developer's review/approval is required; targeted coverage is not a
promise that every possible edge case is exhausted. PR4/PR5 worktrees unchanged.

## PR4/PR5 compatibility and edge-case audit — 8 December 2026

Preserved the complete uncommitted PR6 build, fast-forwarded the local branch to
PR5 `c3223e2`, then restored PR6 changes. Resolved overlaps in lifecycle errors,
browser controls and tests, retaining both consent-version and suspension guards.
No new PR6 commit, push or pull request was created. PR4/PR5/PR6 migrations that
were already applied remain unchanged; compatibility requires no new migration.

Inherited fixes cover exact verified handover, version-bound consent with stale
A → B → retry A/ABA rejection, deadline rechecks after stock locks, owner-scoped
retired-original lookup, sanitized errors/trimmed audit notes and preserved queue
navigation. PR6 options still exclude suspended variants and owner suspension is
read independently when catalogue metadata is hidden. Explicit releases remain
available and cannot silently clear a count suspension.

Extended the validated proxy helper to reconciliation workspace/record schemas.
It preserves selected variant, count/adjustment cursors, command kind and durable
request UUID through sign-in. Duplicate/unknown/malformed/injected query values
are discarded. Added four real SQL assertions: version-bound agreement on a
suspended original or different option fails, version stays unchanged, VC hold
stays active. Reconciliation browser adapters now validate the actual schema.

Fresh verification passed:

- **184** application/Auth tests: PR6 10, inventory 18, lifecycle 52, catalogue 39,
  reservations 26, wallet 39.
- **431** assertions across ten relevant database suites, including **83** PR6,
  **67** PR5, **95** lifecycle/review assertions.
- **14** concurrent PostgreSQL scenarios (4 reconciliation, 4 inventory,
  6 lifecycle), **12** browser scenarios (2 reconciliation, 2 inventory,
  8 lifecycle), and **45** actual Next.js proxy redirects.
- Check, production build, isolated clean migration reset and database security
  advisor (no findings). Full clean DB run: **29 files/810 executed assertions**;
  only the same seven baseline fixture files fail (15 F29, 16/17/18 F04, 19 F03,
  20 F02, 21 F08). No failing suite was removed or weakened.
- 568 committable paths scanned: zero real credential findings and no actual
  local secrets in browser assets. Env ignored/untracked, mode 0600. Dependency
  files unchanged. Temporary databases/volumes removed; shared stack not reset.

All PR6 work remains uncommitted and unstaged against PR5 `c3223e2`. PR4/PR5 and
remote state are unchanged by this local update. Before future publication,
reconcile their actual merged results and rerun checks. Google OAuth acceptance
and inherited dependency advisories remain pending. Further developer review
is required before any eventual merge; the tested scenarios are not a guarantee
of exhaustive coverage. Historical validation below is superseded by this audit.

## Scope and business behavior

Sources: contribution plan order 6, Feature Book F20/F38, module ownership,
GIT_WORKFLOW, DATABASE_GUIDE, security audit and existing canonical RPCs.

- Record physical counts per merchandise variant. Physically on hand equals
  received minus issued, including held and quarantined units. It is distinct
  from available stock. Counts keep the exact counter snapshot and evidence.
- A mismatch suspends new reservations, preparation, substitution and handover.
  Existing stock and VC remain held; explicit member/custodian cancellation,
  failure release and expiry are still allowed. No automatic debit or release.
- Quarantine, release quarantine, write off quarantined units, and signed count
  corrections use the existing `stock_adjustments` lifecycle and canonical
  `decide_stock_adjustment` entry point. Requesters cannot check themselves.
  A count's author cannot apply its adjustment or confirm its reconciliation.
- Each new adjustment atomically creates one existing F38 `stock_exception`
  request. Applying stock requires the exact approved subject, requester,
  current version, scope, designated role and full source payload. An unrelated
  approval, changed quantity/reason/snapshot, missing signoff or stale count
  cannot authorize stock changes. No duplicate approval ledger is introduced.
- Counters remain received − reserved − fulfilled − quarantined. Adjustments
  cannot consume held/unavailable units, exceed integer capacity, or release or
  write off more quarantine than exists. Stock movements and audits retain the
  adjustment/count/approval references. Repeated requests/checks do not apply twice.
- A count gate clears only after a separate checker verifies the reconciled
  physical total. Replacement observations supersede earlier counts, preserve
  their history, and never silently clear a prior suspension. Approved linked
  adjustments explain counter differences; external receipts/refunds require a
  refreshed count. Reservation releases do not alter the physical on-hand total.

Scope excludes procurement budgets, money amounts/currency, policy drafting,
new scheduling/expiry workers and changes to the shared approval framework.

## Staff workflow and integration

`/rewards/inventory/reconcile?variant=<id>` shows current counters, the open
observation, paginated counts/adjustments, exact source snapshots, independent
checks and links to F38 approval evidence. Its `/record` child uses stable
request IDs for new counts/adjustments. Saved requests can be recovered through
the same URL rather than entered twice after an interrupted response. Failed
submissions retain entered details; changed reviews reset consent.

The inventory workspace links each SKU to reconciliation. Staff and affected
members see a truthful suspension banner, including when member catalogue RLS
hides the variant. The owner-scoped status RPC exposes only a boolean, never
private count notes or a peer's reservation. Cancellation remains available.
Catalogue reads explicitly exclude suspended variants even under broader staff
RLS, and reservation/fulfillment commands return a sanitized suspension message.

Global custodians record counts and request adjustments. Global custodians or
finance leads independently check/apply/reconcile. Admin/governance names and
cohort/track grants alone do not confer these inventory capabilities. F38 retains
its existing designated global custodian approval authority and recusal rules.
Finance checking does not grant finance the stock-exception approval capability.

The existing published F38 contract already supports `stock_exception`, opaque
payloads and paired `subject_table`/`subject_id`. This implementation consumes
that contract unchanged and links to the existing `/approvals/<id>` desk.
No administration, Identity, shared F38 RPC or approval schema file is edited.
Review the module-specific evidence binding during normal cross-module PR review.

## Database and security

Two new migrations, both tested transactionally before local application:

- `20261205173745_f20_stock_reconciliation.sql`: protected count history,
  source/approval links, narrow commands, retry/snapshot checks and stock gates.
- `20261205184954_f20_reservation_reconciliation_visibility.sql`: a narrowly
  granted, owner-or-global-inventory-staff boolean read for reservation status.

Applied migrations are unchanged. Local history has 51 migrations. Public
command wrappers use SECURITY INVOKER with individually granted private helpers;
privileged helpers derive the actor from Auth and enforce current capabilities.
RLS remains enabled, direct API adjustment insertion and flag clearing are denied,
and internal snapshot helpers are not authenticated client commands. No blanket
private grants, service-role app client, new dependency or hosted DB operation.

Stock-row locking is shared by count/adjustment/reconciliation operations; these
commands do not lock reservations. The existing reservation/stock/wallet order
is preserved, and the reservation trigger verifies the gate under stock locks.
A concurrent handover rolls back all attempted stock/ledger writes if a mismatch
was committed first. Normal cancellation can release its hold without clearing
an unresolved physical count.

Types were regenerated for changed tables/RPCs/enums only; previously reviewed
nullable contracts remain intact. Form/action inputs reject unknown actors,
approval states and extra fields. Logs contain fixed operations and validated
codes rather than SQL, evidence, identities or raw database messages.

## Validation and limits

- PR6: **10 application/real local Auth tests** and **79 pgTAP assertions**.
  Coverage includes role/scope denial, recusal, F38 linkage/version/intent,
  stale stock/counts, rejection/retry, capacity, all four adjustment kinds,
  reservation holds, counter totals, owner-only status and unchanged XP/VC.
- Existing application regressions: inventory **18**, fulfillment **48**,
  catalogue **39**, reservations **26**, wallet **39** pass. New catalogue and
  fulfillment cases cover suspension filters and fail-closed owner status reads.
- **4** real reconciliation concurrency scenarios pass in a schema-only
  disposable database: duplicate counts, duplicate stock decisions, duplicate
  reconciliation, and mismatch versus handover with explicit cancellation.
- **2** new Chromium reconciliation form scenarios, **7** fulfillment controls
  scenarios, and **2** inventory form scenarios pass. These use controlled
  action/router adapters; they do not bypass or prove full-app authentication.
- Check/build pass. Both new routes redirect anonymous requests to login (307).
  Security advisor: no findings. SQL lint has no new PR6 errors; existing unused
  role-check variable warnings and the unrelated `update_cohort_track_capacity`
  audit-call signature error remain outside this module.
- Isolated combined clean reset passes. Full DB run: **28 files / 777 executed
  assertions**, still FAIL only in the same seven existing fixture files:
  15 F29; 16/17/18 F04; 19 F03; 20 F02; 21 F08. Every other file passes, including
  the new suite. No shared stack reset; test databases and fixture Auth accounts
  are cleaned up. The normal local dev stack remains available.
- Final secret scan: zero findings across 565 committable paths; actual
  service key absent from browser assets. Package and lockfile are unchanged.
  `.env.local` stays ignored/untracked with mode 0600. Inherited dependency
  advisories remain open; optional browser tools stay outside the repo.

Full authenticated Google/staff browser acceptance remains pending development
credentials, as previously agreed. This is local implementation evidence, not
merge approval or a claim that all repository-wide checks are green.

## Reproduce

```sh
npm ci
npm run check
npm run build
RUN_LOCAL_RECONCILIATION_TESTS=1 node --env-file=.env.local src/features/rewards/__tests__/run-reconciliation-tests.mjs
supabase test db supabase/tests/database/26_f20_stock_reconciliation.test.sql
python3 src/features/rewards/__tests__/run-stock-reconciliation-concurrency.py
RECONCILIATION_BROWSER_TOOLS=/absolute/path/to/external-tools node src/features/rewards/__tests__/run-reconciliation-form-browser.mjs
npm run db:test
```

Race testing accepts `PR6_DATABASE_CONTAINER` for a separately initialized local
stack; its default is the existing local Supabase Docker container. It copies
schema only and drops its disposable database in `finally`. Browser testing
requires external esbuild 0.28.2, Playwright 1.65.1 and matching Chromium 1255.
No root dependency or lockfile change is needed. Do not use hosted/production
systems for these fixtures. The local dev server uses port 3006.
