# API conventions

The foundation has **no Route Handlers or Server Actions yet** (`src/app/api/` is empty). This document defines the contracts the team will implement so modules stay consistent.

Stack facts: Next.js App Router, Supabase session clients, privileged writes via `supabase.rpc(...)` against `public.*` command functions.

---

## Route Handlers vs Server Actions

| Prefer                                | When                                                                                                      |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| **Server Action**                     | Form posts and UI mutations from the dashboard (same origin, cookie session)                              |
| **Route Handler** (`src/app/api/...`) | Webhooks, external clients, file upload callbacks, cron-style jobs, anything that needs a stable HTTP URL |

- Keep handlers thin: validate → authorize → call query/RPC → map result.
- Domain logic lives under `src/features/<module>/actions` or `.../queries`.
- Do not create a parallel REST layer that reimplements SQL already covered by a command RPC.

### Naming

- Route Handlers: `src/app/api/<domain>/<resource>/route.ts` (e.g. `api/github/webhooks/route.ts`).
- Server Actions: `src/features/<module>/actions/<verb><Resource>.ts` with `"use server"` at the top of the file.
- Export a single primary function per file when practical.

---

## Request validation

1. Parse and validate **before** any write.
2. Standardize on **Zod** for client and server input validation (confirmed — see [`TEAM_DEVELOPMENT.md`](TEAM_DEVELOPMENT.md)). Each module owns its schemas; server-side validation remains mandatory. Until Zod is installed (separate task), validate explicitly and reject unknown fields.
3. Never trust client-supplied actor ids, role names, or “on behalf of” user ids. The database takes `auth.uid()`.
4. Coerce UUIDs and enums carefully; pass Postgres enum labels that match generated `Database` types.
5. Cap string lengths to match DB checks (see column `check` constraints in migrations).

---

## Response and error formats

### Route Handlers (JSON)

Success:

```json
{
  "data": {},
  "meta": { "requestId": "…" }
}
```

Lists:

```json
{
  "data": [],
  "meta": {
    "requestId": "…",
    "page": { "limit": 50, "nextCursor": "…" }
  }
}
```

Error:

```json
{
  "error": {
    "code": "forbidden" | "unauthorized" | "validation_error" | "not_found" | "conflict" | "policy_blocked" | "internal_error",
    "message": "Human-readable, safe to show",
    "details": { }
  },
  "meta": { "requestId": "…" }
}
```

| HTTP | `error.code`       | Typical cause                                                                       |
| ---- | ------------------ | ----------------------------------------------------------------------------------- |
| 400  | `validation_error` | Bad input                                                                           |
| 401  | `unauthorized`     | No / invalid session                                                                |
| 403  | `forbidden`        | Authenticated but RLS/RPC denied (`42501`)                                          |
| 404  | `not_found`        | Missing resource **or** hidden by RLS (do not leak existence for confidential rows) |
| 409  | `conflict`         | Unique / state conflict (`23505`, invalid transition)                               |
| 422  | `policy_blocked`   | Unresolved Dxx / business rule (`P0001` with decision hint)                         |
| 500  | `internal_error`   | Unexpected                                                                          |

### Server Actions

Return a typed result object, not thrown HTTP responses:

```ts
type ActionResult<T> =
  { ok: true; data: T } | { ok: false; code: string; message: string };
```

Map Postgres errors the same way as Route Handlers. Do not surface stack traces or SQL to the client.

### Privacy

Exclude wallet balances, private evidence, raw rubrics, support notes, contact details and finances from public or cross-user responses (Feature Book public visibility rules).

---

## Authentication and authorization

```ts
import { createClient } from "@/lib/supabase/server";

const supabase = await createClient();
const { data: claimsData, error } = await supabase.auth.getClaims();
// Require a signed-in user for dashboard APIs before querying.
```

- Protect pages and APIs with **`getClaims()`**, not `getSession()` alone (README + Supabase SSR guidance).
- Session refresh belongs in `src/proxy.ts` (identity module — **not implemented yet**).
- Authorization is **database-enforced**. App code may hide UI, but must not be the only check.
- Call command RPCs for privileged mutations:

```ts
const { data, error } = await supabase.rpc("finalize_contribution_claim", {
  p_claim_id: claimId,
  // …
});
```

- Use `createAdminClient()` only for integration workers (GitHub webhooks, import apply, sync). Document why in a code comment. Never use it to “make the UI work.”

---

## Pagination and filtering

- Default page size ≤ **50**; hard max **100** (aligns with `max_rows = 1000` in config — do not rely on that as an app limit).
- Prefer **cursor** pagination on `(created_at, id)` or domain-specific keys for large lists (claims queue, notifications, audit).
- Offset pagination is acceptable for small admin tables only.
- Filters: whitelist columns; never concatenate raw SQL. Use Supabase query builder filters.
- Sort whitelist similarly (`created_at`, `updated_at`, status).

---

## Audit logging requirements

| Event class                  | How it is recorded                                                                    |
| ---------------------------- | ------------------------------------------------------------------------------------- |
| Privileged commands          | Existing RPCs call `private.record_audit` (e.g. awards, grant decisions)              |
| Config / policy changes      | Triggers such as `private.audit_row_change` on selected tables                        |
| App-only significant actions | Prefer extending a command RPC; do **not** insert into `audit_events` from the client |

Rules:

- Clients must not INSERT/UPDATE/DELETE `audit_events` (RLS + hardening).
- Audit metadata: action key, entity table/id, cohort scope when known, reason, policy version, stable `request_id` for retries.
- Never put secrets, full PII dumps, or raw webhook payloads into `audit_events`.
- Notification emission only **after** a committed state transition (Feature Book).

For new privileged Server Actions that wrap an RPC already auditing inside Postgres, do not double-write. If you add a new command function, include `perform private.record_audit(...)` in that function.

---

## Idempotency and retries

- Pass a stable `request_id` / client idempotency key into RPCs that accept one (award issuance already supports request identity patterns).
- GitHub webhook handlers must key off delivery ids (`github_webhook_deliveries`) so retries are safe.
- Show last sync time from `integration_sync_states` when integration UI is built.
