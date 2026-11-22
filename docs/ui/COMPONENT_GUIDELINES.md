# Component guidelines

Reusable UI standards for the Vedam Cohort Dashboard. Prefer **shadcn/ui** primitives in `src/components/ui`, then compose in `layout` / `shared` / feature folders.

Add missing primitives with:

```bash
npx shadcn@latest add <component>
```

Style them with Vedam tokens ([`DESIGN_TOKENS.md`](DESIGN_TOKENS.md)); do not fork visual recipes per module.

---

## Shared rules (all components)

- **When to invent:** never invent a second button/card/pill style — extend variants in the shared primitive.
- **Focus:** visible 2px Electric Violet (`#8A18FF`) focus ring, 2px offset (or equivalent `ring` token).
- **Disabled:** reduce affordance + explain why when the block is policy/permission related.
- **Responsive:** touch targets ≥ 44×44px on tablet/mobile; see [`LAYOUT_AND_RESPONSIVENESS.md`](LAYOUT_AND_RESPONSIVENESS.md).
- **a11y:** labels, roles, keyboard — see [`ACCESSIBILITY.md`](ACCESSIBILITY.md).

---

## Buttons

**When:** primary user actions; one clear primary per region.

| Variant                     | Appearance                                                              | Use                                                          |
| --------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------ |
| Primary                     | Fill `#8A18FF`, white text, radius sm, height ~40px, Nunito Sans 700/14 | Main commit actions (Submit, Complete, Save)                 |
| Secondary (brand signature) | White fill, 1.5px orange→violet gradient border, violet text            | Emphasised secondary (“View full calendar”, Apply on public) |
| Tertiary / ghost            | Transparent, violet text, hover `#F3E8FF`                               | Low emphasis                                                 |
| Outline                     | Border `border`, white/surface fill                                     | Neutral secondary in dense UI                                |
| Danger                      | Fill `#C23A1E` white text, or outline danger                            | Destructive — always confirm in a dialog                     |
| Link                        | Violet text, underline on hover                                         | Inline navigation                                            |
| Icon                        | 40px lavender circle (`#F3E8FF`) + violet glyph                         | Chevron / compact actions                                    |

**States:** default · hover (primary darken ~8%) · focus-visible ring · active (1px press) · disabled (`grey.400` / muted) · loading (spinner replaces label or trailing icon; keep width stable).

**Responsive:** full-width primary on narrow forms when it is the sole CTA; otherwise keep content-sized.

**a11y:** real `<button>` or `Button asChild` on a link; don’t use div click handlers; loading buttons stay focusable and announce busy.

---

## Inputs and forms

**When:** any data entry (applications, evidence, settings, procurement).

**Appearance:** height ~44px, radius sm, border `#E4E0EE`, label 13px `grey.600` above field (not placeholder-only). Focus: border + violet ring. Error: border `#C23A1E` + helper text. Disabled: bg `#F9F9F9`.

**Variants:** text, textarea, select, checkbox, radio, switch, file upload, stepper (multi-step applications).

**States:** default · hover · focus · filled · error · disabled · read-only (planned/imported values that are not editable yet).

**Responsive:** stack label + field; avoid multi-column forms below tablet unless fields are short pairs.

**a11y:** associate `label`/`htmlFor`; `aria-invalid` + `aria-describedby` for errors; group related fields with `fieldset`/`legend`.

---

## Cards

**When:** grouping related content. Prefer cards for **interaction containers** and dashboard modules — not decorative wrapping.

| Variant  | Radius / padding                                        | Use                                         |
| -------- | ------------------------------------------------------- | ------------------------------------------- |
| Hero     | `radius.hero` 36px, pastel header → white, padding 24px | Student home / subject-like highlights only |
| Standard | `radius.lg` 16px, padding 24px                          | Default Learn surfaces                      |
| Dense    | `radius.md` 12px, padding 16px                          | Workbench panels                            |

**Appearance:** white surface; either soft `shadow.card` or 1px `border` — not both heavy.

**States:** static · hover (subtle for clickable cards) · selected (violet ring or left border).

**Responsive:** stack to full width on mobile; hero pastels optional to omit on dense phone layouts if cluttered.

**a11y:** if clickable, use a link/button covering the card or an explicit inner CTA — not ambiguous whole-card clicks without keyboard support.

---

## Dialogs and modals

**When:** focused tasks, confirmations, short forms that shouldn’t navigate away.

**Appearance:** radius lg, max-width ~560px (larger for complex reviewers only with team agreement), H3 title, body 15px, footer actions right-aligned, scrim `rgba(12,9,49,0.48)`.

**Variants:** informational · form · destructive confirmation · policy-blocked notice.

**States:** open (focus trapped) · submitting · error inside dialog.

**Responsive:** nearly full-width with margin on mobile; keep actions stacked if needed.

**a11y:** focus trap; Esc closes non-destructive; return focus to opener; `role="dialog"` + labelled title. Destructive: require explicit confirm control (typed confirm only for irreversible high-risk ops).

---

## Dropdowns and selects

**When:** choosing from a known set (filters, language, week/month).

**Appearance:** match input chrome; menu radius md; item hover `#F3E8FF`; selected item violet check.

**States:** closed · open · highlighted · selected · disabled · empty options.

**Responsive:** native select acceptable on mobile if custom menu is awkward; keep labels visible.

**a11y:** keyboard arrows + typeahead; announce selected option.

---

## Navigation and sidebars

**When:** app chrome for authenticated users. Owned as shared `components/layout` (coordinate — Identity / shell).

**Appearance:**

- Top bar 64px, white, bottom border; logo + product name left; search, notification bell, avatar menu right.
- Sidebar: 64px icon rail / 240px expanded; white; active item pill fill `#530E99` with white icon/label.

**Variants:** Learn shell · Workbench (sidebar collapsed by default) · Public marketing shell (top nav, no app sidebar).

**Role-scoped groups (PROPOSED mapping):** Learn · Review & Mentor · Rewards Ops · Admin · Account — show only groups the user has grants for.

**Responsive:** see layout doc — bottom tab for core Learn on mobile; workbenches remain desktop-first.

**a11y:** `nav` landmarks; current page `aria-current="page"`; collapse control labelled.

---

## Tabs

**When:** peer views of one entity (e.g. Session | Attendance | Assignment).

| Variant   | Appearance                                           |
| --------- | ---------------------------------------------------- |
| Underline | Grey labels; active violet + 2px underline           |
| Segmented | Lavender track; white active segment (List \| Chart) |

**States:** inactive · active · disabled · overflow (scroll or dropdown on narrow).

**a11y:** tablist/tab/tabpanel pattern; arrow-key navigation.

---

## Tables

**When:** queues, ledgers, inventory, audit — especially workbenches.

**Appearance:** sticky header, row height ~48px, zebra `#F9F9F9`, row hover `#F3E8FF`, status as pills (never colour-only text). Dense header: 13px strong, muted.

**Variants:** simple list table · QueueTable (filters + optional side detail) · ledger (signed amounts).

**Responsive:** card-list transformation for student-facing tables on mobile; workbench tables may horizontal-scroll with a “best on desktop” note — never silently broken.

**a11y:** proper `<table>` headers; sortable columns announce state; row actions keyboard reachable.

---

## Badges and status indicators

**When:** workflow state, stock state, publication state.

| Kind              | Style                              |
| ----------------- | ---------------------------------- |
| Terminal positive | Filled `#1F7A44`, white text, pill |
| Pending / neutral | Outline `#637179`                  |
| Action needed     | `#FFF3CD` bg + `#5C4400` text      |
| Terminal negative | Filled `#C23A1E`, white text       |

Always include a **text label**. Pair with **StateLine** (state + next actor + safe reason) on entity cards/rows — see [`INTERACTION_STATES.md`](INTERACTION_STATES.md).

---

## Toast notifications

**When:** ephemeral feedback after an action.

**Appearance:** bottom-right, radius md, 4px left semantic border, title + optional action.

**Behaviour:** ~5s auto-dismiss except errors (persist until dismissed). Toasts are not the system of record — F27 inbox is.

**a11y:** `role="status"` for success; errors may use `alert`; don’t steal focus aggressively.

---

## Empty states

**When:** any list/queue/calendar with zero items.

**Appearance:** centered illustration (portal purple style), encouraging headline, one-line “why empty / what next”, optional outlined action.

**Required:** Feature Book state visibility — never a blank white void.

---

## Loading states and skeletons

**When:** waiting on data.

| Pattern                     | Use                                            |
| --------------------------- | ---------------------------------------------- |
| Skeleton cards/rows         | Content regions > ~300ms                       |
| Violet arc / button spinner | Short tab loads, button pending                |
| Shell-first                 | Paint chrome immediately; skeleton the content |

Skeletons must approximate final layout (no layout jump when data arrives).

---

## Error states

**When:** load failure, validation failure, forbidden, policy blocked.

| Level                | Treatment                                       |
| -------------------- | ----------------------------------------------- |
| Field                | Inline error text under control                 |
| Section              | Banner with retry                               |
| Page                 | Illustration + safe message + recovery CTA      |
| Policy blocked (Dxx) | Explicit “pending policy” — do not fake success |

Never expose stack traces, RLS internals, or confidential details in student-facing errors. Map API codes per [`../API_CONVENTIONS.md`](../API_CONVENTIONS.md).

---

## Confirmation dialogs

**When:** destructive or irreversible actions (revoke consent, cancel reservation, decline claim, delete draft content).

**Appearance:** modal; clear consequence copy; confirm control uses Danger variant; cancel is secondary/ghost.

**a11y:** focus on cancel by default when risk is high (optional pattern); require deliberate activation of confirm.

---

## Progress indicators

- Linear bar height 8px, track `#E4E0EE`, fill `#8A18FF`; gradient fill only for celebration/XP moments.
- Show `n/m` fraction text where portal-style progress applies.
- Ring variant for dashboard stats.

---

## Build order for shared UI (PROPOSED)

1. Token wiring in `globals.css` + fonts
2. App shell (top bar, sidebar)
3. Button variants (incl. gradient-border secondary)
4. Card variants + Status pill + StateLine
5. Tabs / Segmented
6. Input / Select / Modal / Toast / Empty / Skeleton
7. Table / QueueTable
8. Progress · Calendar · IDE split (as features need them)

Coordinate shell ownership with Identity (auth) and team agreements in [`../TEAM_DEVELOPMENT.md`](../TEAM_DEVELOPMENT.md).
