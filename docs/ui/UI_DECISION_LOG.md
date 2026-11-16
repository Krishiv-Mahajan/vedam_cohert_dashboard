# UI decision log

Documented decisions, assumptions, codebase conflicts, and unresolved questions for the Vedam Dashboard visual system.

Update this file when the team adopts a new shared pattern, changes a token, or resolves an open UI question. Do **not** silently change Brandbook or Feature Book rules.

---

## 1. Authority summary

| Source                           | Authority                                                     |
| -------------------------------- | ------------------------------------------------------------- |
| Feature Book v1.0                | Product scope, roles, privacy, workflows, D01–D12             |
| Vedam Brandbook Capsule          | Logo, primary/secondary/neutral colours, Outfit + Nunito Sans |
| `docs/ui/*`                      | How brand + product apply in this Next.js app                 |
| UI/UX research PDF (15 Nov 2026) | Observed portal/marketing + measured recommendations          |
| Live sites                       | Precedent only                                                |

Research PDF title uses “LMS”; repository product name remains **Vedam Cohort Dashboard**. The PDF does not expand Feature Book scope (no community feed).

---

## 2. Official Brandbook rules vs proposed UI decisions

### Official (must follow)

| Topic             | Brandbook rule                                                                                                                          |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Primary colours   | Orange `#F97D03`, Electric Violet `#8A18FF`, Deep Violet `#2B135C`, orange→violet gradient                                              |
| Secondary colours | `#0C0931`, `#1D1856`, `#E80074`, `#C200DB`, `#00CFE5`                                                                                   |
| Neutrals          | `#1E1E1E`, `#A7A7A7`, `#F9F9F9`, `#F8F3EA`                                                                                              |
| Typefaces         | Outfit (communications/headings), Nunito Sans (documents/UI)                                                                            |
| Logo              | No outlines, recolour outside variants, shadows, skew, stretch, extra elements; ≥30% clear space; don’t change fonts in the logo lockup |
| Gradient intent   | Synergy / progress accent — product rule: not behind body text                                                                          |

### Proposed for this product (team UI standard)

| Topic                            | Proposal                                       | Rationale                                            |
| -------------------------------- | ---------------------------------------------- | ---------------------------------------------------- |
| App canvas                       | `#F3F1F6`                                      | OBSERVED portal; works with violet spine             |
| Ink / secondary text             | `#0D1B23`, `#637179`, canvas text `#57666E`    | OBSERVED + AA on canvas                              |
| Border                           | `#E4E0EE`                                      | Matches portal hairlines                             |
| Sidebar active fill              | `#530E99`                                      | OBSERVED portal; not Brandbook — limited to nav pill |
| Semantic fills                   | Deepened success/error/warning/info set        | Portal fills fail AA on small pills                  |
| Pastel hero headers              | `#FEDBB7` / `#F3E8FF` / `#FFEAC1` / `#A8F5F8`  | OBSERVED; Learn heroes only                          |
| Radius scale                     | 8 / 12 / 16 / 28 / 36 / pill                   | Portal + density profiles                            |
| Shadows                          | Soft card + violet-tinted pop; no glows        | Portal card; product calm                            |
| Mono font                        | JetBrains Mono                                 | Code/IDs; not Brandbook                              |
| Violet = action only             | Semantic colours for status                    | Portal discipline + Feature Book density             |
| Two density profiles             | Learn vs Workbench                             | 16 roles, one product                                |
| StateLine component              | State + next actor + safe reason               | Feature Book workflow visibility                     |
| Responsive Learn                 | Breakpoints 1200 / 768; bottom tabs on mobile  | Recommendation; portal is desktop-gated              |
| Shell groups                     | Learn / Review / Rewards Ops / Admin / Account | Maps Feature Book roles                              |
| Gradient-border secondary button | Double-background border                       | OBSERVED portal signature                            |
| shadcn + Lucide                  | Map tokens into shadcn CSS variables           | Matches repo stack                                   |

### Explicitly out of scope / rejected

| Item                                    | Reason                                   |
| --------------------------------------- | ---------------------------------------- |
| Community social feed                   | Not in Feature Book current scope        |
| Marketing Inter / `#6C10BC` / `#FF7829` | Off-brand vs Brandbook                   |
| Glow CTA shadows in app                 | Marketing-only; harms daily-tool calm    |
| Inventing D01–D12 values in UI          | Product decisions blocked until approved |
| Universal 36px radius on tables         | Toy-like for workbenches                 |

---

## 3. Existing frontend inconsistencies (repo inspection)

Inspected: `src/app/globals.css`, `src/app/layout.tsx`, `src/components/ui/button.tsx`, `components.json`, feature/route placeholders.

| Area       | Current state                                         | Design system target                                       | Action                                               |
| ---------- | ----------------------------------------------------- | ---------------------------------------------------------- | ---------------------------------------------------- |
| Fonts      | Geist + Geist Mono via `next/font`                    | Outfit + Nunito Sans (+ JetBrains Mono)                    | Wire fonts when adopting tokens — coordinated change |
| Colours    | shadcn neutral OKLCH; near-black primary              | Brand violet primary, lavender canvas                      | Map CSS variables; do not leave per-feature hexes    |
| Dark mode  | `.dark` theme scaffolded                              | **Unresolved** — Brandbook is light-first; portal is light | Decide before investing in dark surfaces             |
| Radius     | `--radius: 0.625rem` (~10px) scale                    | Explicit sm/md/lg/xl/hero/pill                             | Align `@theme` radii                                 |
| Button     | Default shadcn variants; no gradient-border secondary | Add brand secondary + danger AA                            | Extend shared `Button` after tokens                  |
| Components | Only `Button`                                         | Full kit per guidelines                                    | Add via shadcn as needed                             |
| Shell      | No layout chrome                                      | Top bar + sidebar                                          | `components/layout` — coordinate                     |
| Features   | `.gitkeep` only                                       | Module UIs consume shared system                           | No local design systems                              |
| Utils      | `cn` re-export from `cn` package                      | Keep; use with CVA variants                                | OK                                                   |
| Naming     | Home copy references `src/features`                   | Fine                                                       | OK                                                   |

**Conflict policy:** document here; do not silently rewrite unrelated modules. Token migration should land as a focused PR owned with team agreement (touches shared foundation).

---

## 4. Unresolved decisions needing team approval

### Product (Feature Book D01–D12) — UI consequences

| ID  | Topic                          | UI until resolved                              |
| --- | ------------------------------ | ---------------------------------------------- |
| D01 | B1 XP amount                   | Show pending policy; block issuance UI         |
| D02 | Opening merchandise quantities | Proposed stock read-only; block reservation    |
| D03 | Cohort start + timezone        | Block calendar publication                     |
| D04 | Approver roster/scope          | Block privileged actions without grants        |
| D05 | Reservation / collection terms | Block offer publication                        |
| D06 | Shared first-merge bonus       | Hold ambiguous bonus claims                    |
| D07 | Consent / retention            | Gate pilot data collection UX                  |
| D08 | Auth + GitHub access mode      | Gate integration-dependent identity UX         |
| D09 | Notification channels          | Assume in-app only                             |
| D10 | Pilot scale                    | Perf/test profile; informs responsive priority |
| D11 | Eligibility revocation         | Hold ambiguous cases                           |
| D12 | Graduate / exit terms          | Gate graduation UX                             |

### Design / UX open questions

| ID  | Question                                      | Options                                 | Default until decided                                          |
| --- | --------------------------------------------- | --------------------------------------- | -------------------------------------------------------------- |
| U01 | Keep portal ≥1200px hard gate?                | Gate vs responsive Learn                | **Recommend responsive Learn**; workbenches desktop-first      |
| U02 | Ship dark mode?                               | No / limited / full                     | **No** until Brandbook guidance + tokens exist                 |
| U03 | Who owns app shell PR?                        | Shared vs Identity-led                  | Propose Identity-led shell + team review (`components/layout`) |
| U04 | Pastel hero cards — keep long-term?           | Keep Learn-only / remove                | **Keep Learn-only**                                            |
| U05 | Sidebar active `#530E99` vs primary `#8A18FF` | Keep portal / unify                     | **Keep `#530E99` for nav pill only**                           |
| U06 | Mono font choice                              | JetBrains Mono / Geist Mono / system    | **JetBrains Mono** when code UI lands                          |
| U07 | Token migration timing                        | Before first feature UI / with Identity | **Before parallel feature UI** to avoid thrash                 |
| U08 | Illustration library for empty states         | Custom / Lucide-only / portal assets    | TBD — need asset ownership                                     |

---

## 5. Assumptions (explicit)

1. Brandbook > marketing site for colour and type.
2. Student portal is the closest product precedent; LMS research recommendations apply only where they don’t contradict Feature Book/Brandbook.
3. shadcn/Radix Nova remains the component substrate.
4. Zod installation and auth `proxy.ts` remain separate engineering tasks.
5. No Feature Book screens are implemented yet — guidelines are forward-looking.

---

## 6. Change process

1. Propose token/component change in PR description.
2. Add/adjust entry in this log.
3. Prefer updating shared primitives over feature-local overrides.
4. If Brandbook or Feature Book conflict arises, **stop and ask** — do not invent policy.

---

## 7. Developer checklist before UI PRs

### Brand and tokens

- [ ] No new hex/font/radius outside [`DESIGN_TOKENS.md`](DESIGN_TOKENS.md) (or log an exception here)
- [ ] Violet used for action/selection only; status uses semantic colours
- [ ] Gradient not used behind text or as full-page fill
- [ ] Outfit / Nunito Sans once fonts are wired (no Inter/Geist in new UI after migration)

### Components and layout

- [ ] Reused `components/ui` (or added shadcn primitive) instead of one-off controls
- [ ] Shared layout/shared changes called out for team review
- [ ] Density matches surface (Learn vs Workbench)
- [ ] Responsive behaviour follows [`LAYOUT_AND_RESPONSIVENESS.md`](LAYOUT_AND_RESPONSIVENESS.md) (or documents approved desktop-only exception)

### Product UX

- [ ] Workflow entities show status + next actor + safe reason
- [ ] Planned/draft clearly distinct from live/confirmed
- [ ] Public surfaces exclude private/confidential data
- [ ] D01–D12 gated actions show pending policy — no invented values
- [ ] Destructive actions use confirmation dialogs
- [ ] Empty / loading / error states implemented per [`INTERACTION_STATES.md`](INTERACTION_STATES.md)

### Quality

- [ ] Accessibility checklist in [`ACCESSIBILITY.md`](ACCESSIBILITY.md) completed
- [ ] `npm run check` passes
- [ ] No mock auth / RLS bypass to “make UI work”
- [ ] Ownership respected ([`../TEAM_DEVELOPMENT.md`](../TEAM_DEVELOPMENT.md))

---

## 8. Revision history

| Date       | Change                                                                                                                         |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------ |
| 2026-11-15 | Initial design system docs established from Brandbook, Feature Book, handover context, UI/UX research PDF, and repo inspection |
