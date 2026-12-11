# WCAG 2.1 Level AA audit — UH Course Search

**Status:** all 20 findings below were fixed and re-tested on 2026-12-10 — see [Post-fix re-audit](#post-fix-re-audit) at the end. Everything above that section describes the app **before** the fixes. The conformance report is [`acr.md`](acr.md).

## Summary

Two auditors — Claude (Claude Code) and Codex (OpenAI Codex CLI) — audited the
whole app independently against all 50 WCAG 2.1 Level A and AA success
criteria, then the findings were merged and every single-auditor finding was
re-verified on the running app.

- **Result:** the app does **not yet conform** to WCAG 2.1 AA.
- **Failing criteria (17):** 1.1.1, 1.3.1, 1.3.2, 1.4.1, 1.4.3, 1.4.4, 1.4.10,
  1.4.11, 1.4.12, 1.4.13, 2.1.1, 2.4.3, 2.4.7, 3.3.1, 3.3.3, 4.1.2, 4.1.3.
- **Accepted findings (20):** 2 block a task, 15 degrade, 3 minor.
- **Where:** 6 on `/analytics`, 6 on `/prereqs`, 8 on `/` (search) and the
  shared components. `/mcp` and the shared layout (skip link, navigation,
  theme toggle, page titles) passed everything.
- **Automated scanning** (axe-core 4.14.1, 40 page-state × theme × viewport
  scans) found **0 violations**. Every finding below came from manual testing
  and code review — the automated pass is a floor, not the audit.

| Severity | Count | Findings |
|---|---|---|
| blocks | 2 | F-01 charts have no text alternative · F-07 prereq graph focus invisible |
| degrades | 15 | F-02–F-03, F-05–F-06, F-08, F-10–F-17, F-19–F-20 |
| minor | 3 | F-04, F-09, F-18 |

## Method

- **App under test:** the production build (`yarn build` + `wrangler dev`)
  on `http://127.0.0.1:4400`, over a read-only copy of the production
  databases (nightly backup of 2026-12-09), so real data — long titles, full
  result tables, the dense heatmap, large prerequisite graphs — was exercised.
  Live Banner calls were disabled. Term audited: 202730 (Spring 2027); graphs
  ICS 311 and PHIL 319 (Mānoa).
- **Commit:** product code at `a9f8fa0` (the branch adds only tooling/docs on
  top: Codex audited `c38c3b1`, Claude `87cb74f`).
- **Conditions:** light and dark theme; 1280×800 and 320×640; 200% text zoom
  (and emulated 200% page zoom); WCAG 1.4.12 text-spacing overrides; keyboard
  only; the Chromium accessibility tree. Spoken screen-reader output was not
  separately verified.
- **Tools:** axe-core 4.14.1 via `@axe-core/playwright`
  (`web/scripts/a11y-sweep.ts`); Playwright 1.60 probes for computed-colour
  contrast (incl. SVG text and oklch colours), control boundaries, tab walks
  with focus-indicator detection, reflow/clipping, tooltip behaviour, dialog
  focus, and simulated slow/failed requests; screenshots; source review.
- **Merge rule:** a finding both auditors reported is accepted; a finding one
  auditor reported is accepted only after it was reproduced (reproductions
  recorded below); otherwise it is dropped with a reason.
- **Raw reports:** `docs/accessibility/raw/audit-claude.md` (C-ids),
  `docs/accessibility/raw/audit-codex.md` (X-ids).

## Verdicts

| Criterion | Level | Verdict | Findings | Note |
|---|---|---|---|---|
| 1.1.1 Non-text Content | A | fail | F-01 | Heatmap (real table) and prereq graph (text relationships list) pass. |
| 1.2.1 Audio-only and Video-only (Prerecorded) | A | N/A |  | No media. |
| 1.2.2 Captions (Prerecorded) | A | N/A |  | No media. |
| 1.2.3 Audio Description or Media Alternative (Prerecorded) | A | N/A |  | No media. |
| 1.3.1 Info and Relationships | A | fail | F-16, F-17 |  |
| 1.3.2 Meaningful Sequence | A | fail | F-16 | Claude: pass; Codex: fail — accepted on reproduction. |
| 1.3.3 Sensory Characteristics | A | pass |  |  |
| 1.4.1 Use of Color | A | fail | F-02, F-17 |  |
| 1.4.2 Audio Control | A | N/A |  | No audio. |
| 2.1.1 Keyboard | A | fail | F-10, F-11 | Claude: pass; Codex: fail — accepted. |
| 2.1.2 No Keyboard Trap | A | pass |  |  |
| 2.1.4 Character Key Shortcuts | A | N/A |  | No character-key shortcuts. |
| 2.2.1 Timing Adjustable | A | N/A |  | No time limits. |
| 2.2.2 Pause, Stop, Hide | A | pass |  | Codex X-15 dropped (see Dropped). |
| 2.3.1 Three Flashes or Below Threshold | A | pass |  |  |
| 2.4.1 Bypass Blocks | A | pass |  | Skip link on every page. |
| 2.4.2 Page Titled | A | pass |  |  |
| 2.4.3 Focus Order | A | fail | F-07 | Claude: fail; Codex: pass — accepted (tab walk reproduces). |
| 2.4.4 Link Purpose (In Context) | A | pass |  |  |
| 2.5.1 Pointer Gestures | A | pass |  |  |
| 2.5.2 Pointer Cancellation | A | pass |  |  |
| 2.5.3 Label in Name | A | pass |  |  |
| 2.5.4 Motion Actuation | A | N/A |  | No motion input. |
| 3.1.1 Language of Page | A | pass |  |  |
| 3.2.1 On Focus | A | pass |  |  |
| 3.2.2 On Input | A | pass |  | Auto-search updates results in place. |
| 3.3.1 Error Identification | A | fail | F-20 | Claude: pass; Codex: fail — accepted. |
| 3.3.2 Labels or Instructions | A | pass |  |  |
| 4.1.1 Parsing | A | pass |  | Obsolete in WCAG 2.2; no parsing problems found. |
| 4.1.2 Name, Role, Value | A | fail | F-01 |  |
| 1.2.4 Captions (Live) | AA | N/A |  | No media. |
| 1.2.5 Audio Description (Prerecorded) | AA | N/A |  | No media. |
| 1.3.4 Orientation | AA | pass |  |  |
| 1.3.5 Identify Input Purpose | AA | N/A |  | No inputs about the user. |
| 1.4.3 Contrast (Minimum) | AA | fail | F-03, F-04, F-08, F-09, F-13 |  |
| 1.4.4 Resize Text | AA | fail | F-06 | Claude: pass; Codex: fail — accepted. |
| 1.4.5 Images of Text | AA | pass |  |  |
| 1.4.10 Reflow | AA | fail | F-06 | Pages reflow; only the delivery-mode tooltip clips. |
| 1.4.11 Non-text Contrast | AA | fail | F-02, F-14, F-15 |  |
| 1.4.12 Text Spacing | AA | fail | F-06 |  |
| 1.4.13 Content on Hover or Focus | AA | fail | F-05 | Radix tooltips pass; Recharts tooltips fail "hoverable". |
| 2.4.5 Multiple Ways | AA | pass |  | Codex X-19 dropped (see Dropped). |
| 2.4.6 Headings and Labels | AA | pass |  |  |
| 2.4.7 Focus Visible | AA | fail | F-07, F-15 |  |
| 3.1.2 Language of Parts | AA | N/A |  | No passages in another language (Hawaiian proper names exempt). |
| 3.2.3 Consistent Navigation | AA | pass |  |  |
| 3.2.4 Consistent Identification | AA | pass |  |  |
| 3.3.3 Error Suggestion | AA | fail | F-20 |  |
| 3.3.4 Error Prevention (Legal, Financial, Data) | AA | N/A |  | Read-only app. |
| 4.1.3 Status Messages | AA | fail | F-12, F-18, F-19 | Claude: pass; Codex: fail — accepted. |

## Findings

Each finding lists who found it. "Reproduced" means the other auditor's
finding was re-run by Claude during the merge.

### Analytics (`/analytics`)

#### F-01: Trend charts have no text alternative or accessible name — **blocks**
- **Criteria:** 1.1.1, 4.1.2 (and 4.1.3 for the arrow-key values)
- **Found by:** both (C-01, X-04)
- **Code:** `web/src/components/analytics/EnrollmentOverTime.tsx:55`, `UniversityTrend.tsx:51`, `DeliveryModeShift.tsx:48`, `ChartTooltip.tsx:44`
- **What fails:** each of the three Recharts charts is a focusable, unnamed `svg role="application"` whose only accessible content is its axis ticks run together. The plotted data is unavailable without sight; arrow keys reveal one term's values in a visual tooltip that is not announced or associated with the chart.
- **Evidence:** aria snapshot `- application: Fall 2021 Spring 2022 … 0 400 800 1200 1600` (×3, no name); tab stops on `svg[role=application]`; tooltip wrapper has no live region.

#### F-02: Stacked series distinguished by colour only; fills under 3:1 — degrades
- **Criteria:** 1.4.1, 1.4.11
- **Found by:** both (C-02, X-03)
- **Code:** `UniversityTrend.tsx:60-66`, `DeliveryModeShift.tsx:66-72`, `EnrollmentOverTime.tsx:61-63`, `ChartLegend.tsx:19-27`
- **What fails:** up to 15 (campus/college) and 22 (schedule-type) stacked series and the two enrollment lines are matched to the legend by colour alone, with near-identical adjacent hues; with `fillOpacity` 0.6/0.7 several fills fall to 1.98–2.94:1 against the background.

#### F-03: Chart text below 4.5:1 — degrades
- **Criteria:** 1.4.3
- **Found by:** both (C-03, X-05, X-21); the dark "Enrolled" legend only by Claude (measured, 3.87:1)
- **Code:** `EnrollmentOverTime.tsx:58-63`, `UniversityTrend.tsx:54`, `DeliveryModeShift.tsx:51-52`
- **What fails:** Recharts default axis ticks `#666` on the dark background = 3.48:1 (12 px); the default `<Legend />` paints labels in the series colour — "Capacity" #16a34a on white = 3.30:1 (light), "Enrolled" #2563eb on rgb(2,8,23) = 3.87:1 (dark).

#### F-04: Heatmap zero cells 4.34:1 — minor
- **Criteria:** 1.4.3 · **Found by:** both (C-09, X-06)
- **Code:** `web/src/components/analytics/MeetingHeatmap.tsx:83`
- **What fails:** "0" cells, `text-muted-foreground` on `bg-muted`, 12 px, light theme: 4.34:1.

#### F-05: Chart tooltips are not hoverable — degrades
- **Criteria:** 1.4.13 · **Found by:** Codex (X-10), reproduced
- **Code:** `UniversityTrend.tsx:56`, `DeliveryModeShift.tsx:53`, `EnrollmentOverTime.tsx:60`, `ChartTooltip.tsx`
- **What fails:** the tooltip has `pointer-events: none` over the plot, so moving the pointer onto it keeps driving the chart's hit-testing: the content switches to another term or the tooltip disappears.
- **Reproduction:** course chart — hover "Spring 2024 Enrolled 833 Capacity 1199", move onto the tooltip → "Fall 2024 Enrolled 987 Capacity 1382". (Esc dismissal works.)

#### F-06: Delivery-mode tooltip is clipped at 320 px, 200% zoom and text spacing — degrades
- **Criteria:** 1.4.4, 1.4.10, 1.4.12 · **Found by:** Codex (X-11), reproduced
- **Code:** `web/src/components/analytics/AnalyticsApp.tsx:67` (`overflow-hidden` section), `DeliveryModeShift.tsx:48`, `ChartTooltip.tsx:44,58`
- **What fails:** the full-term tooltip (22 rows) grows past its `overflow-hidden` section; values are cut off and can't be scrolled into view.
- **Reproduction:** 320×640, focus the delivery chart, ArrowRight ×6 → tooltip spans x 110–328 while the section ends at x 272.

### Prerequisites (`/prereqs`)

#### F-07: Graph focus is invisible; edges are empty tab stops before the courses — **blocks**
- **Criteria:** 2.4.7, 2.4.3
- **Found by:** both for nodes (C-05, X-13); edges and focus order by Claude
- **Code:** `web/src/components/prereq/PrereqApp.tsx:60-84` (CourseNode has no focus style; React Flow removes the node outline), `PrereqApp.tsx:331-345` (`edgesFocusable` left at its default)
- **What fails:** a focused course node or edge looks identical to an unfocused one (screenshots identical). Every edge is a focusable `g role=group` with no action, placed before all nodes: PHIL 319 at depth 1 has 28 edge stops before the first course.

#### F-08: "not offered this term" text and dimmed nodes below 4.5:1 — degrades
- **Criteria:** 1.4.3 · **Found by:** both (C-06, X-07)
- **Code:** `PrereqApp.tsx:67` (`opacity-60`), `:80` (`text-muted-foreground/80`, 10 px)
- **What fails:** 1.91:1 light / 2.54:1 dark; the whole node's text is dimmed by `opacity-60`, and nodes are interactive.

#### F-09: React Flow attribution link below 4.5:1 — minor
- **Criteria:** 1.4.3 · **Found by:** Claude (C-07)
- **Code:** `PrereqApp.tsx:344`
- **What fails:** "React Flow" #999 on white 2.85:1; on #353535 4.31:1 (10 px).

#### F-10: Nodes can be rearranged by dragging but not by keyboard — degrades
- **Criteria:** 2.1.1 · **Found by:** Codex (X-12), confirmed in code
- **Code:** `PrereqApp.tsx:314-327` (Enter/Space captured to re-center), `:331` (nodes draggable by default)
- **What fails:** dragging moves a node freely; there is no keyboard equivalent. Codex graded this "blocks"; re-graded **degrades** because rearranging is a layout convenience — every prerequisite relationship stays readable and navigable without it.

#### F-11: Full course titles in graph nodes only on mouse hover — degrades
- **Criteria:** 2.1.1 · **Found by:** Codex (X-20), confirmed in code
- **Code:** `PrereqApp.tsx:74-77` (`truncate` + native `title`)
- **What fails:** long titles are truncated to one line; the full text appears only in a native hover tooltip on a non-focusable child, so sighted keyboard users can't see it (e.g. "Introduction to Literature: Culture and Literature" needs 272 px in a 158 px line).

#### F-12: Graph load failure shows an unannounced, misleading message — degrades
- **Criteria:** 4.1.3 · **Found by:** Codex (X-22), confirmed in code
- **Code:** `PrereqApp.tsx:183`, `:360`
- **What fails:** when `/api/prereqs` fails, the canvas shows "No prerequisite data for this course." as plain text: not announced, and indistinguishable from a genuine empty result.

### Search (`/`) and shared components

#### F-13: Error text below 4.5:1 in both themes — degrades
- **Criteria:** 1.4.3 · **Found by:** Claude (C-04)
- **Code:** `web/src/styles/globals.css:22,45` (`--destructive`); used in `web/src/pages/index.astro:37`, `web/src/pages/analytics.astro:37`, `web/src/components/SearchApp.tsx:364,376`, `web/src/components/CoverageDialog.tsx:272`
- **What fails:** `text-destructive` on `bg-destructive/10` = 3.30:1 light, 1.95:1 dark; plain `text-destructive` = 3.76:1 light, 2.00:1 dark.

#### F-14: Text input boundaries 1.23:1 / 1.37:1 — degrades
- **Criteria:** 1.4.11 · **Found by:** both (C-11, X-08)
- **Code:** `web/src/styles/globals.css:28,51` (`--input`), `web/src/components/ui/input.tsx:13`
- **What fails:** Course Number and CRN have the page's background colour, so the border is their only boundary: rgb(226,232,240) on white 1.23:1; rgb(30,41,59) on rgb(2,8,23) 1.37:1.

#### F-15: Keyboard-highlighted option in combobox lists is almost invisible — degrades
- **Criteria:** 2.4.7, 1.4.11 · **Found by:** Codex (X-09), confirmed in code
- **Code:** `web/src/components/ui/command.tsx:87` (`data-[selected=true]:bg-accent`)
- **What fails:** the active option (the keyboard's position in the list) is marked only by `bg-accent`: 1.10:1 on white, 1.37:1 dark.

#### F-16: Results table splits each meeting across four columns — degrades
- **Criteria:** 1.3.1, 1.3.2 · **Found by:** Codex (X-01), reproduced
- **Code:** `web/src/components/ResultsTable.tsx:349`, `web/src/components/ScheduleCell.tsx:67,113`
- **What fails:** a section's meetings are stacked in four sibling cells (days, times, rooms, dates) under one spanning "Schedule" header; only visual line alignment ties a time to its room. A screen reader reads "T T" / "9:00–10:15 AM 10:30–11:45 AM —" / "ART 132 POST 318A ONLINE ASYNC" and the four columns have no individual headers. (The CRN dialog's meetings table is a workaround.)

#### F-17: Section status shown only by rail colour; status column has no header — degrades
- **Criteria:** 1.4.1, 1.3.1 · **Found by:** Codex (X-02, rail) and Claude (C-08, header)
- **Code:** `web/src/components/ResultsTable.tsx:95-99`, `:341`; `web/src/lib/sectionStatus.ts:26`
- **What fails:** the Open / Waitlist / Closed state is visible only as a green / amber / grey left rail; the text exists only as `sr-only` and a native `title`. "Closed" in particular can't be inferred from the seat numbers. The column's `<th>` is empty.

#### F-18: Running search not announced — minor
- **Criteria:** 4.1.3 · **Found by:** Codex (X-16), confirmed in code
- **Code:** `web/src/components/SearchForm.tsx:503-519`, `web/src/components/ResultsTable.tsx:252`
- **What fails:** while a search is in flight the progress bar is `aria-hidden` and the status region is emptied, so assistive technology gets nothing until results arrive (noticeable only on slow responses).

#### F-19: Freshness dialog's load error not announced — degrades
- **Criteria:** 4.1.3 · **Found by:** Codex (X-17), confirmed in code
- **Code:** `web/src/components/CoverageDialog.tsx:272`
- **What fails:** "Failed to load coverage." is a plain `<p>`, no live role.

#### F-20: A malformed CRN gives "No results found" instead of an error — degrades
- **Criteria:** 3.3.1, 3.3.3 · **Found by:** Codex (X-18), reproduced
- **Code:** `web/src/components/SearchForm.tsx:75,329-333,388-396`
- **What fails:** the form knows a CRN is five digits (it gates auto-search on it), but on Enter it submits "abc" anyway; the result is "No results found", the field isn't marked invalid and the format isn't stated.
- **Reproduction:** CRN `abc` + Enter → status "No results found", `aria-invalid` absent.

## Dropped

| ID | Claim | Why dropped |
|---|---|---|
| X-14 (Codex) | Sticky header can cover a focused field when tabbing backwards at 320 px (2.4.7) | Reproducible, but it is "focus not obscured" — WCAG 2.2 SC 2.4.11, which is outside the 2.1 target; 2.4.7 requires a visible indicator, which exists. Fixed in passing anyway (one CSS line). |
| X-15 (Codex) | Search progress bar animates > 5 s without a pause (2.2.2) | Only occurs under an artificial 7 s request delay; it is a loading indicator that stops when the request finishes (searches complete in well under a second), which 2.2.2's Understanding treats as essential progress feedback. The screen-reader side is F-18. |
| X-19 (Codex) | Analytics and MCP reachable only through the site navigation (2.4.5) | The Understanding for 2.4.5 states that for a site of three or four pages with all pages linked from the home page, those links can serve as the site map. Every page links every other page. |
| C-10 (Claude) | Long selected values truncated in combobox triggers at 320 px / zoom / spacing | Advisory only: the full value is the control's accessible value and is shown when the list opens. |

## Two-agent notes

- **Overlap:** 7 of the 20 accepted findings were found by both auditors
  (F-01–F-04, F-07, F-08, F-14), and both reported identical contrast ratios
  for every shared measurement.
- **Codex only (accepted):** 11 — F-05, F-06, F-10, F-11, F-12, F-15, F-16,
  F-18, F-19, F-20 and the rail half of F-17. Codex was notably stronger on
  dynamic states: it simulated slow and failing requests (HTTP 503 on
  coverage and prereqs, a 7 s search), moved the pointer onto tooltips, and
  drove tooltips by keyboard at 320 px.
- **Claude only (accepted):** F-09, F-13, and parts of F-03 (dark "Enrolled"
  legend), F-07 (edges, focus order) and F-17 (empty header). Claude's edge
  was rendered error-state colours (it injected the error banners to measure
  them) and the graph's tab order.
- **Dropped:** 3 of Codex's 22 (scope or WCAG-Understanding grounds, above),
  1 of Claude's 11 (advisory).
- **Process:** Codex ran in an `hc` terminal in its own git worktree with a
  sandbox that can write only there; Chromium can't start inside that macOS
  sandbox, so it drove a browser served from outside it, restricted to
  127.0.0.1 by a dead proxy. Neither auditor saw the other's report before
  the merge.

## Post-fix re-audit

**Date:** 2026-12-10 · **Build:** product code at `7f8869a` (branch
`a11y/wcag-21-aa`), production build over the same copy of the production
database as the audit (term 202730).

### Result

- All **20 findings are fixed**, and the **17 criteria that failed now pass**.
  No WCAG 2.1 Level A or AA failure is known in the app.
- Cross-review, the post-fix spot-check and an independent final review found
  **15 further problems** — in the fixes themselves, or in claims this
  re-audit first made about them — 8 graded Important; all are fixed too
  (table below).
- What this does **not** establish: nobody listened to a screen reader, used
  voice control or a magnifier, or tested with disabled users. Names, roles,
  states and live-region announcements were verified in Chromium's
  accessibility tree only.

### How it was re-tested

- **Each finding has a regression test** that was seen to fail before its fix
  and pass after: `web/e2e/a11y-search.spec.ts`, `a11y-analytics.spec.ts`,
  `a11y-prereqs.spec.ts` (measured contrast in both themes, focus indicators,
  tab order, announcements, reflow of tooltips, error flows). They run in
  Chromium, Firefox and WebKit with the rest of the suite: **`yarn test` →
  all passing**.
- **axe-core gate:** `web/e2e/axe.spec.ts` scans 10 pages/states × 2 themes ×
  2 viewports (40 scans) on every test run and fails on any WCAG 2.1 A/AA
  violation (verified to fail on an injected `<img>` without `alt`).
- **Real-data sweep** (`web/scripts/a11y-sweep.ts`, 36 scans): **0
  violations**. axe's 30 "needs review" rows were resolved by hand: contrast
  it could not compute (SVG text, cells scrolled out of a table region,
  translucent layers) is covered by the computed-colour probe below; the
  `aria-hidden-focus` rows are Radix's dialog focus-guard sentinels, which
  hand focus on immediately; `aria-prohibited-attr` is React Flow's
  zoom-button panel carrying an `aria-label` on a plain `div` (ignored by
  assistive technology; each button inside has its own name).
- **Computed-colour contrast probe** over all six page states in both themes:
  **no text below threshold, and no chart marks except the light-mode
  stacked-band fills** (1.91–2.79:1; 18 bands, kept soft on purpose — see
  F-02). Pre-fix: 118, all on the analytics and prerequisites pages. The probe
  judges a band by its rendered fill (colour × opacity); an earlier version
  read only the outline colour, which is how the F-02 fills were first passed
  wrongly (see below).
- **Independent spot-check:** Codex re-tested all 22 of its original findings
  on the fixed build with real data: 20 fixed, and the two it still
  reproduces (X-15, X-19) are the ones dropped above as not being WCAG 2.1
  failures. It then re-tested the three new problems it had raised against
  `3a0ac26`: all fixed.
- **Independent final review:** a fresh reviewer (Claude, no part in the
  work) read the whole branch diff against the spec, this audit and the
  conformance report. Its three Important findings were fixed in `ce08366`,
  each with a test seen failing first, and re-checked on real data by Claude
  (sweep, contrast probe, pointer scrub across a chart). Codex did not
  re-check that last commit.
- **Raw reports:** `raw/review-of-claude-by-codex.md` (cross-review) and
  `raw/spotcheck-codex.md` (spot-check and re-check).

### Findings

| ID | Status | What changed | Evidence on the fixed build |
|---|---|---|---|
| F-01 | fixed | Each trend chart has an accessible name and a "Show data table" disclosure built from the plotted series; values are announced while exploring by keyboard. | Table cell = API value (Fall 2024 Mānoa enrollment 75,272 in both); arrow keys expose term + values in a status region. |
| F-02 | fixed | Capacity line dashed, Enrolled solid (plot and legend); each stacked chart is followed by a data table naming every series and value; each band's edge is its own colour at full strength; three too-light series colours darkened. Dark mode: bands opaque with a background-coloured line between them. Light mode keeps soft fills (owner's choice): W3C's Understanding 1.4.11 does not require 3:1 for chart parts when the information is "available in another form, such as in a table that follows the graph". | Band edges (series colours at full strength) ≥ 3.09:1 against the background in both themes. Dark-mode fills ≥ 3.18:1 (university trend) / 3.51:1 (delivery mode). Light-mode fills 1.91–2.79:1 as rendered, covered by the data table. Neighbouring bands are not all 3:1 against each other; the edges, legend, tooltip and data table tell them apart. |
| F-03 | fixed | Axis ticks and legend labels use theme text colours. | Ticks 4.76:1 light, 7.80:1 dark; legend labels 20.01:1 / 19.12:1. |
| F-04 | fixed | Heatmap zero cells use the foreground colour. | 18.26:1 light, 13.98:1 dark (was 4.34:1). |
| F-05 | fixed | Chart tooltips stay put while the pointer is on them; Esc dismisses. The tooltip sits just below (or above) the pointer rather than under it. | Pointer moved onto the tooltip: same values, pointer hits the tooltip. Sweeping the pointer across the real-data chart showed each of the 8 terms it passed (before: stuck on the first). |
| F-06 | fixed | Tooltip is positioned inside the viewport; the clipping `overflow-hidden` is gone; dense tooltips use columns. | All 22 delivery-mode rows visible at 320×640, 640×400 @2x, 320×400 @2x, with text spacing, and at 200% text size. |
| F-07 | fixed | Edges are not tab stops; course nodes get a 2 px outline at a 3 px offset. | Tab from Depth lands on the root course; 0 focusable edges; outline 20.01:1 light, 12.41:1 dark. |
| F-08 | fixed | Not-offered nodes are no longer dimmed (dashed border kept); label uses the muted text colour at full strength. | 4.76:1 light, 7.80:1 dark (was 1.91 / 2.54:1). |
| F-09 | fixed | React Flow attribution link restyled with theme colours. | ≥ 4.5:1 in both themes (test). |
| F-10 | fixed | Arrow keys move the focused node 10 px (Shift: 50 px), announced; Enter/Space still re-center; the view pans to keep the node on screen. | (1032, 210) → (1042, 210) → Shift+Up (1042, 160); node stays inside the canvas after 40 moves. |
| F-11 | fixed | The title un-truncates on keyboard focus and hover. | ENG 272's 272 px title wraps onto two lines within the 158 px node. |
| F-12 | fixed | A failed graph request shows and announces its own message. | `alert`: "Couldn't load the prerequisite graph. Try again later."; no "No prerequisite data". |
| F-13 | fixed | `--destructive` is a darker red in light and a lighter red in dark; destructive surfaces use a matching foreground. | Error banner 5.41:1 / 6.57:1, inline error 6.42:1 / 7.28:1 (light / dark). |
| F-14 | fixed | `--input` border colour darkened (light) / lightened (dark). | Text inputs, menu buttons and pager buttons 3.26:1 in both themes (was 1.23 / 1.37:1). |
| F-15 | fixed | The keyboard-active option has a 2 px inset outline in every list type (pickers, Attributes, Rows per page). | Outline 18.26:1 light, 9.85:1 dark against the highlighted option. |
| F-16 | fixed | Days / Time / Room / Dates are real column headers under "Schedule" (Dates only when a meeting on the page has dates to show, so no header sits over an empty column); lines of a multi-meeting section are numbered for assistive technology. | CRN 54558: "Meeting 1" pairs 9:00–10:15 AM with ART 132, "Meeting 2" 10:30–11:45 AM with POST 318A; blank slots are not numbered. |
| F-17 | fixed | Open / Waitlist / Closed is written under the enrollment count; first column header is named "Details". | Status text 4.76:1 light, 7.80:1 dark. |
| F-18 | fixed | The results status region says "Searching…" while a search runs. | Status: "Searching…" → "Showing 1–8 of 8 sections". |
| F-19 | fixed | The freshness dialog's load error is an alert. | `alert: Failed to load coverage`; text 6.42:1 / 7.28:1. |
| F-20 | fixed | A CRN that isn't five digits is flagged on the field with a message and example, is not looked up, and gets focus — from the field, the Search button, or a link. | Enter in CRN, Search button, and `?crn=abc`: invalid field, message shown, 0 lookups sent; 54558 then returns one section. |

### Problems found in the fixes (all fixed)

| Found by | Problem | Fix |
|---|---|---|
| Codex, reviewing Claude | F-15 only covered one of three list implementations (Attributes and Rows per page still 1.10:1). | Same outline on both; test covers all three in both themes. |
| Codex, reviewing Claude | Pressing Search with a bad CRN left the error off screen and unannounced. | Focus moves to the field after the error renders. |
| Codex, reviewing Claude | `?crn=abc` in a link bypassed validation ("No results found"). | The link path uses the same check and flags the field. |
| Codex, reviewing Claude (minor) | Blank meeting slots were spoken as "Meeting 3:" with nothing after. | Blank slots are not numbered. |
| Codex, spot-check | CRN error could render below a short viewport, and was not a live region when focus was already in the field. | The message is an alert and is scrolled into view. |
| Codex, spot-check | A node moved by keyboard could leave the canvas with its focus ring (2.4.7). | The view pans to keep it visible. |
| Codex, spot-check (minor) | A whitespace-only CRN in a link showed nothing. | Treated as no CRN. |
| Claude, re-audit | Three F-02 palette colours were under 3:1 even at full strength. | Colours replaced; a test pins every palette colour in both themes. |
| Final review | F-02 was then reported fixed on the palette colours alone, but the bands were drawn at 60–70% opacity: as rendered, every university-trend band was still under 3:1. | Bands were made opaque with separator lines and the probe was corrected. On review of the result the owner found the light-mode colours too harsh, so light mode went back to soft fills, resting 1.4.11 on the data table (the original R1 position); dark mode stays opaque. A test pins both. |
| Owner, reviewing screenshots | The stacked-chart tooltips' colour squares were white: they take the band's outline colour, which the opaque-band fix had set to the card colour. | Outlines are the series colour again; a test checks every square against the card in both themes. |
| Owner, asking about phones | On a phone the many-series tooltip (more than 8 series) hid its colour squares to save width — a phone-only layout no test looked at, since the squares test ran at desktop width and the fixture has at most 8 series. | Every row keeps its square in the 2-column phone layout (still fitting all 22 rows at 320 px with text spacing, F-06); the squares test now also runs at phone width with 20 series. |
| Final review | The hoverable chart tooltip (F-05) sat under the pointer and swallowed mouse movement: sweeping across a chart stuck on one term. A regression for mouse users. | Tooltip placed clear of the pointer's row; a test sweeps across a dense chart. |
| Final review | On the analytics page a failed request showed "No data" — the same defect as F-12 — and empty-result messages there and on the graph were not status messages (4.1.3). | A failed chart shows and announces "Couldn't load this chart. Try again later."; empty messages are status messages. |
| Final review (minor) | The "Closed" badge fell to 4.4:1 while hovered. | Hover tint raised; test covers both themes. |
| Final review (minor) | Going Back to a link with a malformed CRN while a search was running showed the cancelled request as an error. | The cancelled request is ignored. |

Claude's review of Codex's fixes found nothing that needed fixing (one
naming nit, below) — and so missed the tooltip regression the final review
caught.

### Criteria

All 17 criteria listed as failing in [Verdicts](#verdicts) — 1.1.1, 1.3.1,
1.3.2, 1.4.1, 1.4.3, 1.4.4, 1.4.10, 1.4.11, 1.4.12, 1.4.13, 2.1.1, 2.4.3,
2.4.7, 3.3.1, 3.3.3, 4.1.2, 4.1.3 — are now **pass**. The other 33 are
unchanged (pass or not applicable).

### Known and left as is

- Long selected values in menu buttons are shortened with an ellipsis at
  narrow widths (C-10): the full value shows when the menu opens.
- The search progress bar under an artificial 7-second delay (X-15) and
  navigation-only access to the four pages (X-19): not WCAG 2.1 failures, for
  the reasons under [Dropped](#dropped).
- The three chart disclosures are all named "Show data table" (each sits
  under its own chart heading).
- React Flow's zoom-button panel has an `aria-label` on a plain `div` (third
  party; the buttons are named).
- The F-16 header test checks column geometry rather than the programmatic
  header association.
- Course Number is not validated on submit: a value that can't match (e.g.
  "ICS 311" with the subject typed in) searches and says "No results found".
  No error is detected, so 3.3.1 is not engaged, but the CRN field's
  treatment (F-20) would be friendlier.
- In the prerequisite graph, arrow keys on a focused course move it at once,
  so they don't scroll the page while a node has focus (Tab away, or use
  Page Up/Down).
- Resting the mouse on a chart can show the browser's own tooltip with the
  chart's name next to the chart tooltip.

### Two-agent notes (fix phase)

- **Split:** Codex fixed F-01–F-12 (analytics, prerequisites) in its own
  worktree; Claude fixed F-13–F-20 (search, shared components, theme tokens)
  and wrote the shared test helpers and the axe gate. No file was edited by
  both until after the merge.
- **Review paid for itself, unevenly:** Codex's review and spot-check of
  Claude's work found five Important problems; Claude's review of Codex's
  work found none. Codex's sharpest catches were "the fix works on the path
  the test takes" — a different list component, a different way of
  submitting the form, a link instead of typing.
- **A third, fresh reviewer still found three more:** a mouse regression in
  Codex's tooltip that Claude's review had passed, a gap neither agent had
  looked for (analytics load failures), and a claim by Claude that rested on
  a probe measuring the wrong thing. Two agents checking each other's fixes
  did not replace a reviewer with no stake in either.
- **Sandbox friction:** Codex's sandbox could not write the repository's
  shared git metadata, so it handed over its commits as a verified git
  bundle; it needed wrangler's config directory redirected into its worktree
  to run the e2e stack.
- **Environment trap:** the real-data audit server and the e2e suite shared
  one build directory, so a test build briefly broke the audit server's
  assets; the audit server now runs from its own copy of the build.

