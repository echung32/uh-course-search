# WCAG 2.1 AA — Parts 2–3: fixes, regression checks, ACR

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix all 20 findings in `docs/accessibility/audit.md` (F-01–F-20), lock the result in with automated checks, re-audit, and publish a VPAT 2.5 (WCAG edition) ACR — one PR.

**Architecture:** Split by area so the two agents never edit the same file. Claude (this session, branch `a11y/wcag-21-aa`) owns search, shared UI, theme tokens and the layout: F-13–F-20 (+ the X-14 one-liner). Codex (hc terminal `codex`, worktree `../uhcs-codex-audit`, branch `a11y/codex-fixes`) owns `src/components/analytics/*` and `src/components/prereq/*`: F-01–F-12. A shared test helper lands first; each finding's fix starts with an e2e test that fails. Then cross-review, merge, the axe regression spec, a re-audit, and the ACR.

**Tech Stack:** Astro 6 / React 19 islands, Tailwind v4 tokens in `src/styles/globals.css`, shadcn/Radix, Recharts 3, @xyflow/react 12, Playwright 1.60 + `@axe-core/playwright`.

**Spec:** `docs/superpowers/specs/2026-12-10-wcag-21-aa-design.md` (findings: `docs/accessibility/audit.md`)

## Global Constraints

- Target WCAG **2.1 A + AA**. Every fix cites its F-id; no AAA/2.2 work except the X-14 line.
- Anti-goals (spec): no `aria-hidden` on meaningful content, no disabled axe rules, no aria-label that drops the visible label, no redesign — the look stays recognisably the same.
- `yarn build && yarn test` (all browsers) green at the end, incl. the existing `e2e/accessibility.spec.ts`.
- Contrast thresholds: text 4.5:1 (3:1 if ≥24 px or ≥18.66 px bold); UI boundaries/state/focus indicators 3:1 — measured on computed colours in **both** themes.
- File ownership is strict. Codex must not edit: `src/styles/*`, `src/components/ui/*`, `src/layouts/*`, `src/components/{Search*,Results*,Schedule*,Section*,Coverage*}.tsx`, `e2e/a11y-helpers.ts`, `e2e/a11y-search.spec.ts`, `playwright.config.ts`. If it needs one changed, it says so in its report and Claude does it.
- Codex: commit to `a11y/codex-fixes` only; no push/merge. Its e2e runs use ports `E2E_APP_PORT=4341 E2E_MOCK_SIS_PORT=9941 E2E_GATEWAY_PORT=8841 E2E_GATEWAY_COUNTER_PORT=8842` and the browser `PW_TEST_CONNECT_WS_ENDPOINT=ws://127.0.0.1:3555/codex`, `--project=chromium`.
- Real-data checks use the audit server (`http://127.0.0.1:4400`, term 202730); e2e uses fixtures.

## Review Focus

1. **Contrast fixed in one theme, broken in the other.** Token changes (`--destructive`, `--input`) are shared by light and dark; every contrast test runs both `colorScheme`s.
2. **Destructive token is also a background.** `bg-destructive` (badge/button variants) must keep ≥4.5:1 with `--destructive-foreground` after the token change — T1 tests it.
3. **The data-table alternative drifts from the chart.** Tables must be built from the same series the chart plots (incl. the folded "Other" band and the selected term range), not refetched — C1's test compares a table cell with the API value.
4. **Keyboard node moving fights Enter/Space re-centering and React Flow's own key handling.** C3's test does both on the same node.
5. **The schedule cell rewrite changes what sighted users see.** T2's test asserts the four visual columns and their text are unchanged.

---

## Part 2 — fixes

### Task 0 (Claude): shared a11y test helper

**Files:** Create `web/e2e/a11y-helpers.ts`, `web/e2e/a11y-helpers.spec.ts` (chromium only — add to the firefox/webkit `testIgnore` lists in `playwright.config.ts`).

**Interfaces — Produces:**
- `contrastRatio(a: string, b: string): number` — any CSS colour strings (rgb/hsl/oklch), WCAG formula.
- `textContrast(target: Locator): Promise<number>` — fg = `color` (or `fill` for SVG text), alpha × ancestor opacity, composited over the effective background (ancestor `background-color`s over `body`).
- `boundaryContrast(target: Locator, prop?: "borderTopColor" | "outlineColor"): Promise<number>` — that colour vs the element's effective background.
- `focusIndicator(target: Locator): Promise<{ visible: boolean; contrast: number }>` — after `target.focus()` via keyboard: outline (width > 0) or non-transparent box-shadow ring; contrast of that colour vs the background.
- `THEMES = ["light", "dark"] as const`.

- [ ] Step 1: Write `a11y-helpers.spec.ts`: `contrastRatio("#000","#fff")` ≈ 21; `contrastRatio("rgb(22,163,74)","#fff")` ≈ 3.30 (±0.02); `contrastRatio("oklch(0.627 0.194 149.214)","#fff")` < 4.5; `textContrast` on `/mcp` `h1` ≥ 15 in light. Run → fails (module missing).
- [ ] Step 2: Implement (canvas-based colour parsing inside `page.evaluate`, like `.claude-audit/contrast.ts`). Run → pass.
- [ ] Step 3: Commit `e2e: a11y contrast/focus helpers`. Then create Codex's branch from this commit (Task C0).

### Task T1 (Claude): theme-token contrast — F-13, F-14, F-15

**Files:** `web/src/styles/globals.css:22,25,45,48` (+ `--destructive-foreground` if needed), `web/src/components/ui/command.tsx:87`; test `web/e2e/a11y-search.spec.ts`.

- **F-13:** light `--destructive` → a red with ≥4.5:1 as text on white and on `bg-destructive/10` (≈ red-700); dark `--destructive` → a light red (≈ red-400) that reads as text on the dark background; keep `bg-destructive` + `text-destructive-foreground` ≥4.5:1 in both themes (change dark `--destructive-foreground` to the dark foreground if needed).
- **F-14:** `--input` → the lightest slate giving ≥3:1 against `--background` in each theme.
- **F-15:** command items get a non-colour-only active marker: `data-[selected=true]` adds an inset 2 px outline in `--ring` (≥3:1).

- [ ] Step 1: Tests (both themes, `for (const scheme of THEMES)`): `search error banner text ≥ 4.5:1` (route `/api/search*` → 503, assert `getByRole("alert")` contrast); `destructive badge text ≥ 4.5:1` (render via `/mcp` + injected `<span class="bg-destructive text-destructive-foreground">`); `course number input border ≥ 3:1`; `active combobox option has a ≥3:1 indicator` (open Term, ArrowDown, `focusIndicator`-style check on `[data-selected=true]`). Run → fail.
- [ ] Step 2: Change the tokens / class. Run → pass. Run the contrast probe against :4400 for search in both themes → 0 below threshold.
- [ ] Step 3: Commit `fix(a11y): contrast of error text, input borders, active option (F-13–F-15)`.

### Task T2 (Claude): results table structure — F-16, F-17

**Files:** `web/src/components/ResultsTable.tsx:95-99,341,349`, `web/src/components/ScheduleCell.tsx`, `web/src/lib/sectionStatus.ts` (labels only), `web/src/components/SearchAppSkeleton.tsx` (header parity); test `e2e/a11y-search.spec.ts`.

- **F-16:** the four schedule columns each get a real column header named Days / Time / Room / Dates (the visible "Schedule" spanning label stays; the four names may be visually hidden); when a section has more than one meeting, each line in each of the four cells starts with visually-hidden "Meeting N:" so the pairing is programmatic. Visible text and column count unchanged.
- **F-17:** the status is shown as visible text (`text-xs`, below the enrolled count in the Enrolled cell: "Open" / "Waitlist" / "Closed"); the rail stays; the empty first header gets visually-hidden text "Details"; the duplicate `sr-only` status + `title` in the first cell are removed.

- [ ] Step 1: Tests: `schedule columns have Days/Time/Room/Dates headers` (`getByRole("columnheader", { name: "Days" })` etc.); `multi-meeting lines are numbered for screen readers` (fixture section with 2 meetings: Time cell's accessible text matches `/Meeting 1:.*Meeting 2:/`); `status is visible text` (`getByText("Open", { exact: true })` visible in the Enrolled cell); `first column header is named` ("Details"). Also `schedule looks the same` (the four `data-testid=schedule-*` cells' `innerText` minus sr-only equals the pre-change values, captured as literals from the fixture). Run → fail.
- [ ] Step 2: Implement. Run → pass; existing `search.spec.ts` schedule tests still pass.
- [ ] Step 3: Commit `fix(a11y): results table headers, meeting pairing, visible status (F-16, F-17)`.

### Task T3 (Claude): announcements and CRN validation — F-18, F-19, F-20, X-14

**Files:** `web/src/components/ResultsTable.tsx:252`, `web/src/components/CoverageDialog.tsx:272`, `web/src/components/SearchForm.tsx:329-333,387-402`, `web/src/styles/globals.css` (`html { scroll-padding-top }`); test `e2e/a11y-search.spec.ts`.

- **F-18:** the results `role="status"` region reads "Searching…" while `isLoading`.
- **F-19:** coverage error `<p role="alert">`.
- **F-20:** on submit, a non-empty CRN not matching `/^\d{5}$/` does not search; the input gets `aria-invalid="true"` and `aria-describedby` → a visible message "Enter a 5-digit CRN, e.g. 71843." (`text-destructive`); fixing the value clears it.
- **X-14:** `html { scroll-padding-top: 4rem }` (header is `min-h-14` + padding).

- [ ] Step 1: Tests: `status says Searching while a slow search runs` (route delay 1.5 s); `coverage load error is an alert` (route `/api/coverage*` → 503); `malformed CRN is flagged, not searched` (fill `abc`, Enter → `aria-invalid=true`, message visible via `aria-describedby`, no `/api/search` request with `crn=abc`); `focused field is not under the sticky header` (320 px, scroll to bottom, focus `#courseNumber` → its top ≥ header bottom). Run → fail.
- [ ] Step 2: Implement. Run → pass.
- [ ] Step 3: Commit `fix(a11y): search status, coverage error alert, CRN validation (F-18–F-20)`.

### Task C0 (Claude → Codex): hand-off

- [ ] Step 1: `git -C ../uhcs-codex-audit checkout -b a11y/codex-fixes <Task 0 commit>` (untracked audit files stay put); `yarn install` there.
- [ ] Step 2: Write `../uhcs-codex-audit/FIX_BRIEF.md` (untracked): Global Constraints (ownership, ports, browser endpoint, PATH), the C1–C4 task text below verbatim, "TDD: each test must fail before the fix; commit per task with the given message; run `yarn build` and your specs; report DONE with commit SHAs and anything you need from Claude".
- [ ] Step 3: `hc send codex "Read FIX_BRIEF.md and do it."`, then check its screen within a minute (prompts!). First thing it must do is the e2e smoke run (C1 Step 0); if the e2e stack can't start inside its sandbox, Claude runs Codex's spec files from its worktree on request and pastes results back.

### Task C1 (Codex): chart text alternatives — F-01

**Files:** `src/components/analytics/{EnrollmentOverTime,UniversityTrend,DeliveryModeShift}.tsx`, new `src/components/analytics/ChartDataTable.tsx`; test `e2e/a11y-analytics.spec.ts`.

**Interfaces — Produces:** `ChartDataTable({ caption, columns, rows, formatValue? })` — a `<details>` ("Show data table") containing a `<table>` with `<caption>`, term rows (`<th scope="row">`), one column per plotted series; rendered under each chart from **the same `rows`/`keys`** the chart plots.

- Each chart's focusable surface gets an accessible name equal to its section heading (e.g. "University enrollment trend") — via Recharts' `title`/`accessibilityLayer` props or a labelled wrapper, without hiding the surface.

- [ ] Step 0 (smoke): `PW_TEST_CONNECT_WS_ENDPOINT=ws://127.0.0.1:3555/codex E2E_APP_PORT=4341 E2E_MOCK_SIS_PORT=9941 E2E_GATEWAY_PORT=8841 E2E_GATEWAY_COUNTER_PORT=8842 yarn test --project=chromium e2e/accessibility.spec.ts` → passes (proves the stack runs in the sandbox).
- [ ] Step 1: Tests: `each trend chart has a name` (3 × `getByRole("application", { name })`); `each trend chart has a data table` (expand, `getByRole("table", { name: /University enrollment trend/ })`, a known fixture term row's cell equals the `/api/analytics/university-trend` value). Run → fail.
- [ ] Step 2: Implement. Run → pass. Commit `fix(a11y): named charts with data-table alternatives (F-01)`.

### Task C2 (Codex): chart visuals — F-02, F-03, F-04, F-05, F-06

**Files:** analytics components, `ChartLegend.tsx`, `ChartTooltip.tsx`, `MeetingHeatmap.tsx`, `AnalyticsApp.tsx`; test `e2e/a11y-analytics.spec.ts`.

- **F-02:** enrollment "Capacity" line dashed (`strokeDasharray`), "Enrolled" solid; stacked charts rely on C1's table for the text equivalent of colour (G14) — say so in the chart description line.
- **F-03:** axis ticks use `hsl(var(--muted-foreground))`; legend labels use the foreground colour (swatch keeps the series colour).
- **F-04:** heatmap zero cells ≥4.5:1.
- **F-05:** after hovering a data point, moving the pointer onto the tooltip leaves it visible with unchanged content; Esc still dismisses.
- **F-06:** at 320×640, at 200% zoom (640×400 @2x) and with 1.4.12 spacing, every row of the delivery-mode tooltip is within the viewport and not clipped by an ancestor.

- [ ] Step 1: Tests (both themes where colour): tick + legend text ≥4.5:1; capacity line has a dash array; heatmap zero ≥4.5:1; tooltip survives pointer move onto it (`hover` point → `boundingBox` of tooltip → move inside → same text); delivery tooltip fully visible at 320 px (last row's rect inside viewport and inside the nearest `overflow:hidden` ancestor). Run → fail.
- [ ] Step 2: Implement. Run → pass. Verify F-06 also against `http://127.0.0.1:4400/analytics?term=202730` (22 real series). Commit `fix(a11y): chart contrast, dashed capacity, hoverable unclipped tooltips (F-02–F-06)`.

### Task C3 (Codex): graph focus and keyboard — F-07, F-08, F-09, F-10, F-11

**Files:** `src/components/prereq/PrereqApp.tsx` (+ a scoped CSS block inside the component or a `prereq.css` imported by it — not `globals.css`); test `e2e/a11y-prereqs.spec.ts`.

- **F-07:** `edgesFocusable={false}` (relationships stay in the "Relationships in this graph" list); focused course node shows a ≥2 px outline in `--ring` with offset (≥3:1 in both themes).
- **F-08:** drop `opacity-60` on not-offered nodes (keep the dashed border + label); label colour ≥4.5:1.
- **F-09:** keep the React Flow attribution; restyle its link to ≥4.5:1 in both themes.
- **F-10:** arrow keys move the focused node 10 px (Shift = 50 px); Enter/Space keep re-centering; help text mentions it.
- **F-11:** a focused or hovered node shows its full title (no truncation) — e.g. the title line un-truncates on `:focus-visible`/`:hover` and the node grows.

- [ ] Step 1: Tests: first Tab after the Depth control lands on a course node, and no `.react-flow__edge` is focusable; `focusIndicator(node)` visible and ≥3:1 (both themes); not-offered label ≥4.5:1; attribution ≥4.5:1; ArrowRight moves the focused node's `transform` x by 10, Enter still re-centers; focused node with a long title has `scrollWidth <= clientWidth` on the title line. Run → fail.
- [ ] Step 2: Implement. Run → pass; existing prereq + accessibility specs pass. Commit `fix(a11y): graph focus, contrast, keyboard move, full titles (F-07–F-11)`.

### Task C4 (Codex): graph load failure — F-12

- [ ] Step 1: Test: route `/api/prereqs*` → 503 on a campus change → `getByRole("alert")` says the graph couldn't load (not "No prerequisite data"). Run → fail.
- [ ] Step 2: Distinguish error from empty; error text in `role="alert"`. Run → pass. Commit `fix(a11y): announce graph load failures (F-12)`.

### Task R (both): cross-review and merge

- [ ] Step 1: Claude reviews `git diff a11y/wcag-21-aa...a11y/codex-fixes` against each cited criterion and the anti-goals; findings → `hc send codex`; Codex fixes on its branch.
- [ ] Step 2: Codex reviews Claude's diff (`git diff <Task 0 commit>..a11y/wcag-21-aa -- web/src`), read-only, reports findings; Claude fixes.
- [ ] Step 3: `git merge --no-ff a11y/codex-fixes` into `a11y/wcag-21-aa`; `yarn build && yarn test` (all browsers) → all pass.

## Part 3 — regression checks, re-audit, ACR

### Task A (Claude): axe regression spec

**Files:** `web/e2e/axe.spec.ts`.

- [ ] Step 1: For `/`, `/?term=202710&courseNumber=311` (+ row expanded, + section dialog), `/analytics?term=202710`, `/prereqs?course=ICS311&campus=…`, `/mcp` × light/dark × 1280/320: `AxeBuilder.withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"])`, header un-stuck as in the sweep, `expect(violations).toEqual([])`. Prove it can fail: run once with a temporary `<img>` without alt injected → fails; remove → passes.
- [ ] Step 2: Commit `e2e: axe WCAG 2.1 AA regression spec`.

### Task B (Claude + Codex spot-check): re-audit

- [ ] Step 1: Rebuild the :4400 server from the merged branch (same `--var` flags), rerun `scripts/a11y-sweep.ts` and the Part 1 probes; every F-id re-tested.
- [ ] Step 2: `hc send codex` a spot-check brief: re-test its own X-findings on :4400, report pass/fail per id.
- [ ] Step 3: Append "Post-fix re-audit" to `docs/accessibility/audit.md`: per F-id status + evidence, final verdict per criterion. Commit.

### Task C (Claude): ACR

**Files:** `docs/accessibility/acr.md`.

- VPAT® 2.5 Rev (WCAG edition) structure: product name "UH Course Search", version = merged commit SHA, report date, vendor/contact placeholders, product description, evaluation methods (two AI-agent audits + tools + data set), applicable standards table (WCAG 2.0/2.1 A/AA = Yes, AAA = No), terms (Supports / Partially Supports / Does Not Support / Not Applicable / Not Evaluated), Table 1 Level A (30 rows), Table 2 Level AA (20 rows) with remarks per criterion (Web column), Table 3 AAA "Not Evaluated", legal disclaimer stating it is a self-evaluation by AI agents, not a third-party audit. Every "Supports" cites the re-audit.
- [ ] Step 1: Write; check 50 A/AA rows, each with a conformance level from the allowed set. Commit `docs: WCAG 2.1 AA Accessibility Conformance Report`.

### Task D (Claude): PR

- [ ] Step 1: Final whole-branch review (fresh reviewer), fix Critical/Important.
- [ ] Step 2: Push `a11y/wcag-21-aa`, open one PR: summary, link audit + ACR, test plan, two-agent note.
