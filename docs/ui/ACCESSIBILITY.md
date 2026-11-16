# Accessibility

Benchmark: **WCAG 2.2 Level AA** for all Cohort Dashboard surfaces (public, auth, app).

Accessibility is a release gate for UI PRs, not a polish pass.

---

## 1. Contrast

| Pairing                      | Requirement                              |
| ---------------------------- | ---------------------------------------- |
| Body text                    | ≥ 4.5:1 against background               |
| Large text (≥18px/14px bold) | ≥ 3:1                                    |
| UI components / focus        | ≥ 3:1 non-text contrast where applicable |

Known good pairings (from research measurements — re-verify after token wiring):

- White on `#8A18FF` (~5.75:1)
- `#8A18FF` on white (~5.75:1)
- White on `#1F7A44` / `#C23A1E` (recommended success/error)
- `#5C4400` on `#FFF3CD` (warning)
- `#0B6B7E` on `#E3F2F7` (info)
- Pending `#637179` on white; use `#57666E` on `#F3F1F6` canvas

**Forbidden:** brand gradient as text fill or behind body text; white text on observed portal amber `#E9A800` for small pills.

---

## 2. Colour and meaning

- Status always includes a **text label** (pill / badge / adjacent copy).
- Charts use labels or patterns in addition to colour.
- Links are not colour-only — underline or clear affordance on hover/focus.

---

## 3. Keyboard

- All interactive controls operable via keyboard.
- Logical tab order; no keyboard traps except intentional modal traps with Esc.
- Skip link to main content on app and public shells.
- Custom widgets implement appropriate ARIA patterns (tabs, dialog, combobox, menu).
- Visible **focus** using violet ring; never remove outline without a replacement.

---

## 4. Forms

- Visible labels (not placeholder-only).
- Errors identified in text and linked via `aria-describedby`.
- Group related controls; communicate required fields.
- Maintain recoverable drafts where product requires.

---

## 5. Motion

- Honor `prefers-reduced-motion: reduce`.
- No essential information only in animation.
- Keep transitions ≤ 250ms when motion is enabled.

---

## 6. Touch and target size

- Minimum target **44×44px** for primary controls on touch breakpoints.
- Adequate spacing between adjacent targets.

---

## 7. Content and language

- Page `lang` set (`en` in root layout today; revisit if multi-locale ships).
- Headings hierarchical (one H1 per page).
- Meaningful link text (“View claim” not “Click here”).
- Images/illustrations: informative `alt` or empty alt if decorative.
- Empty and error states readable by screen readers (`role="status"` / `alert` as appropriate).

---

## 8. Privacy-sensitive accessibility

- Do not expose confidential support or wallet data in live regions that might be shared on public pages.
- Unauthorized deep links: generic access-safe message (no existence leak).

---

## 9. Testing expectations

Before merge of UI-heavy PRs:

1. Keyboard-only pass of the changed flow
2. Spot-check contrast for new colour usage
3. Screen reader smoke test for new dialogs/forms (VoiceOver or equivalent)
4. Resize to tablet/mobile breakpoints (or document desktop-only exception if team approved)
5. Toggle reduced-motion and confirm no broken UX

Automated lint/a11y tools help but do not replace the checklist below.

---

## 10. PR checklist (accessibility)

Copy into the PR when UI changes:

- [ ] Text contrast meets AA for new tokens/usages
- [ ] Status / charts not colour-only
- [ ] Focus visible on all new interactive elements
- [ ] Keyboard can complete the primary flow
- [ ] Form fields have labels; errors are announced
- [ ] Dialogs trap focus and restore it on close
- [ ] `prefers-reduced-motion` respected
- [ ] Touch targets ≥ 44px where applicable
- [ ] Images have appropriate alt text
- [ ] No private/confidential data on public surfaces
