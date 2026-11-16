# Team onboarding

Get a local app + local Supabase database running. **Do not put production project credentials in `.env.local` for daily development.** Use the local stack from `supabase start` and copy keys from `supabase status`.

Ownership and first tasks: [`TEAM_DEVELOPMENT.md`](TEAM_DEVELOPMENT.md). Git branching and PRs: [`GIT_WORKFLOW.md`](GIT_WORKFLOW.md).

---

## Database environments

| Environment                           | Purpose                                              | Day-to-day?                                        |
| ------------------------------------- | ---------------------------------------------------- | -------------------------------------------------- |
| **Local Supabase** (`supabase start`) | Default for daily development, migrations, and pgTAP | Yes — use this                                     |
| **Shared non-production Supabase**    | Integration testing and demos                        | Only when coordinating a demo or integration check |
| **Production Supabase**               | Live programme data                                  | **Never** for ordinary development or testing      |

Rules:

- Fill `.env.local` from **local** `supabase status` keys.
- Do not point a laptop env at production “just to try something.”
- Shared non-production access is arranged with the project lead; it does not replace local migration discipline.
- Schema changes always start as versioned migrations applied locally first.

---

## Git and PR workflow (day one)

Module-based workflow (permanent branches: `main` + `development` only):

1. Start from up-to-date `development`, then use your module’s `module/<name>` branch (see [`GIT_WORKFLOW.md`](GIT_WORKFLOW.md))
2. Create task branches from the **module** branch: `feat|fix|refactor|docs|test/<description>` — never from `main` or `development`
3. Never push commits directly to `main` or `development`; never develop features on those branches
4. Before opening a PR: `npm run check` and `npm run build` (plus DB reset/test/types if SQL changed)
5. Open a PR targeting your **module** branch; later promote module → `development` → `main` via PRs
6. Coordinate before touching shared files or cross-module schema
7. Never commit secrets or `.env.local`

Full detail: [`GIT_WORKFLOW.md`](GIT_WORKFLOW.md). Ownership: [`TEAM_DEVELOPMENT.md`](TEAM_DEVELOPMENT.md).

---

## Prerequisites

| Tool         | Version / notes                                                                                                                     |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| Node.js      | **20.9+** (Next.js 16 requirement; current LTS recommended)                                                                         |
| npm          | Bundled with Node                                                                                                                   |
| Git          | Clone access to the team repo                                                                                                       |
| Docker       | Required for local Supabase                                                                                                         |
| Supabase CLI | Install per [Supabase CLI docs](https://supabase.com/docs/guides/local-development/cli/getting-started) (`supabase` on your `PATH`) |

Optional: access to the **shared non-production** Supabase project for integration demos — ask the project lead. That is separate from local env files and is not a substitute for local development.

---

## Clone and install

```bash
git clone https://github.com/Krishiv-Mahajan/vedam_cohert_dashboard.git
cd vedam_cohert_dashboard
npm ci
```

Use **`npm ci`**, not `npm install`, so you match `package-lock.json`. Only run `npm install <pkg>` when intentionally adding a dependency, and commit the lockfile change.

---

## Environment setup (local)

```bash
cp .env.example .env.local
supabase start
supabase status -o env
```

From `supabase status`, fill `.env.local` with the **local** values:

| Variable                        | Local source                                                                 |
| ------------------------------- | ---------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`      | Local API URL (typically `http://127.0.0.1:54321`)                           |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Local `ANON_KEY` / publishable key from status                               |
| `SUPABASE_SERVICE_ROLE_KEY`     | Local `SERVICE_ROLE_KEY` from status — **server-only**, never `NEXT_PUBLIC_` |

Rules:

- `.env.local` is gitignored — never commit it.
- `NEXT_PUBLIC_*` values are public by design; still use **local** keys while developing.
- Do not paste production service-role keys into a laptop env “just to try something.”
- On Vercel, the lead sets project env vars separately; that is not your local file.

---

## Local Supabase and Docker

```bash
# Start (Docker must be running)
supabase start

# Apply all migrations + seed.sql
npm run db:reset

# Optional checks
supabase db lint --schema public,private
npm run db:test
npm run db:types
```

Useful ports (from `supabase/config.toml`):

| Service                 | Port  |
| ----------------------- | ----- |
| API (REST/Auth/Storage) | 54321 |
| Postgres                | 54322 |
| Shadow DB (diff)        | 54320 |

Stop when done: `supabase stop`.

`supabase/seed.sql` is currently a placeholder; fixtures for tests live inside the pgTAP files themselves.

### First governance grants (local only, when you need staff roles)

After you create local auth users (Studio or Auth API), you may seed the first two governance grants as described in the root `README.md`. Use **local** user UUIDs. This is a one-time bootstrap; afterward use `request_role_grant` / `decide_role_grant`.

---

## Running the app

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Other app commands (from `package.json`):

| Command                           | Purpose                                                   |
| --------------------------------- | --------------------------------------------------------- |
| `npm run build`                   | Production build                                          |
| `npm run start`                   | Serve the production build                                |
| `npm run lint` / `lint:fix`       | ESLint                                                    |
| `npm run typecheck`               | `next typegen` then `tsc --noEmit`                        |
| `npm run format` / `format:check` | Prettier                                                  |
| `npm run check`                   | lint + typecheck + format:check — **run before every PR** |

Note: bare `npx tsc --noEmit` fails on a fresh clone until `next typegen` has created `.next/types`. Prefer `npm run typecheck`.

Add UI primitives:

```bash
npx shadcn@latest add <component>
```

---

## Running tests

```bash
# App quality gate
npm run check
npm run build

# Database (Docker + local Supabase required)
npm run db:reset   # if your DB might be stale
npm run db:test
```

pgTAP suites: `supabase/tests/database/01_*.sql`, `02_*.sql`, `03_*.sql`.

---

## What to read next

1. [`ARCHITECTURE.md`](ARCHITECTURE.md) — system shape
2. [`TEAM_DEVELOPMENT.md`](TEAM_DEVELOPMENT.md) — **your feature IDs and folders**
3. [`DATABASE_GUIDE.md`](DATABASE_GUIDE.md) — migrations, RLS, private EXECUTE rules
4. [`API_CONVENTIONS.md`](API_CONVENTIONS.md) — how we will build handlers/actions
5. [`featureBook.md`](featureBook.md) — behaviour for your Fxx features
6. Root [`README.md`](../README.md) — quick reference

Your feature folder under `src/features/<module>/` starts empty (`.gitkeep`). Delete `.gitkeep` when you add real files.

---

## Troubleshooting

| Symptom                                                     | What to try                                                                                           |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `supabase start` fails                                      | Ensure Docker Desktop is running; retry; check disk/resources                                         |
| DB commands hang / connection refused                       | `supabase status`; restart with `supabase stop` && `supabase start`                                   |
| `npm run typecheck` fails on `LayoutProps` / missing types  | Run `npm run typecheck` (includes `next typegen`), not bare `tsc`                                     |
| Auth / RLS “works on remote, fails local”                   | Confirm `.env.local` points at **127.0.0.1:54321**, not production                                    |
| Migration / test mismatch after pull                        | `git pull` then `npm run db:reset && npm run db:test && npm run db:types`                             |
| `permission denied for function private.*` after adding SQL | Do not blanket-grant private EXECUTE; grant only RLS/trigger helpers (see DATABASE_GUIDE)             |
| Port 3000 in use                                            | `next dev -p 3001` or stop the other process                                                          |
| Prettier/ESLint fight                                       | `npm run lint:fix` then `npm run format`; keep Prettier as formatter of record                        |
| Need Next.js API details                                    | Read `AGENTS.md` and `node_modules/next/dist/docs/` — this Next major may differ from older tutorials |

---

## Day-one checklist

- [ ] Docker + Supabase CLI working (`supabase start`)
- [ ] `.env.local` filled with **local** keys only (not production)
- [ ] `npm ci` && `npm run db:reset` && `npm run db:test` pass
- [ ] `npm run dev` shows the home page
- [ ] `npm run check` passes
- [ ] You know your modules and first deliverables in [`TEAM_DEVELOPMENT.md`](TEAM_DEVELOPMENT.md)
- [ ] You will branch as `feat|fix|…` from your `module/…` branch and open PRs to the module branch (then module → `development` → `main`; no direct pushes to `main`/`development`)
- [ ] You have **not** committed secrets
