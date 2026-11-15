# Architecture

Vedam Cohort Dashboard is a Next.js App Router application with Supabase PostgreSQL for data, auth and storage. The repository currently ships the **foundation**: app scaffold, typed Supabase clients, and a full domain schema with RLS. Feature UI and APIs are built inside `src/features/` by module owners.

Requirements authority: [`docs/featureBook.md`](featureBook.md) (features F01–F38, decisions D01–D12). Schema authority: `supabase/migrations/`. Security audit: [`docs/database-security-audit.md`](database-security-audit.md).

---

## Technology stack

| Layer           | Choice                                                                         | Notes                                                                              |
| --------------- | ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| Framework       | Next.js **16.4.6** (App Router)                                                | See `AGENTS.md` — read `node_modules/next/dist/docs/` before using unfamiliar APIs |
| UI              | React **19.3**, TypeScript strict, Tailwind CSS **v4**, shadcn/ui (Radix Nova) | Path alias `@/*` → `src/*`                                                         |
| Backend         | Next.js Route Handlers + Server Actions                                        | No separate API server                                                             |
| Database        | Supabase PostgreSQL **17**                                                     | 116 public tables, 260 RLS policies, command RPCs                                  |
| Auth / Storage  | Supabase Auth, Storage buckets                                                 | Session refresh via `src/proxy.ts` **not wired yet** (identity module)             |
| Hosting         | Vercel (planned)                                                               | Env vars mirror `.env.example`                                                     |
| Quality         | ESLint `eslint-config-next`, Prettier                                          | `npm run check` before every PR                                                    |
| Package manager | **npm** (`package-lock.json`)                                                  | Prefer `npm ci` for setup                                                          |

---

## Responsibilities

### Frontend (`src/app`, `src/features`, `src/components`)

- Render pages in route groups: `(public)`, `(auth)`, `(dashboard)`.
- Keep route files thin; put domain logic in `src/features/<module>/`.
- Use the browser Supabase client only in Client Components (`@/lib/supabase/client`).
- Never import `@/lib/supabase/admin` from client code (`server-only` enforced).

### Backend (Route Handlers, Server Actions)

- Authenticate with the **user** session client (`@/lib/supabase/server`) and `supabase.auth.getClaims()` (not `getSession()` alone).
- Prefer `supabase.rpc('command_name', …)` for privileged writes; do not bypass RLS with the service role except for integration workers.
- Validate input at the boundary with **Zod** (client and server); server-side validation and authorization remain mandatory. Each module owns its schemas. Map DB errors to stable API error shapes (see [`API_CONVENTIONS.md`](API_CONVENTIONS.md)). Zod installation is a separate implementation task.

### Database (Supabase)

- Owns durable state: identities, memberships, learning, contributions, wallets, inventory, projects, portfolio, ops.
- Enforces authorization via RLS + scoped `role_grants` + `SECURITY DEFINER` command functions that take the actor from `auth.uid()`.
- Blocks unresolved Feature Book decisions (D01–D12) instead of silent defaults.
- Exposes only `public` and `graphql_public` through the Data API (`supabase/config.toml`). The `private` schema is for helpers, not clients.

### Authentication

- Supabase Auth issues JWTs; `auth.uid()` drives RLS and RPCs.
- Institutional and GitHub identity live in `institutional_identities` and `github_accounts` (immutable GitHub user id, not handle).
- Capability = **active approved** `role_grants` row for a scope (global, cohort, track, pod, repository, project). A role name alone grants nothing.

---

## Request and data flow

```text
Browser
  │  NEXT_PUBLIC_SUPABASE_URL + ANON_KEY (public)
  ▼
Next.js (Vercel / local :3000)
  ├── Server Components / Actions / Route Handlers
  │     └── createClient()  →  Supabase API (user JWT)  →  Postgres RLS
  │           └── supabase.rpc('…')  →  SECURITY DEFINER commands
  ├── Client Components
  │     └── createClient()  →  same Data API under RLS
  └── Integration-only paths (webhooks, imports, cron)
        └── createAdminClient()  →  service_role (bypasses RLS)
              └── still must not invent awards or change policy
```

**Read:** session client + SELECT under RLS.  
**Privileged write:** command RPC (`finalize_contribution_claim`, `reserve_reward`, `decide_role_grant`, …).  
**History:** append-only tables; corrections are linked reversals / superseding rows — never UPDATE/DELETE of ledger truth.

---

## Feature-based folder architecture

```text
src/
├── app/                      # Routes only
│   ├── (public)/             # Marketing / programme explore (F01, F28)
│   ├── (auth)/               # Sign-in / sign-up (F02)
│   ├── (dashboard)/          # Authenticated app shell
│   └── api/                  # Route Handlers (empty until features land)
├── features/                 # Module ownership boundary (see TEAM_DEVELOPMENT.md)
│   ├── identity/             # Krishiv — Module 2
│   ├── learning/             # Arya — Modules 1/3 (with app/(public)/)
│   ├── mentorship/           # Arya — Modules 4/9
│   ├── contributions/        # Dev — Module 5
│   ├── rewards/              # Anuruddha — Module 6
│   ├── projects/             # Anuruddha — Module 7
│   ├── portfolio/            # Dev — Module 8 (F25, F26, F35)
│   └── administration/       # Krishiv — Module 10
├── components/{ui,layout,shared}/
├── lib/supabase/{client,server,admin}.ts
├── hooks/
├── types/database.ts         # Generated — npm run db:types
└── config/env.ts
```

Suggested layout inside a feature (when you add code):

```text
src/features/<module>/
├── components/
├── actions/          # Server Actions
├── queries/          # Read helpers using the server/browser client
├── types/
└── index.ts          # Public exports for that module
```

Do not put cross-module business logic in `app/`. Shared UI goes in `components/shared` or `components/layout` after team agreement.

---

## Security boundaries

| Boundary          | Rule                                                                                                                                                   |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Browser secrets   | Only `NEXT_PUBLIC_*`. Never `SUPABASE_SERVICE_ROLE_KEY` in client bundles                                                                              |
| Admin client      | Server-only; webhooks, imports, sync — not “fix my RLS”                                                                                                |
| RLS               | Enabled on every public table; deny by default                                                                                                         |
| Privileged writes | Public command functions; actor from `auth.uid()`                                                                                                      |
| Private schema    | Not in Data API schemas; do **not** `GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA private TO authenticated` (see [`DATABASE_GUIDE.md`](DATABASE_GUIDE.md)) |
| Append-only       | Ledgers, decisions, reviews, audit, status histories                                                                                                   |
| Policy decisions  | Unresolved D01–D12 block dependent live actions                                                                                                        |
| Public surface    | Reviewed summaries, published events/policies, consented showcases only                                                                                |

---

## Related docs

- [`DATABASE_GUIDE.md`](DATABASE_GUIDE.md) — schema domains, migrations, testing
- [`API_CONVENTIONS.md`](API_CONVENTIONS.md) — handlers, errors, authz
- [`TEAM_DEVELOPMENT.md`](TEAM_DEVELOPMENT.md) — module ownership, decisions, Git/PR workflow, first deliverables
- [`TEAM_ONBOARDING.md`](TEAM_ONBOARDING.md) — local setup, Git workflow, database environments
