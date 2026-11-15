# Claude instructions — Vedam Dashboard

**`AGENTS.md` is the canonical repository-wide instruction file for all AI coding agents.**

Before making any code or schema changes:

1. Read [`AGENTS.md`](AGENTS.md) in full (including the Next.js managed block at the top).
2. Inspect the relevant files under [`docs/`](docs/) for the task — at minimum the Feature Book feature(s), [`docs/TEAM_DEVELOPMENT.md`](docs/TEAM_DEVELOPMENT.md) for ownership, and Architecture / Database / API / security docs as applicable.
3. Inspect the existing `src/` and `supabase/` implementation; do not assume Feature Book behaviour is already built.

Comply with:

- Module ownership (Krishiv 2 & 10; Arya 1, 3, 4 & 9; Dev 5 & 8; Anuruddha 6 & 7)
- Security, RLS, and private-schema grant rules
- Database migration and environment conventions
- Git / PR workflow (`feat|fix/<module>-…` → `main`)

Do **not** duplicate or contradict `AGENTS.md`. Add Claude-specific notes here only when genuinely necessary (tooling quirks, Claude Code workflows). Prefer updating `AGENTS.md` for rules that apply to every agent.
