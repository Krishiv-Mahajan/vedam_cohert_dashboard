# Vedam Dashboard — UI design system

Implementation-ready visual and interaction standards for the Vedam Cohort Dashboard. All four module owners follow these docs so every surface feels like one product.

**Product authority:** [`../featureBook.md`](../featureBook.md) (F01–F38, roles, privacy, D01–D12).  
**Brand authority:** Vedam Brandbook Capsule (official Visual Identity) in `context/`.  
**Research input:** `context/vedam-lms-ui-ux-design-spec-53951065.pdf` (research & recommendations; not a product-scope expansion).  
**Stack authority:** [`../ARCHITECTURE.md`](../ARCHITECTURE.md) — Next.js App Router, Tailwind CSS v4, shadcn/ui (Radix), Lucide icons.

---

## How to use this (every developer)

1. Read [`DESIGN_PRINCIPLES.md`](DESIGN_PRINCIPLES.md) once.
2. Before UI work, check tokens in [`DESIGN_TOKENS.md`](DESIGN_TOKENS.md) — do not invent hexes, fonts, or radii.
3. Build with shared primitives (`src/components/ui`, then `layout` / `shared`) per [`COMPONENT_GUIDELINES.md`](COMPONENT_GUIDELINES.md).
4. Follow shell and breakpoints in [`LAYOUT_AND_RESPONSIVENESS.md`](LAYOUT_AND_RESPONSIVENESS.md).
5. Implement loading / empty / error / confirmation patterns from [`INTERACTION_STATES.md`](INTERACTION_STATES.md).
6. Pass the checklist in [`ACCESSIBILITY.md`](ACCESSIBILITY.md) before opening a PR.
7. Log new shared patterns or token requests in [`UI_DECISION_LOG.md`](UI_DECISION_LOG.md) — do not adopt silently.

Feature-specific screens stay under `src/features/<module>/components`. Cross-module chrome and widgets require a short design note in the PR (see [`../TEAM_DEVELOPMENT.md`](../TEAM_DEVELOPMENT.md)).

---

## Document map

| Doc                                                            | Purpose                                              |
| -------------------------------------------------------------- | ---------------------------------------------------- |
| [`DESIGN_PRINCIPLES.md`](DESIGN_PRINCIPLES.md)                 | Visual direction, brand rules, product UX principles |
| [`DESIGN_TOKENS.md`](DESIGN_TOKENS.md)                         | Colours, type, spacing, radii, shadows, elevation    |
| [`COMPONENT_GUIDELINES.md`](COMPONENT_GUIDELINES.md)           | When/how to use buttons, forms, cards, tables, etc.  |
| [`LAYOUT_AND_RESPONSIVENESS.md`](LAYOUT_AND_RESPONSIVENESS.md) | Shells, nav, grid, breakpoints                       |
| [`INTERACTION_STATES.md`](INTERACTION_STATES.md)               | Loading, empty, error, validation, workflow status   |
| [`ACCESSIBILITY.md`](ACCESSIBILITY.md)                         | WCAG 2.2 AA requirements and PR checklist            |
| [`UI_DECISION_LOG.md`](UI_DECISION_LOG.md)                     | Official vs proposed, conflicts, open questions      |

---

## Source hierarchy (conflicts)

When sources disagree, resolve in this order:

1. **Feature Book** — product behaviour, privacy, planned vs live, D01–D12 gates
2. **Brandbook** — logo, primary/secondary/neutral colours, Outfit + Nunito Sans
3. **This design system** (`docs/ui/`) — product UI application of brand + Feature Book
4. **UI/UX research PDF** — observed portal/marketing patterns and measured recommendations
5. **Live sites** (`student.vedam.org`, `www.vedam.org`) — precedent only; marketing site is **not** colour/type authority

Do **not** expand scope beyond the Feature Book (no community social feed, no hardware/LMS-course assumptions outside F01–F38).

---

## Implementation status (repo today)

| Area                                  | Status                                                                |
| ------------------------------------- | --------------------------------------------------------------------- |
| Docs in `docs/ui/`                    | This set                                                              |
| Token wiring in `src/app/globals.css` | **Not yet** — still default shadcn neutral + Geist (see decision log) |
| Shared UI primitives                  | `Button` only; add via `npx shadcn@latest add …`                      |
| App shell / routes                    | Placeholders (`.gitkeep`)                                             |
| Feature UI                            | Not started                                                           |

Token adoption into CSS/Tailwind is a **follow-up implementation task**, coordinated team-wide — not done by inventing per-module themes.

---

## PR gate (UI changes)

Use the short checklist at the end of [`ACCESSIBILITY.md`](ACCESSIBILITY.md) and the developer checklist in [`UI_DECISION_LOG.md`](UI_DECISION_LOG.md#developer-checklist-before-ui-prs).
