# PR2 local security review — 1 December 2026

Scope: uncommitted F18 catalogue on `feat/f18-rewards-catalogue`, based on
`608476f`. No commit, push, PR, hosted migration or production access occurred.

## Confirmed finding and local fix

**Medium: direct Data API catalogue reads bypassed the Rewards capability gate.**
The page correctly rejected unadmitted accounts and unrelated staff, but inherited
RLS SELECT policies allowed any authenticated account to read published reward
items, published variants/stock/prices and approved offer terms. Hiding the page
therefore did not enforce the same database authorization boundary.

Reproduction was transaction-scoped in
`supabase/tests/database/22_f18_catalogue_read_scope.test.sql`: a signed-in fixture
with no membership or reward grant read 2 items, 3 variants and 1 terms record
when the three denial assertions expected zero. All three assertions failed
before the fix; no live fixtures or policy decisions were left behind.

Added and applied **locally only**:
`supabase/migrations/20261201055228_f18_catalogue_read_authorization.sql`.

- Three restrictive SELECT policies require Rewards capability on `reward_items`,
  `reward_variants` and `reward_offer_terms`. Existing permissive/ALL policies
  cannot override that requirement.
- A private, RLS-preserving SECURITY INVOKER helper reads the caller's existing
  membership or active, time-valid Rewards staff grants. The predicate matches
  the parent route: active/paused/graduated members, or the existing four Rewards
  staff roles with global/cohort scope. User-editable metadata is not authority.
- Existing member publication rules and eligible staff-management row visibility
  remain in effect. No write policy, command RPC, wallet award or live policy
  decision was changed. The helper accepts no actor parameter and is not exposed
  through the public Data API schema. Anonymous execution is revoked explicitly;
  no blanket private-function grants were added.

The resulting 31-check catalogue database suite covers admitted members,
applicants, unrelated staff, valid finance staff, cohort scope, revoked/expired/
future grants, withdrawal, forged metadata, hidden draft data, private planning,
peer wallets and helper privilege/security properties.

## Other reviewed boundaries

- Page and loader use verified Auth plus the existing Rewards capability gate.
- Session user determines the balance query; URL input cannot select a peer owner.
- Direct item lookups require published state; selected variants must match the
  selected item and published status. A missing size never falls back to another.
- Strict schemas bound search/cursors/UUIDs. User search is passed through the
  query builder with LIKE wildcards escaped. Raw OR expressions contain only
  validated timestamp/UUID cursor fields. Internal links use a fixed path and
  URLSearchParams, not an untrusted redirect destination.
- React escapes catalogue/terms text; no raw HTML, eval, external resource fetch,
  shell invocation, upload or write endpoint is introduced by this route.
- Approved terms are read by the item's referenced version; incomplete, missing
  or superseded terms do not receive invented defaults. Unknown balances, stock
  or prices fail closed for the displayed availability checks.
- Service-role credentials are restricted to the opt-in local Auth test fixture;
  production catalogue reads use the cookie/session client and RLS. Secret scan
  and browser-artifact checks passed: zero findings across 463 committable files;
  the actual service-role value was absent from uploadable files/browser assets.

## Dependency findings still open

`npm audit --omit=dev --json` reports **5 affected package entries**, representing
**2 underlying advisories** and propagated dependency findings. Package files
were unchanged by PR2 and were not automatically upgraded during this audit.

| Dependency    | Installed / affected path                                                  | Finding and patch                                                                                                                                                                                                                                            |
| ------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `cross-spawn` | `7.0.6`, through `execa` / existing CLI tooling (also used by dev tooling) | Critical [Windows batch-file command injection](https://github.com/advisories/GHSA-ghv9-86vm-4v8m); patched in `7.1.0`. The advisory affects Windows command spawning with untrusted arguments, not macOS/Linux. No catalogue input-to-shell path was found. |
| `minimatch`   | `10.2.6` beneath `shadcn` → `ts-morph` → `@ts-morph/common`                | Moderate [glob-pattern denial of service](https://github.com/advisories/GHSA-g3hv-75wg-m249); patched in `11.0.1`. The other three audit package entries are propagated findings on the parent packages. No catalogue input is passed to minimatch.          |

These require a coordinated shared-dependency update and regression validation;
zero exposed secrets or passing feature tests do not mean these advisories are
resolved. Do not use an unreviewed force-upgrade as part of a catalogue-only fix.

## Executed checks and limits

- 32 query/render/Auth boundary tests passed, including new authorization-scope
  and sanitized-logging regressions.
- Four relevant pgTAP files passed **116 checks**, including all **31** catalogue
  security checks and existing wallet/rewards/F37/security-hardening coverage.
- Full database run: 24 files / 523 assertions; same seven pre-existing fixture
  failures remain. No additional failing file after the migration.
- A concurrent diagnostic test invocation produced a transient pgTAP helper
  lookup failure; the serial run above passed. Database suites against this
  shared local stack should be run serially.
- `npm run check` and the production build passed after hardening. No secrets
  were found; `.env.local` remains ignored/untracked with mode `0600`.
- Local `supabase db advisors --type security` reported no issues. This automated
  result is not a substitute for the manual authorization regression above.
- Public types were regenerated for verification. The private-only helper adds
  no public ABI; the CLI output also changed unrelated existing nullable RPC
  annotations. Those unrelated generated changes were not retained.
- No local database reset was performed; the pending migration was applied to
  the running local stack with `supabase migration up` and transaction-scoped
  fixtures were rolled back. Other worktrees share this local stack.
- Google-authenticated interactive browser/keyboard acceptance remains pending
  credentials. Render tests, real local Auth denials and database RLS tests are
  separate evidence, not a claim of complete browser or penetration testing.

Reproduce after starting local Supabase from this worktree:

```bash
supabase migration up
RUN_LOCAL_CATALOGUE_TESTS=1 node --env-file=.env.local src/features/rewards/__tests__/run-catalogue-tests.mjs
supabase test db supabase/tests/database/02_contributions_wallets_rewards.test.sql supabase/tests/database/03_security_hardening.test.sql supabase/tests/database/12_f37_future_benefits_activation.test.sql supabase/tests/database/22_f18_catalogue_read_scope.test.sql
npm run check
npm run build
npm audit --omit=dev
```
