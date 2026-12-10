# WCAG 2.1 A + AA findings — Claude

- **Auditor:** Claude
- **Commit audited:** 87cb74f (product code identical to master a9f8fa0; only e2e/tooling/docs changed on the branch)
- **Server / data:** http://127.0.0.1:4400 (wrangler dev over the built app) over a copy of the production nightly backup 2026-12-09; term 202730 Spring 2027; lazy Banner paths off
- **Conditions covered:** light + dark; 1280×800 and 320×640; 200% text zoom (640 px viewport at DPR 2); 1.4.12 text spacing; keyboard only; accessibility tree (Playwright aria snapshots)
- **Tools:** axe-core 4.14.1 via `@axe-core/playwright` (`web/scripts/a11y-sweep.ts`, 40 scans, sticky header un-stuck so contrast resolves); custom Playwright probes for computed-colour contrast incl. SVG text and oklch colours, form-control boundary contrast, keyboard tab walks with focus-indicator detection, reflow/zoom/text-spacing clipping, dialog focus, chart tooltip dismissal; screenshots for focus visibility; code reading of `web/src/`.

Automated result: 0 axe violations in all 40 scans. Everything below comes from the manual probes and code reading.

## Verdicts

| Criterion | Level | Verdict | Finding IDs | Note |
|---|---|---|---|---|
| 1.1.1 Non-text Content | A | fail | C-01 | Three Recharts charts have no text alternative. Heatmap is a real table (pass); prereq graph has a "Relationships in this graph" text list (pass). |
| 1.2.1 Audio-only and Video-only (Prerecorded) | A | N/A |  | No audio or video. |
| 1.2.2 Captions (Prerecorded) | A | N/A |  | No video. |
| 1.2.3 Audio Description or Media Alternative (Prerecorded) | A | N/A |  | No video. |
| 1.3.1 Info and Relationships | A | fail | C-08 | Results table's first column has data (status text + disclosure) but an empty header. Forms, headings, lists, dialog tables otherwise correct. |
| 1.3.2 Meaningful Sequence | A | pass |  | DOM order matches visual order on all pages. |
| 1.3.3 Sensory Characteristics | A | pass |  | "Arrows point toward…" is paired with text relationships. |
| 1.4.1 Use of Color | A | fail | C-02 | Stacked-area series (up to 22) distinguishable only by colour. Seat status has text ("Open"/"Waitlist"); prereq edges also differ by dash. |
| 1.4.2 Audio Control | A | N/A |  | No audio. |
| 2.1.1 Keyboard | A | pass |  | All controls, nodes, dialogs, menus operable by keyboard; charts reachable with arrows. |
| 2.1.2 No Keyboard Trap | A | pass |  | Tab cycles every page back to the skip link; dialogs trap by design and release on Esc. |
| 2.1.4 Character Key Shortcuts | A | pass |  | No single-character shortcuts. |
| 2.2.1 Timing Adjustable | A | pass |  | No time limits (auto-search debounce is not a limit). |
| 2.2.2 Pause, Stop, Hide | A | pass |  | Only loading indicators, which end with the load. |
| 2.3.1 Three Flashes or Below Threshold | A | pass |  | Nothing flashes. |
| 2.4.1 Bypass Blocks | A | pass |  | Skip link to `<main tabindex=-1>` on every page. |
| 2.4.2 Page Titled | A | pass |  | Distinct titles per page. |
| 2.4.3 Focus Order | A | fail | C-05 | Prereq graph: 28 non-interactive edges are tab stops before any course node. |
| 2.4.4 Link Purpose (In Context) | A | pass |  |  |
| 2.5.1 Pointer Gestures | A | pass |  | Graph panning has zoom/fit buttons and focus auto-pan; no path gestures required. |
| 2.5.2 Pointer Cancellation | A | pass |  | Click (up-event) activation throughout. |
| 2.5.3 Label in Name | A | pass |  | aria-labels contain or replace icon-only labels; "React Flow attribution" contains "React Flow". |
| 2.5.4 Motion Actuation | A | N/A |  | No motion input. |
| 3.1.1 Language of Page | A | pass |  | `<html lang="en">`. |
| 3.2.1 On Focus | A | pass |  | Focus only opens tooltips. |
| 3.2.2 On Input | A | pass |  | Auto-search updates results in place; no context change, focus stays put. |
| 3.3.1 Error Identification | A | pass |  | Search/API errors shown as text in `role="alert"` (contrast is C-04). |
| 3.3.2 Labels or Instructions | A | pass |  | Every field has a visible label. |
| 4.1.1 Parsing | A | pass |  | Obsolete in WCAG 2.2; no duplicate-ID / nesting problems found by axe. |
| 4.1.2 Name, Role, Value | A | fail | C-01 | Chart SVGs are `role="application"` with no accessible name. |
| 1.2.4 Captions (Live) | AA | N/A |  | No live media. |
| 1.2.5 Audio Description (Prerecorded) | AA | N/A |  | No video. |
| 1.3.4 Orientation | AA | pass |  | No orientation lock. |
| 1.3.5 Identify Input Purpose | AA | N/A |  | No inputs collect information about the user. |
| 1.4.3 Contrast (Minimum) | AA | fail | C-03, C-04, C-06, C-07, C-09 | Search/dialog/MCP text passes in both themes; failures are chart text, error text, graph labels, heatmap zero cells. |
| 1.4.4 Resize Text | AA | pass |  | 200%: no loss except truncated combobox values (C-10, reveal on open). |
| 1.4.5 Images of Text | AA | pass |  | None. |
| 1.4.10 Reflow | AA | pass |  | No page-level horizontal scroll at 320 px on any page/state; results/meeting tables scroll in their own region (2-D data exemption). |
| 1.4.11 Non-text Contrast | AA | fail | C-02, C-11 | Text-input / outline-control borders 1.23:1 (light) / 1.37:1 (dark); stacked-area fills < 3:1. |
| 1.4.12 Text Spacing | AA | pass |  | No clipped content with the overrides except ellipsis-truncated combobox values (C-10). |
| 1.4.13 Content on Hover or Focus | AA | pass |  | Radix tooltips and Recharts tooltips dismiss on Esc, are hoverable and persistent. |
| 2.4.5 Multiple Ways | AA | pass |  | Every page links every other page (site nav + home link). |
| 2.4.6 Headings and Labels | AA | pass |  | Descriptive headings and labels (heading levels skip h3 in panels/dialogs: best practice only). |
| 2.4.7 Focus Visible | AA | fail | C-05 | Prereq course nodes and edges show no focus indicator. Everything else has a ring/outline. |
| 3.1.2 Language of Parts | AA | pass |  | Hawaiian words are proper nouns (exempt). |
| 3.2.3 Consistent Navigation | AA | pass |  | Same header/nav on every page. |
| 3.2.4 Consistent Identification | AA | pass |  |  |
| 3.3.3 Error Suggestion | AA | pass |  | No input-validation errors to correct (auto-search waits for a valid course number/CRN). |
| 3.3.4 Error Prevention (Legal, Financial, Data) | AA | N/A |  | No legal/financial/data submissions. |
| 4.1.3 Status Messages | AA | pass |  | Result count in `role="status"`; errors in `role="alert"`. |

## Findings

### C-01: Analytics charts have no text alternative and no accessible name

- **Criterion:** 1.1.1 Non-text Content; 4.1.2 Name, Role, Value
- **Page / component:** /analytics — EnrollmentOverTime, UniversityTrend, DeliveryModeShift
- **Code:** web/src/components/analytics/EnrollmentOverTime.tsx:55, UniversityTrend.tsx:51, DeliveryModeShift.tsx:48
- **Conditions:** screen reader / accessibility tree; all themes and viewports
- **What fails:** Each chart is a focusable `svg role="application"` with no name; its only accessible content is the axis tick text run together ("Fall 2021 Spring 2022 … 0 400 800 1200 1600"). The data (enrollment, capacity, per-campus/college totals, schedule-type shares) is unavailable without sight. Arrow keys show a visual tooltip that isn't announced.
- **Evidence:** aria snapshot of /analytics?term=202730: `- application: Fall 2021 Spring 2022 … 0 400 800 1200 1600` (×3, no name). Tab walk stops 20, 23, 24 = `svg[role=application]`.
- **Severity:** blocks

### C-02: Stacked area series identified by colour only, fills below 3:1

- **Criterion:** 1.4.1 Use of Color; 1.4.11 Non-text Contrast
- **Page / component:** /analytics — UniversityTrend (15 campus series), DeliveryModeShift (22 schedule-type series), ChartLegend
- **Code:** web/src/components/analytics/UniversityTrend.tsx:66, DeliveryModeShift.tsx:72, ChartLegend.tsx:20-27
- **Conditions:** both themes
- **What fails:** Series are distinguished only by fill colour (legend swatches + palette), many adjacent hues are near-identical, and `fillOpacity` 0.6/0.7 drops several fills under 3:1 against the background (e.g. rgb(132,204,22) at 1.98:1, rgb(14,165,233) at 2.77:1, rgb(202,138,4) at 2.94:1 on white).
- **Evidence:** contrast probe "mark" rows on analytics light.
- **Severity:** degrades (data unreadable for colour-blind users; resolved for screen-reader users only by C-01's fix)

### C-03: Chart text below 4.5:1

- **Criterion:** 1.4.3 Contrast (Minimum)
- **Page / component:** /analytics — EnrollmentOverTime legend; all Recharts axes in dark theme
- **Code:** web/src/components/analytics/EnrollmentOverTime.tsx:61-63 (default `<Legend />` colours text with the series stroke), `<XAxis>`/`<YAxis>` in EnrollmentOverTime.tsx:58-59, UniversityTrend.tsx, DeliveryModeShift.tsx:51-52 (Recharts default tick fill #666)
- **Conditions:** light: legend; dark: legend + axes
- **What fails:** Legend "Capacity" rgb(22,163,74) on white = 3.30:1 (light); "Enrolled" rgb(37,99,235) on rgb(2,8,23) = 3.87:1 (dark); axis tick labels #666 on rgb(2,8,23) = 3.48:1 (dark, 51 labels), 12 px.
- **Evidence:** contrast probe (computed colours, SVG `fill`).
- **Severity:** degrades

### C-04: Error text below 4.5:1 in both themes

- **Criterion:** 1.4.3 Contrast (Minimum)
- **Page / component:** error banners on / and /analytics (server-rendered and client), coverage-dialog error line
- **Code:** web/src/styles/globals.css:22,45 (`--destructive`); used by web/src/pages/index.astro:37, web/src/pages/analytics.astro:37, web/src/components/SearchApp.tsx:364,376, web/src/components/CoverageDialog.tsx:272
- **Conditions:** light and dark (error state)
- **What fails:** `text-destructive` on `bg-destructive/10`: 3.30:1 light, 1.95:1 dark; plain `text-destructive` on page bg: 3.76:1 light, 2.00:1 dark. The dark `--destructive` (hsl 0 62.8% 30.6%) is a background colour, unusable as text.
- **Evidence:** injected the exact class strings into the live page and measured computed colours (states probe).
- **Severity:** degrades (errors are the one thing a user must read)

### C-05: Prereq graph: no visible focus on nodes or edges; edges are useless tab stops

- **Criterion:** 2.4.7 Focus Visible; 2.4.3 Focus Order
- **Page / component:** /prereqs — React Flow course nodes and edges
- **Code:** web/src/components/prereq/PrereqApp.tsx:60-84 (CourseNode has no focus style; React Flow resets node outline), PrereqApp.tsx:331-345 (`<ReactFlow>` leaves `edgesFocusable` at default true)
- **Conditions:** keyboard, both themes
- **What fails:** Focusing a course node (e.g. ECE 362) or an edge produces no visible change — screenshots with and without focus are identical. Every edge (`g role=group`, no action) is a tab stop, all before the nodes: PHIL319 depth 1 = 28 edge stops before the first course.
- **Evidence:** tab walk on /prereqs?course=PHIL319: stops 12-39 edges, 40+ nodes, all "no outline/ring"; screenshots prereq-nofocus.png vs prereq-nodefocus.png / prereq-edgefocus.png identical.
- **Severity:** blocks (keyboard users can't see where they are in the graph)

### C-06: "not offered this term" node text and dimmed nodes below 4.5:1

- **Criterion:** 1.4.3 Contrast (Minimum)
- **Page / component:** /prereqs — CourseNode for courses not offered
- **Code:** web/src/components/prereq/PrereqApp.tsx:67 (`opacity-60`), :80 (`text-muted-foreground/80`, 10 px)
- **Conditions:** both themes
- **What fails:** "not offered this term" = 1.91:1 (light) / 2.54:1 (dark) at 10 px; the code/title text of those nodes is also dimmed by `opacity-60`. Nodes are interactive buttons, so the inactive-component exemption doesn't apply.
- **Evidence:** contrast probe on PHIL319 graph (19 nodes).
- **Severity:** degrades

### C-07: React Flow attribution link below 4.5:1

- **Criterion:** 1.4.3 Contrast (Minimum)
- **Page / component:** /prereqs — attribution panel
- **Code:** web/src/components/prereq/PrereqApp.tsx:344 (`proOptions={{ hideAttribution: false }}`)
- **Conditions:** both themes
- **What fails:** "React Flow" link #999 on white = 2.85:1; on rgb(53,53,53) = 4.31:1 (10 px).
- **Evidence:** contrast probe.
- **Severity:** minor

### C-08: Results table's first column has no header

- **Criterion:** 1.3.1 Info and Relationships
- **Page / component:** / — ResultsTable
- **Code:** web/src/components/ResultsTable.tsx:341
- **Conditions:** screen reader
- **What fails:** Column 1 carries each section's status ("Open" / "Waitlist" / …, as text) and the details disclosure, but its `<th>` is empty, so the status is read with no header.
- **Evidence:** aria snapshot: `columnheader` (empty) then `cell "Waitlist Details for ICS101, CRN 54558"`.
- **Severity:** minor

### C-09: Heatmap zero cells below 4.5:1

- **Criterion:** 1.4.3 Contrast (Minimum)
- **Page / component:** /analytics — MeetingHeatmap
- **Code:** web/src/components/analytics/MeetingHeatmap.tsx:83 (`bg-muted text-muted-foreground`)
- **Conditions:** light
- **What fails:** "0" cells rgb(100,116,139) on rgb(241,245,249) = 4.34:1, 12 px (19 cells).
- **Evidence:** contrast probe.
- **Severity:** minor

### C-10: Selected values in comboboxes truncated at narrow widths / zoom / text spacing

- **Criterion:** 1.4.4 Resize Text; 1.4.12 Text Spacing (advisory — judged pass)
- **Page / component:** comboboxes on /, /analytics, /prereqs
- **Code:** web/src/components/ui/combobox.tsx:137, multi-combobox.tsx:137 (`line-clamp-1`)
- **Conditions:** 320 px, 200% zoom, text-spacing overrides
- **What fails:** The trigger shows "ICS — Information& Comp…", "Latest (Spring 2027 Exten…". The full value is in the accessible value and visible when the list opens, so this is recorded as advisory, not a failure.
- **Evidence:** reflow probe (x: 256>207 etc.).
- **Severity:** minor

### C-11: Text inputs and outline controls have 1.2–1.4:1 boundaries

- **Criterion:** 1.4.11 Non-text Contrast
- **Page / component:** / (Course Number, CRN inputs; combobox triggers; pager buttons), same components on /analytics and /prereqs
- **Code:** web/src/styles/globals.css:28,51 (`--input`); web/src/components/ui/input.tsx:13, button.tsx:15
- **Conditions:** light 1.23:1, dark 1.37:1
- **What fails:** A text input's only visual boundary is its border, at 1.23:1 (light) / 1.37:1 (dark) against the page — the editable area is effectively invisible to low-vision users once the placeholder is replaced. (Combobox triggers and pager buttons are still identifiable by their text/icons, so only the text inputs are strictly failing; the same token fix covers all.)
- **Evidence:** controls probe on /?term=202730&subject=ICS.
- **Severity:** degrades
