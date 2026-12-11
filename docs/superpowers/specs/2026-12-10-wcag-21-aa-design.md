# WCAG 2.1 AA audit, remediation and ACR — design

Date: 2026-12-10

## Intent

Websites and apps that public schools use must meet **WCAG 2.1 Level AA**
under the 2024 ADA Title II web rule (which covers content a public
entity provides directly or through an arrangement). This project makes the `web/` app
meet that standard and documents it in a standard **Accessibility
Conformance Report (ACR)**.

It is also a trial of two agents working together: Claude Code and Codex
(the OpenAI CLI, run as a live terminal through `hc`) each audit the app
independently, then split the fixes and review each other's work.

## Goals

1. **Audit:** two independent audits (on a local copy of production data) of every WCAG 2.1 Level A and AA
   success criterion (50 criteria), merged into one findings report.
2. **Fix:** remediate every failure so each criterion is *Supports* or
   *Not Applicable*. Where full support isn't achievable, the criterion
   is reported as *Partially Supports* with the reason.
3. **Keep it fixed:** automated checks in the e2e suite so a later change
   can't silently regress conformance.
4. **ACR:** a VPAT® 2.5 (WCAG edition) conformance report that
   describes the app *after* the fixes.

## Non-goals

- Level AAA. Not required; AAA criteria are marked "Not Evaluated" in the
  ACR. A cheap AAA improvement made in passing is fine but not tracked.
- WCAG 2.2-only criteria (e.g. 2.4.11 Focus Not Obscured, 2.5.8 Target
  Size Minimum). The legal target is 2.1. Worth noting in the report if
  something obviously fails them, but not fixed here.
- Section 508 / EN 301 549 sections of the VPAT (the "INT" edition).
  Only the WCAG tables.
- Banner itself, the MCP JSON API (`/api/mcp`), and the JSON API routes.
  Only the human-facing pages are in scope.
- A redesign. Fixes keep the current look unless a criterion forces a
  change (e.g. contrast).

## Anti-goals (would be a failure even if checks pass)

- Passing an automated scanner while a screen-reader or keyboard user
  still can't use a chart, the heatmap or the prereq graph. Automated
  tools catch roughly a third of WCAG failures; the manual pass is the
  audit, the scanner is a floor.
- Silencing a problem instead of fixing it: `aria-hidden` on meaningful
  content, disabling axe rules, or `aria-label`s that don't match the
  visible label (2.5.3).
- An ACR that claims *Supports* without evidence in the audit report.
- Breaking existing behaviour: the e2e suite (`yarn test`) must stay
  green, including the existing `e2e/accessibility.spec.ts`.

## Scope

**Pages:** `/` (search, incl. the results table, row disclosure, section
dialog, coverage dialog, filter comboboxes), `/analytics` (four charts:
course enrollment, university trend, delivery-mode shift, meeting
heatmap), `/prereqs` (React Flow + dagre graph explorer), `/mcp` (static
info page). Plus the shared layout: `src/layouts/Layout.astro`,
`SiteNav.astro`, `ThemeToggle.tsx`, and `src/components/ui/*`.

**Conditions** each page is checked in: light and dark theme; desktop
(1280×800) and phone (320 px wide, for 1.4.10 Reflow); 200% text zoom
(1.4.4) and the 1.4.12 text-spacing overrides; keyboard only; with a
screen reader's view of the page (accessibility tree via Playwright;
optional VoiceOver spot-checks on macOS).

**Prior work:** PR #53 fixed mobile navigation and accessibility across
all four pages and added `web/e2e/accessibility.spec.ts` (keyboard,
live-region, dialog focus-return and reflow checks). This project builds
on it; nothing in it should be undone.

## Constraints

- **Two data sets** (user's decision):
  - The **manual audit** runs the app locally over a **read-only
    snapshot of the production SQLite files** (`search.sqlite`,
    `analytics.sqlite`), copied once from the home server (see the
    prod-DB access notes; read-only, e.g. `VACUUM INTO` or the latest
    backup) into `web/.data/`, served by `yarn dev:gateway` + a local
    build. Real data is what exposes long titles, full tables, a dense
    heatmap and large prereq graphs.
  - **Automated checks** (axe spec, e2e) run on the **e2e build** over
    the seeded fixtures, per `web/playwright.config.ts`, so they stay
    deterministic.
  - Never the live UH host; never the production site or gateway.
    Dynamic (not-yet-backfilled) terms may try live Banner fetches, so
    the local audit runs with `SECTION_LAZY_FETCH`, `COURSE_TEXT_LAZY`
    and `DYNAMIC_SYNC` off, and audits backfilled terms.
  - The snapshot is git-ignored and never committed.
- **Port collisions:** the e2e stack uses fixed ports (mock SIS 9999,
  gateway 8788/8789; app `E2E_APP_PORT`, default 4321), and outside CI
  Playwright reuses an already-running server. Two agents running
  `yarn test` at the same time in different worktrees would share or
  fight over those servers. Either make the mock/gateway ports
  overridable by env (like `E2E_APP_PORT`) or serialise full e2e runs.
  Builder's call which.
- Codex uses the user's OpenAI quota; Claude uses the user's Anthropic
  quota.
- **Codex's sandbox** (Claude's call): Codex works in its own git
  worktree with `workspace-write` plus local network access
  (`-c sandbox_workspace_write.network_access=true`), so it can run
  Playwright against the app, write its findings file and, in Phase 2,
  commit on its own worktree branch. It treats the code as read-only
  during the audit (instructed, and checked with `git status` after).
- **One shared app server during the audit** (Claude's call): Claude
  starts a single e2e stack; both agents audit against it. This avoids
  port collisions in Phase 1. Phase 2 still needs the port fix or
  serialised runs (see above).
- Codex must not push, open PRs or merge. It may commit to its own
  worktree branch; Claude merges that into the integration branch, and
  only the user merges to `master`.
- **If Codex can't finish** (quota, a dead terminal, fixes that fail
  review twice), Claude takes over that area (approach B) and says so
  in the PR's two-agent note.

## Approaches considered

- **A. Two independent audits, then split fixes by area, cross-review
  (chosen).** Both audit everything blind to each other; Claude merges.
  Fixes split by area so the agents don't edit the same files; each
  reviews the other's diff. Fastest, most independent checking, needs
  coordination.
- **B. Two independent audits; Claude fixes everything, Codex reviews.**
  Simpler, no overlapping edits, but slower and Codex's role shrinks to
  reviewer.
- **C. Split the audit by page.** Rejected: loses the second independent
  look, which is the main value of using two agents.

The user picked **A**.

## How it works

### Phase 1 — independent audits

- **Codex** runs interactively in an `hc` terminal (`hc run --bg --name
  codex …`) so the user can `hc attach codex` and watch. Read-only
  sandbox. It gets a self-contained brief: the scope and conditions
  above, the 50 criteria, how to start the e2e build, and the findings
  format below. It does not see Claude's findings.
- **Claude** audits in parallel: an automated axe-core scan of every page
  × theme × viewport, then a manual pass criterion by criterion (keyboard
  walk-through, accessibility tree, contrast checks, zoom/reflow/text
  spacing, code reading for things a scan can't see).
- **Findings format** (both agents, same shape so they merge cleanly):
  one entry per issue with: WCAG criterion number, page + component,
  `file:line`, what fails, how it was observed (tool output, steps), and
  severity (blocks a task / degrades / minor). Plus a per-criterion
  verdict (pass / fail / N/A) for all 50 criteria.
- **Merge:** Claude combines both into `docs/accessibility/audit.md`.
  Findings both agents report are accepted; findings only one reports
  are re-verified with evidence before being accepted or dropped. The
  report notes which agent found what (useful for judging the two-agent
  trial) and lists the dropped findings with the reason.
- **Stop for the user** (Claude's call): after the merged `audit.md` is
  written, work pauses so the user can read it before any fixes start.
  The accept/drop calls on single-agent findings are theirs to
  overrule. There's no second stop before the ACR; the user reviews it
  in the PR.

### Phase 2 — split fixes

Work happens on a feature branch (`a11y/wcag-21-aa`); Codex works in its
own git worktree branched from it.

| Owner | Area |
|---|---|
| **Claude** | `/` search page and its components, `/mcp`, `Layout.astro`, `SiteNav.astro`, `ThemeToggle.tsx`, all of `src/components/ui/*`, global CSS / theme tokens (colour contrast lives here) |
| **Codex** | `/analytics` (`src/components/analytics/*`) and `/prereqs` (`src/components/prereq/*`) |

Shared code has one owner (Claude) because every page depends on it. If
Codex needs a change in a shared file, it asks rather than edits; Claude
makes it on the integration branch and Codex rebases.

Charts and the graph need real text alternatives, not just labels: e.g.
an accessible data table or summary for each chart (1.1.1, 1.3.1), the
heatmap's existing table semantics kept, and the prereq graph usable by
keyboard and understandable without seeing the layout (e.g. a
list/outline view of the prerequisites and what a course unlocks). The
exact form is left to the builder, within the anti-goals above.

### Phase 3 — cross-review and integrate

- Claude reviews Codex's diff; Codex reviews Claude's (in its hc
  terminal, read-only). Review = "does this actually satisfy the cited
  criterion, and does it break anything".
- Claude merges Codex's branch into `a11y/wcag-21-aa` after review
  findings are addressed.
- Full `yarn build` + `yarn test` (all browsers) must pass.

### Phase 4 — regression checks and ACR

- Add `@axe-core/playwright` (dev dependency) and an e2e spec that scans
  every page in light + dark at desktop and phone widths, tagged
  `wcag2a, wcag2aa, wcag21a, wcag21aa`, failing on any violation. Plus
  targeted hand-written tests for fixes a scanner can't verify (e.g.
  chart alternatives present and in sync, graph keyboard paths).
- Re-audit after the fixes (Claude, with Codex spot-checking) and update
  `docs/accessibility/audit.md` with the final state.
- Write `docs/accessibility/acr.md`: VPAT 2.5 WCAG edition structure —
  product information, evaluation methods used, applicable standards,
  the Table 1 (Level A) and Table 2 (Level AA) criteria with the
  standard conformance levels (*Supports*, *Partially Supports*, *Does
  Not Support*, *Not Applicable*) and remarks, Table 3 (AAA) marked
  *Not Evaluated*, and legal disclaimer section. Every *Supports* is
  backed by the audit. Markdown in the repo is the source; exporting to
  Word/PDF later is out of scope.
- ACR header (Claude's call): the user is the reader, so product name
  "UH Course Search", version = the commit SHA evaluated, report date,
  and the vendor/contact left as a placeholder for the user to fill in.
  The disclaimer states it's a self-evaluation by AI agents, not a
  third-party audit.

## Deliverables

1. `docs/accessibility/audit.md` — merged findings, before and after.
2. Fixes on `a11y/wcag-21-aa`, opened as one PR for the user.
3. `web/e2e/axe.spec.ts` (+ additions to `accessibility.spec.ts`).
4. `docs/accessibility/acr.md` — the ACR.
5. A short note in the PR on how the two-agent setup went (what each
   found that the other missed, where coordination hurt).

## Left to the builder

- Port-collision fix vs. serialising e2e runs.
- The exact form of chart and graph text alternatives.
- Contrast fixes: which tokens to change, as long as the look stays
  recognisably the same.
- How many PR commits / how to slice them.
- Whether to use VoiceOver spot-checks in addition to the
  accessibility-tree checks.
