# WCAG 2.1 AA — Part 1: tooling and the two-agent audit

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Produce `docs/accessibility/audit.md` — a merged, evidence-backed WCAG 2.1 A+AA audit of the `web/` app from two independent auditors (Claude, Codex) — plus the tooling Parts 2–3 reuse, then stop for the user.

**Architecture:** This is Part 1 of the design's four phases. The fixes (Phase 2–3) and the regression spec + ACR (Phase 4) depend on what the audit finds, so they get their own plan, written from `audit.md` after the user has read it. Part 1 adds two small pieces of tooling (env-overridable e2e ports; a scripted axe sweep), sets up a local copy of production data, runs Codex in an `hc` terminal and Claude in this session as blind, parallel auditors against one shared local server, and merges their findings.

**Tech Stack:** Astro 6 SSR on wrangler dev, Playwright 1.60, `@axe-core/playwright`, Yarn 4 PnP, `hc` 0.1.23, `codex-cli` 0.173.0.

**Spec:** `docs/superpowers/specs/2026-12-10-wcag-21-aa-design.md`

## Global Constraints

- Target: WCAG **2.1** Level **A and AA** — the 50 criteria listed in Task 3. AAA and 2.2-only criteria are out of scope.
- Pages: `/`, `/analytics`, `/prereqs`, `/mcp`, plus the shared layout. Conditions: light + dark; 1280×800 and 320×640; 200% text zoom; 1.4.12 text spacing; keyboard only; accessibility tree.
- Manual audit data: a read-only snapshot of production `search.sqlite` + `analytics.sqlite` in `web/.data/` (git-ignored, never committed). Automated tests keep using the e2e fixtures.
- **Never** the live UH host, the production site or the production gateway. `web/.dev.vars` points at the production gateway with Access credentials; the audit server must override `DB_GATEWAY_URL`/`DB_GATEWAY_SECRET` and set `DYNAMIC_SYNC=0`, `SECTION_LAZY_FETCH=0`, `COURSE_TEXT_LAZY=0`.
- Read-only on production: the snapshot is copied from the nightly backup; nothing is written on the home server.
- Codex: own worktree, `workspace-write` + local network, `-a never`. No push, PR or merge. Code untouched during the audit (checked with `git status`).
- No fixes to product code in Part 1.
- Branch: `a11y/wcag-21-aa` (exists; the design is committed on it).

## Review Focus

1. **The audit server silently reads production.** If the `--var` overrides lose to `.dev.vars`, pages still load (from prod) and nothing looks wrong. Task 4 Step 4 pins it: stop the local gateway, the page must fail.
2. **A dynamic term triggers live Banner calls** if the lazy flags don't take effect. Task 4 audits only backfilled terms and Step 4 checks the dev log has no `[SIS]` line.
3. **Codex can't launch Chromium inside its macOS sandbox.** Its audit then degrades to code reading without saying so. Task 5 Step 3 is a smoke test that must show a page title from the server before the real brief is sent.
4. **Codex edits code during the audit.** Task 5 Step 6 checks `git status --porcelain` in its worktree is empty except its findings file.
5. **A finding without evidence makes it into `audit.md`.** Task 7's merge rule: every accepted single-agent finding has a reproduction recorded by Claude.

**Order:** Task 1 → Task 3 → Task 4 → Task 2 → Tasks 5 ∥ 6 → Task 7. (Task 2 is verified against Task 4's server; Task 6 needs Task 2.)

---

### Task 1: Env-overridable e2e ports + axe dependency

Parts 2–3 run `yarn test` in two worktrees at once; today the mock SIS (9999) and gateway (8788/8789) ports are fixed and reused across worktrees.

**Files:**
- Create: `web/e2e/ports.ts`
- Modify: `web/playwright.config.ts:12-23`, `web/e2e/gateway-down.spec.ts:8`, `web/e2e/ingest.spec.ts:29,262,798`, `web/e2e/course-facts.spec.ts:7`, `web/e2e/fragments-units.spec.ts:194`
- Modify: `web/package.json` (devDependency `@axe-core/playwright`)

**Interfaces:**
- Produces: `e2e/ports.ts` exports `MOCK_SIS_PORT: number` (env `E2E_MOCK_SIS_PORT`, default 9999), `GATEWAY_PORT: number` (`E2E_GATEWAY_PORT`, 8788), `GATEWAY_COUNTER_PORT: number` (`E2E_GATEWAY_COUNTER_PORT`, 8789), `APP_PORT: number` (`E2E_APP_PORT`, 4321), and `MOCK_ORIGIN = \`http://127.0.0.1:${MOCK_SIS_PORT}\``. Config and every spec import from here; no literal 9999/8788/8789 port remains in `e2e/` or the config (CRN/term literals like `"99999"` are not ports — leave them).

- [ ] **Step 1:** Create `e2e/ports.ts`; switch `playwright.config.ts` and the five spec sites above to it. Keep `E2E_MOCK_ORIGIN` working where it exists (it overrides `MOCK_ORIGIN`).
- [ ] **Step 2:** `yarn add -D @axe-core/playwright` (from `web/`).
- [ ] **Step 3: Verify default ports unchanged.** Run: `yarn build && yarn test --project=chromium e2e/gateway-down.spec.ts e2e/ingest.spec.ts e2e/accessibility.spec.ts` → all pass.
- [ ] **Step 4: Verify overrides.** Run: `E2E_APP_PORT=4331 E2E_MOCK_SIS_PORT=9919 E2E_GATEWAY_PORT=8798 E2E_GATEWAY_COUNTER_PORT=8799 yarn test --project=chromium e2e/gateway-down.spec.ts e2e/ingest.spec.ts` → pass, and `lsof -iTCP:9999 -sTCP:LISTEN` shows nothing during the run.
- [ ] **Step 5: Commit** `e2e: make mock/gateway ports env-overridable; add @axe-core/playwright`.

### Task 2: Scripted axe sweep

One command that scans every page state × theme × viewport, used now for the audit and again in Part 3 for the re-audit.

**Files:**
- Create: `web/scripts/a11y-sweep.ts`

**Interfaces:**
- Produces: `yarn tsx scripts/a11y-sweep.ts --base <url> --out <dir> [--term <code>] [--course <id>] [--campus <desc>]`. Writes `<out>/<scenario>__<light|dark>__<desktop|phone>.json` (raw axe `results`) and `<out>/summary.md` (one table row per violation: rule id, WCAG tags, impact, scenario, theme, viewport, node count, first target selector). Exits 0 even with violations (it's an audit tool, not a gate).
- Scenarios (each a named function `(page) => Promise<void>` that leaves the page in that state): `search-landing`, `search-results` (term + subject with results), `search-row-expanded`, `search-section-dialog`, `search-coverage-dialog`, `search-attributes-open`, `analytics`, `prereqs` (`--course`, default `ICS311`, `--campus` default `University of Hawaii at Manoa`), `mcp`.
- Theme via `browser.newContext({ colorScheme })`; viewports 1280×800 and 320×640. Tags: `wcag2a, wcag2aa, wcag21a, wcag21aa`.

- [ ] **Step 1:** Write the script. Scenario selectors reuse the roles/names `e2e/accessibility.spec.ts` already relies on (e.g. `getByRole("button", { name: /Details for/ })`, `getByRole("status")`).
- [ ] **Step 2: Verify** (needs Task 4's server — see Order). Run: `yarn tsx scripts/a11y-sweep.ts --base http://127.0.0.1:4400 --term $AUDIT_TERM --out /private/tmp/claude-501/s/002816366677/scratchpad/sweep-smoke` → 36 JSON files (9 scenarios × 2 themes × 2 viewports) and a `summary.md`; every scenario reached its state (the script throws, naming the scenario, if a locator times out).
- [ ] **Step 3: Commit** `scripts: add a11y-sweep (axe over every page state, theme and viewport)`.

### Task 3: Shared findings format

Both auditors write the same shape so the merge is mechanical.

**Files:**
- Create: `docs/accessibility/findings-template.md`

**Interfaces:**
- Produces: the template, with two sections:
  1. **Verdicts** — a table with all 50 criteria, columns `Criterion | Level | Verdict (pass/fail/N/A) | Finding IDs | Note`. Rows, in order:
     Level A: 1.1.1, 1.2.1, 1.2.2, 1.2.3, 1.3.1, 1.3.2, 1.3.3, 1.4.1, 1.4.2, 2.1.1, 2.1.2, 2.1.4, 2.2.1, 2.2.2, 2.3.1, 2.4.1, 2.4.2, 2.4.3, 2.4.4, 2.5.1, 2.5.2, 2.5.3, 2.5.4, 3.1.1, 3.2.1, 3.2.2, 3.3.1, 3.3.2, 4.1.1, 4.1.2.
     Level AA: 1.2.4, 1.2.5, 1.3.4, 1.3.5, 1.4.3, 1.4.4, 1.4.5, 1.4.10, 1.4.11, 1.4.12, 1.4.13, 2.4.5, 2.4.6, 2.4.7, 3.1.2, 3.2.3, 3.2.4, 3.3.3, 3.3.4, 4.1.3.
  2. **Findings** — one block per issue: `ID` (`C-nn` for Claude, `X-nn` for Codex), `Criterion`, `Page / component`, `file:line`, `Conditions` (theme/viewport/zoom/keyboard), `What fails`, `Evidence` (tool output or exact reproduction steps), `Severity` (`blocks` = a user can't complete a task / `degrades` / `minor`).

- [ ] **Step 1:** Write the template with the table pre-filled (verdict column blank).
- [ ] **Step 2: Commit** `docs: add shared WCAG findings template`.

### Task 4: Production snapshot + local audit server

No committed files. Produces a running server both auditors use.

**Interfaces:**
- Produces: the app at `http://127.0.0.1:4400` over the snapshot, local gateway at `127.0.0.1:8787`; an audit term code `AUDIT_TERM` (newest term with `last_synced_at` set) and a large prereq course for the graph scenario, both recorded in the scratchpad file `/private/tmp/claude-501/s/002816366677/scratchpad/audit-env.md`.

- [ ] **Step 1: Copy the snapshot.** Find the newest nightly backups: `ssh aeri@192.168.1.254 'docker exec uhcs-cron sh -c "ls -t /data/backups/search-*.sqlite | head -1; ls -t /data/backups/analytics-*.sqlite | head -1"'`. Stream each into `web/.data/` with `ssh … 'docker exec uhcs-cron cat <path>' > web/.data/search.sqlite` (and analytics). Expected: `search.sqlite` ≈ 2.2 GB; `git status` shows nothing new (`.data/` is ignored).
- [ ] **Step 2: Integrity + pick terms.** `node -e` with `node:sqlite` (read-only): `PRAGMA quick_check` → `ok` on both; select the newest term with `last_synced_at IS NOT NULL` and the course with the most `prereq_edge` rows in it. Write both to `audit-env.md`.
- [ ] **Step 3: Start the stack** (both `run_in_background`): `yarn dev:gateway` (reads `.data/`), then `yarn build && yarn wrangler dev --ip 127.0.0.1 --port 4400 --var DB_GATEWAY_URL:http://127.0.0.1:8787 --var DB_GATEWAY_SECRET:local-dev --var DYNAMIC_SYNC:0 --var SECTION_LAZY_FETCH:0 --var COURSE_TEXT_LAZY:0`.
- [ ] **Step 4: Prove it's local.** (a) `curl -s "http://127.0.0.1:4400/api/search?term=$AUDIT_TERM" | head -c 200` → JSON with sections. (b) Stop the gateway; repeat → 5xx. Restart the gateway. If (b) still returns data, the override lost to `.dev.vars`: stop and fix before going on. (c) After loading `/`, `/analytics`, `/prereqs`, the wrangler log has no `[SIS]` line.
- [ ] **Step 5:** Note in `audit-env.md`: base URL, term, prereq course, campus, and "do not restart without the `--var` flags".

### Task 5: Codex audit (in `hc`, parallel with Task 6)

**Interfaces:**
- Consumes: Task 3 template, Task 4 server + `audit-env.md`.
- Produces: `<codex-worktree>/audit-codex.md` in the template's shape.

- [ ] **Step 1: Worktree.** `git worktree add ../uhcs-codex-audit -b a11y/codex-audit a11y/wcag-21-aa`, then `yarn install` there (global cache; quick).
- [ ] **Step 2: Brief.** Write `../uhcs-codex-audit/AUDIT_BRIEF.md` (untracked) containing: the goal (independent WCAG 2.1 A+AA audit; you will not see the other auditor's results); scope and conditions from Global Constraints; the server URL, term, prereq course from `audit-env.md`; "use Playwright from this repo (`yarn node` / `yarn tsx` scripts you write under `/tmp`) to drive the pages; read the code under `web/src/` for what a scan can't see"; "do not modify tracked files; do not start or stop servers; do not contact any host but 127.0.0.1"; the deliverable `audit-codex.md` in the shape of `docs/accessibility/findings-template.md`, every finding with evidence; "say DONE when the file is complete".
- [ ] **Step 3: Launch + smoke test.** `hc run --bg --name codex --cwd ../uhcs-codex-audit codex -s workspace-write -a never -c sandbox_workspace_write.network_access=true "First, as a smoke test: with Playwright, open http://127.0.0.1:4400/ headless and print the page title. Then stop and wait."` → `hc wait codex`, `hc read codex` shows the app's title. If Chromium won't launch in the sandbox: stop and ask the user (the fix is a looser sandbox — their call).
- [ ] **Step 4: Send the brief.** `hc send codex "Read AUDIT_BRIEF.md and do it."` Tell the user they can `hc attach codex` (ctrl+\ to detach).
- [ ] **Step 5: Wait.** `hc wait codex --timeout 1800` in the background while doing Task 6; on wake, `hc read codex` — if it's blocked or asking, answer within the brief or relay to the user.
- [ ] **Step 6: Check.** `git -C ../uhcs-codex-audit status --porcelain` → only `?? AUDIT_BRIEF.md` and `?? audit-codex.md`. Every one of the 50 criteria has a verdict.

### Task 6: Claude audit (parallel with Task 5)

**Interfaces:**
- Consumes: Task 2 sweep, Task 3 template, Task 4 server.
- Produces: `/private/tmp/claude-501/s/002816366677/scratchpad/audit-claude.md` in the template's shape. Not shown to Codex.

- [ ] **Step 1: Automated.** `yarn tsx scripts/a11y-sweep.ts --base http://127.0.0.1:4400 --term $AUDIT_TERM --course $PREREQ_COURSE --out …/scratchpad/sweep-prod`. Each distinct violation → a finding with the summary row as evidence.
- [ ] **Step 2: Manual, per criterion, per page.** Keyboard walk-through of every control (2.1.1, 2.1.2, 2.4.3, 2.4.7, 2.1.4); accessibility tree snapshots (`page.accessibility`/`ariaSnapshot`) for names, roles, states (1.3.1, 4.1.2, 2.5.3, 2.4.6); live-region behaviour (4.1.3); 320 px + 200% zoom + 1.4.12 spacing CSS injection (1.4.4, 1.4.10, 1.4.12); non-text contrast of focus rings, borders, chart marks, heatmap cells in both themes (1.4.11, 1.4.3, 1.4.1); hover/focus content dismissable and persistent (1.4.13 — tooltips, chart tooltips); charts and graph alternatives (1.1.1, 1.3.1); page titles, `lang`, headings, skip link (2.4.2, 3.1.1, 2.4.1, 2.4.6); form labels, errors, autocomplete (3.3.1, 3.3.2, 1.3.5); consistency across pages (3.2.3, 3.2.4). Each criterion gets a verdict; each failure a finding with evidence.
- [ ] **Step 3:** Mark N/A criteria with the reason (e.g. 1.2.x — no audio/video).

### Task 7: Merge into `audit.md`, then stop

**Files:**
- Create: `docs/accessibility/audit.md`

- [ ] **Step 1: Match findings.** Pair Claude and Codex findings that describe the same failure (same criterion + same component). Paired → accepted, listed once with both IDs.
- [ ] **Step 2: Re-verify the rest.** Each single-agent finding: reproduce it on the audit server. Reproduced → accepted, with Claude's reproduction added to Evidence. Not reproduced → dropped, listed under "Dropped" with why.
- [ ] **Step 3: Reconcile verdicts.** Where the two verdicts for a criterion differ, the merged verdict follows the accepted findings (any accepted finding = fail); note the disagreement.
- [ ] **Step 4: Write `audit.md`.** Sections: Summary (counts by level and severity; the criteria that fail), Method (both auditors, data set, conditions, tools, commit SHA), Verdicts (all 50), Findings (accepted; each tagged `found by: Claude | Codex | both`), Dropped, Two-agent notes (overlap %, what each found that the other missed).
- [ ] **Step 5: Commit** `docs: WCAG 2.1 AA audit (pre-fix)` and keep Codex's raw file in the commit as `docs/accessibility/raw/audit-codex.md`, Claude's as `docs/accessibility/raw/audit-claude.md`.
- [ ] **Step 6: Stop.** Leave Codex's `hc` terminal running (Part 2 reuses it). Report to the user: the summary, the blocking findings, the dropped list. Wait for their read before writing Part 2.

---

**Part 2 (written after the stop, from `audit.md`):** split fixes — Codex on `src/components/analytics/*` + `src/components/prereq/*` in its worktree, Claude on the rest — each fix a task with an e2e test that fails first; cross-review; merge; full `yarn build && yarn test`.
**Part 3:** `web/e2e/axe.spec.ts` (fixtures; every page × theme × viewport; fails on any violation), re-audit with the sweep + manual pass, `docs/accessibility/acr.md` (VPAT 2.5 WCAG edition), PR with the two-agent note.
