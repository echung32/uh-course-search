# Class Location Maps Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Open a class's building in Google Maps or Apple Maps from the results table and the detail dialog.

**Architecture:** A script turns a hand-reviewed table (Banner building code → UH building) plus UH's public map server into a checked-in `buildings.json`. A pure helper turns a meeting into links; one React component renders them in both places. Nothing new runs per request.

**Tech Stack:** TypeScript, tsx, React 19, Radix Popover (already installed), Playwright.

**Spec:** `docs/superpowers/specs/2026-12-29-class-location-maps-design.md`

## Global Constraints

- No API key, DB change, new dependency, gateway call, or runtime call to UH's map server.
- Google: `https://www.google.com/maps/search/?api=1&query=<lat>,<lng>`
- Apple: `https://maps.apple.com/place?coordinate=<lat>,<lng>&name=<name>`
- A building with no confident match has no link and renders exactly as today.
- WCAG 2.1 AA: existing axe and a11y specs stay green.
- Commands run from `web/`.

## Review Focus

1. Clicking a map link (portaled, but still a React child of the row) must not expand the results row. → Task 3
2. Escape in the popover inside the detail dialog closes the popover only, not the dialog. → Task 3
3. `ONLINE`, `TBA`, `OFF/C`, null, and unknown codes give no link, including keys like `constructor` that exist on every JS object. → Task 2
4. Building names with apostrophes, `&` or ʻokina stay valid in the Apple URL. → Task 2
5. An L- or U-shaped building's centroid can fall outside it, putting the pin on a neighbor. → Task 1

---

### Task 1: Building table, generator and data

**Files:**
- Create: `web/scripts/building-map.ts`, `web/scripts/build-buildings.ts`, `web/src/lib/geo.ts`, `web/src/data/buildings.json` (generated)
- Modify: `web/package.json` (script `"buildings": "tsx scripts/build-buildings.ts"`), `web/playwright.config.ts` (add `**/map-links-units.spec.ts` to both `testIgnore` lists)
- Test: `web/e2e/map-links-units.spec.ts`

**Interfaces — Produces:**
- `buildings.json`: `Record<string, { name: string; lat: number; lng: number }>`, keys sorted, 6 decimals.
- `geo.ts`: `type Ring = [lng: number, lat: number][]`; `isInside(point: [number, number], rings: Ring[]): boolean` (even-odd rule); `interiorPoint(rings: Ring[]): [lng: number, lat: number]`.
- `building-map.ts`: `BUILDINGS: Record<string, { name: string } & ({ campus: Campus; prop: string } | { lat: number; lng: number; source: string })>`; `UNMAPPED: Record<string, string>` (code → reason).

- [ ] **Step 1: Failing tests** in `map-links-units.spec.ts`:
  - `interiorPoint` of a square is its center; of a U shape, `isInside(p, rings)` is true.
  - every `buildings.json` entry has a non-empty name, `18.9 ≤ lat ≤ 22.3`, `-160.3 ≤ lng ≤ -154.8`.
  - `Object.keys(buildings)` equals `Object.keys(BUILDINGS).sort()` (stale data fails), and no code is in both `BUILDINGS` and `UNMAPPED`.
- [ ] **Step 2:** `yarn test --project=chromium map-links-units` → FAIL (modules missing).
- [ ] **Step 3: `geo.ts`.** `interiorPoint`: area centroid of the largest ring; if `isInside` rejects it, the midpoint of the widest inside span on the horizontal line through the centroid.
- [ ] **Step 4: `building-map.ts`.** Seed from exact code/name matches, then review by hand. Resolve codes with several outlines explicitly (`HL` → Hamilton Library 1199, not Hale Laulima). Honolulu CC `BLDnn` → `88nn` only where UH's name for it agrees with what is taught there. A code meaning a whole campus (`MANONO`, `PAL`) pins that campus and is named as the campus. Off-campus sites carry a `source`. Town names, foreign sites and placeholders go in `UNMAPPED`.
- [ ] **Step 5: `build-buildings.ts`.** Fetch each campus layer (`outSR=4326`) in parallel; exit 1 when a listed `prop` is missing. With `SEARCH_DB_FILE` present, print mapped/total in-person meetings per campus for non-view-only terms, and exit 1 if a code with ≥ 10 meetings is in neither table. Write the JSON only on success.
- [ ] **Step 6:** `yarn buildings` → exits 0. Spot-check the 15 busiest Mānoa buildings and every hand-matched one with ≥ 20 meetings against a second source (OpenStreetMap); investigate any more than 100 m off.
- [ ] **Step 7:** rerun Step 2 → PASS. Commit.

### Task 2: Map links

**Files:** Create `web/src/lib/mapLinks.ts`. Test: `web/e2e/map-links-units.spec.ts`.

**Interfaces — Consumes:** `buildings.json`. **Produces:** `mapLinks(building: string | null): { name: string; google: string; apple: string } | null`.

- [ ] **Step 1: Failing tests:**
  - `mapLinks("BIL")` → Google and Apple URLs built from `buildings.BIL`, exactly as in Global Constraints; `" bil "` gives the same.
  - for every entry, `new URL(apple).searchParams.get("name") === name`.
  - `null`, `""`, `"ONLINE"`, `"TBA"`, `"OFF/C"`, `"ZZZ"`, `"constructor"` → `null`.
- [ ] **Step 2:** run → FAIL. **Step 3:** implement. **Step 4:** run → PASS. Commit.

### Task 3: Room links in the table and dialog

**Files:**
- Create: `web/src/components/LocationLink.tsx`
- Modify: `web/src/components/ScheduleCell.tsx` (room part), `web/src/components/SectionDialog.tsx` (Location value, both layouts), `web/e2e/axe.spec.ts`, `CLAUDE.md`
- Test: `web/e2e/map-links.spec.ts`

**Interfaces — Consumes:** `mapLinks`. **Produces:** `LocationLink({ building, label }: { building: string | null; label: string })` — plain `label` when `mapLinks` is null; otherwise a button (`aria-label` = `` `${label}: open in maps` ``, visible text exactly `label`, decorative `MapPin` icon) opening a popover with the building name and links "Open in Google Maps" / "Open in Apple Maps" (`target="_blank" rel="noopener noreferrer"`).

- [ ] **Step 1: Failing tests** (`/?term=202710&subject=ICS`; CRN 10005 meets in `POST 318A` and in `KELLER 101`, which is not a real code):
  - the `POST 318A` button opens both links with `mapLinks("POST")`'s hrefs, and the row stays collapsed (`aria-expanded="false"`) after opening the popover and after clicking a link.
  - `KELLER 101` and `ONLINE ASYNC` have no button.
  - in the dialog (`&view=10005`) the location opens the same links; Escape closes the popover and leaves the dialog open, a second Escape closes the dialog; repeat the opening at 320 px wide.
- [ ] **Step 2:** `yarn test --project=chromium map-links.spec` → FAIL.
- [ ] **Step 3:** implement; stop click propagation on both the trigger and the popover content.
- [ ] **Step 4:** add axe scenarios `map links open` (table) and `map links open in dialog`.
- [ ] **Step 5:** add a short CLAUDE.md paragraph: where the table lives, `yarn buildings`, and that unmatched codes intentionally have no link.
- [ ] **Step 6:** run the full suite (`yarn test`) → PASS; look at both places in light/dark and at phone width. Commit.
