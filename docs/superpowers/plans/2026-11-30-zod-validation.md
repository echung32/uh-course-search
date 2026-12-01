# Zod 4 Runtime Validation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Validate the external data that enters `web/` (Banner JSON, crseavail rows, MCP tool arguments, gateway request bodies) with Zod 4, one schema per boundary, so an upstream shape change fails loudly instead of corrupting the DB.

**Architecture:** Schemas live next to the boundary that uses them (`sis/schemas.ts`, `crseavail/schemas.ts`, `mcp/schemas.ts`, inline in `gateway/server.ts`), and one tiny shared helper formats a Zod error. Banner section rows are *checked*, but the original object is returned and stored, never Zod's output. MCP tools are built with a `defineTool` helper that derives both the advertised `inputSchema` and the argument parsing from one schema.

**Tech Stack:** TypeScript, Zod 4 (`zod@^4.3.6`), Astro 6 on the Cloudflare adapter, Node CLIs via `tsx`, Playwright for all tests (including Node-only `*-units.spec.ts`), Yarn 4 PnP.

**Spec:** `docs/superpowers/specs/2026-11-30-zod-validation-design.md`. Read it before starting; the decisions D1–D3 and "Calls made by the assistant" are binding.

## Global Constraints

- Work only in the worktree `/Users/ethan/Documents/github/uh-course-search/.claude/worktrees/zod-validation` (branch `worktree-zod-validation`). Run `yarn install` at the worktree root once before Task 1.
- `zod` is a direct dependency of `web/` at `^4.3.6`. Import from `"zod"`, never `astro/zod`.
- **Never store or return Zod's parsed output for a Banner section.** `diff.ts:classifyForWrite` compares `JSON.stringify(incoming)` to the stored `raw_json` byte-for-byte.
- Failure semantics:
  - Banner shape errors throw. Callers' existing retry and error paths are unchanged.
  - crseavail shape errors are `CrseavailError("shape", …)`.
  - MCP argument errors are `McpInvalidInput`, which surfaces as -32602.
  - Gateway body errors return HTTP 400.
- Zod must not be imported by any file under `src/components/` (client islands).
- Every new `*-units.spec.ts` file must be added to both the `firefox` and `webkit` `testIgnore` arrays in `web/playwright.config.ts` (unit specs run on chromium only).
- Typecheck = `yarn build` (run from `web/`). There is no `astro check`.
- Keep `sis/client.ts` diffs minimal (one call per JSON site): another session has uncommitted edits to that file on master.
- Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. Banner returns `"data": null` for a zero-result search. Expect `searchCourses` to return `data: []` (a zero-row page), not a `TypeError` in `fetchAllSections` (it reads `res.data.length`). Pinned in Task 1.
2. A Banner `data` array containing a non-object (`null`, a string). Expect a `BannerShapeError` naming the row index, not a crash reading `.courseReferenceNumber`. Pinned in Task 1.
3. A Banner section with unknown keys nested inside `faculty[]`/`meetingsFaculty[].meetingTime`. Expect it to be accepted and returned unchanged. Pinned in Task 1.
4. An MCP `tools/call` whose `arguments` is omitted, or is not an object (e.g. an array). Expect omitted → `{}` → required-arg error -32602 (and `list_terms` still works); a non-object → -32602, never a 500 or an `isError` "temporarily unavailable". Pinned in Task 4.
5. A gateway statement with `"params": null`. Today that's a 400; it must stay a 400, not be treated as "no params". Pinned in Task 5.

---

### Task 1: Banner schemas + shared error formatter, wired into `sis/client.ts`

**Files:**
- Modify: `web/package.json` (add `"zod": "^4.3.6"` to `dependencies`, via `yarn add zod@^4.3.6` from `web/`)
- Create: `web/src/lib/validation.ts`
- Create: `web/src/lib/sis/schemas.ts`
- Modify: `web/src/lib/sis/client.ts` (`getTerms` ~L208, `getSubjects` ~L241, `getFilterOptions` ~L332, `searchCourses` ~L587)
- Test: `web/e2e/sis-schemas-units.spec.ts` (new; register in `playwright.config.ts` testIgnore for firefox/webkit)

**Interfaces:**
- Produces (`web/src/lib/validation.ts`):
  - `formatZodIssue(error: z.ZodError): string` → the first issue as `"<dot.path>: <message>"`, or just `"<message>"` when the path is empty. Array indices appear as path segments, e.g. `meetingsFaculty.0.meetingTime.monday: Invalid input: expected boolean, received string`.
- Produces (`web/src/lib/sis/schemas.ts`):
  - `class BannerShapeError extends Error` (`name = "BannerShapeError"`)
  - `checkSearchResults(json: unknown): SearchResultsResponse`. It checks the envelope (`totalCount: number`, `data: array | null`), then checks each row against the section schema. It returns `{ ...json, data }`, where `data` is the **original row objects** (`[]` when `data` was null). It throws `BannerShapeError` with the message `searchResults data[<i>] (CRN <crn|?>): <formatZodIssue>`, or `searchResults: <formatZodIssue>` for an envelope failure.
  - `checkCodeList(json: unknown, label: string): AutocompleteItem[]`: `z.array(z.object({ code: z.string(), description: z.string() }))`. It returns the parsed `{code, description}` items and throws `BannerShapeError` with the message `<label>: <formatZodIssue>`.
  - The section schema itself is `bannerSectionSchema` (exported for Task 2). Use `z.looseObject` at every level. Its fields are spec D1's list.
    - Fields that are non-null in `CourseSection` (`sis/types.ts`) are required, with their type.
    - Fields that are `| null` there use `.nullish()`.
    - Faculty `bannerId`/`primaryIndicator`/`category` and all `meetingTime` fields (day booleans included) use `.nullish()`, because the mappers tolerate their absence.
    - `faculty`, `meetingsFaculty` and `sectionAttributes` are required arrays.
  - Before writing it, re-derive the field list by grepping `src/lib/db/mappers.ts` and `src/lib/ingest/diff.ts`.

- [ ] **Step 1: Write the failing tests** in `e2e/sis-schemas-units.spec.ts`. The fixture is the first `searchResults` call in `../../discovery/intercepted_calls.json`: find the entry whose `url` contains `searchResults/searchResults`, then `JSON.parse(entry.response_body)`.
  - `checkSearchResults returns the original row objects`: `res.data[i]` is the same object as `fixture.data[i]` (`toBe`) for every `i`, and `JSON.stringify(res.data)` equals `JSON.stringify(fixture.data)`.
  - `checkSearchResults keeps unknown keys`: `Object.keys(res.data[0])` includes `crossList`, `instructionalMethod` and `courseDisplay`.
  - `checkSearchResults accepts unknown nested keys` (Review Focus 3): add `{ extra: 1 }` keys inside `faculty[0]` (if present) and `meetingsFaculty[0].meetingTime` → no throw.
  - `checkSearchResults treats data:null as an empty page` (Review Focus 1): `{ success: true, totalCount: 0, data: null, … }` → `res.data` equals `[]`.
  - `checkSearchResults names the bad row`: a deep copy with `data[1].enrollment = "5"` throws a `BannerShapeError` whose message contains `data[1]`, the row's CRN and `enrollment`.
  - `checkSearchResults rejects a non-object row` (Review Focus 2): `data: [null]` throws a `BannerShapeError` containing `data[0]`.
  - `checkSearchResults rejects a missing data array`: `{ totalCount: 1 }` throws `BannerShapeError`.
  - `checkCodeList parses code/description and rejects bad rows`: `[{code:"ICS",description:"Info & Comp Sci",x:1}]` → `[{code:"ICS",description:"Info & Comp Sci"}]`; `[{code: 1}]` throws a `BannerShapeError` whose message starts with the label.
  - `formatZodIssue includes the path`: `z.object({a: z.array(z.number())}).safeParse({a:[1,"x"]})` → message starts with `a.1: `.

- [ ] **Step 2: Run the tests and confirm they fail.**
  Run: `yarn test --project=chromium e2e/sis-schemas-units.spec.ts` (from `web/`)
  Expected: FAIL with module-not-found for `src/lib/sis/schemas` / `src/lib/validation`.

- [ ] **Step 3: Add the dependency** (`yarn add zod@^4.3.6` in `web/`), then implement `validation.ts` and `sis/schemas.ts` per the Interfaces block.

- [ ] **Step 4: Wire `client.ts`.**
  - `getTerms`, `getSubjects` and `getFilterOptions` return `checkCodeList(await res.json(), "<functionName>")`. Keep any existing post-mapping the function does.
  - `searchCourses` returns `checkSearchResults(await res.json())`.
  - No other changes to `client.ts`.

- [ ] **Step 5: Run the tests and confirm they pass.**
  Run: `yarn test --project=chromium e2e/sis-schemas-units.spec.ts e2e/ingest.spec.ts`
  Expected: all PASS. `ingest.spec.ts` proves the mock SIS sections satisfy the schema. If it fails on a mock field, the mock is wrong only if real Banner (the fixture) disagrees with it; otherwise loosen the schema.

- [ ] **Step 6: Commit.**
  ```bash
  # from the worktree root
  git add web/package.json yarn.lock .pnp.cjs web/src/lib/validation.ts web/src/lib/sis/schemas.ts web/src/lib/sis/client.ts web/e2e/sis-schemas-units.spec.ts web/playwright.config.ts
  git commit -m "feat(sis): validate Banner JSON responses with Zod"
  ```
  Run `git status` first. Yarn may touch other PnP files (`.yarn/cache`, `.pnp.loader.mjs`), and they belong in the commit too.

---

### Task 2: Production acceptance gate for the Banner section schema

**Files:**
- Create: `web/scripts/dump-raw-json.mjs`. Dependency-free; runs *inside* the prod container.
- Create: `web/scripts/check-raw-json.ts`. Runs locally via `tsx`.
- Modify (only if the gate finds failures): `web/src/lib/sis/schemas.ts`, and possibly `web/src/lib/ingest/diff.ts`.

**Interfaces:**
- Consumes: `bannerSectionSchema` and `formatZodIssue` from Task 1.
- `dump-raw-json.mjs`:
  - Opens `/data/db/search.sqlite` with `new DatabaseSync(path, { readOnly: true })` (from `node:sqlite`).
  - Iterates `SELECT term, crn, raw_json FROM course_section ORDER BY term` with `.iterate()`, so the whole table is never held in memory.
  - Writes one NDJSON line per row to stdout: `{"term":…,"crn":…,"raw":<raw_json string>}`.
  - Before writing it, check the column names against `web/migrations/0001*.sql`.
- `check-raw-json.ts`:
  - Reads NDJSON from stdin line by line and runs `bannerSectionSchema.safeParse(JSON.parse(raw))` on each row.
  - Prints a per-term `term checked failed` table, plus the first 20 failures as `term crn <formatZodIssue>`.
  - Exits 1 if any row failed, else 0.

- [ ] **Step 1: Write both scripts.**

- [ ] **Step 2: Smoke-test locally against the e2e fixture DB.**
  `dump-raw-json.mjs` takes an optional DB path as `process.argv[2]`, defaulting to `/data/db/search.sqlite`.
  Run (from `web/`): `node scripts/dump-raw-json.mjs .e2e-data/search.sqlite | yarn tsx scripts/check-raw-json.ts`
  Expected: exit 0, with a per-term table. (`.e2e-data` exists after any `yarn test` run.)

- [ ] **Step 3: Run the gate against production** (read-only; this is ssh to the user's home server, which the user has pre-authorized for read-only queries):
  ```bash
  ssh aeri@192.168.1.254 'docker exec -i uhcs-cron node --input-type=module -' < scripts/dump-raw-json.mjs | yarn tsx scripts/check-raw-json.ts
  ```
  Expected: exit 0, 0 failed, every term listed.

- [ ] **Step 4: If anything failed**, loosen the field it names in `bannerSectionSchema` (to `.nullish()`, or widen the type) and re-run Step 3 until 0 failures. Fix the schema, never the data.
  - If an array (`faculty`/`meetingsFaculty`/`sectionAttributes`) is ever null or missing, allow `.nullable()`/`.optional()` for it.
  - In that case also add `?? []` at every unguarded `.map`/iteration of that array in `web/src/lib/ingest/diff.ts`, and add a case to `sis-schemas-units.spec.ts` that a row with that array null is accepted.
  - Re-run `yarn test --project=chromium e2e/sis-schemas-units.spec.ts`.

- [ ] **Step 5: Record the result.** Paste the per-term totals (rows checked, 0 failed) into the commit message body.
  ```bash
  git add web/scripts/dump-raw-json.mjs web/scripts/check-raw-json.ts web/src/lib/sis/schemas.ts web/src/lib/ingest/diff.ts web/e2e/sis-schemas-units.spec.ts
  git commit -m "test(sis): production raw_json acceptance gate for the Banner section schema"
  ```

---

### Task 3: crseavail schemas replace the hand-rolled validator

**Files:**
- Create: `web/src/lib/crseavail/schemas.ts`
- Modify: `web/src/lib/crseavail/client.ts` (delete `Kind`, `Spec`, `okKind`, `validate`; the five `ca*` fetchers use the schemas)
- Modify: `web/src/lib/crseavail/types.ts` (the five `Ca*Row` interfaces become re-exports of `z.infer` types from `schemas.ts`; `CaUnit` stays a plain interface)
- Test: `web/e2e/crseavail-units.spec.ts` (extend)

**Interfaces:**
- Consumes: `formatZodIssue` from Task 1.
- Produces (`crseavail/schemas.ts`): `caSubjectRows`, `caCrossListRows`, `caCourseRows`, `caCourseDescRows`, `caGradingRows`. Each is `z.array(z.object({...}))`; parsed output may be returned, since rows are mapped and not stored raw.
  - Field types map from today's specs: `"string"` → `z.string()`, `"number"` → `z.number()`, and both `"nullable-*"` kinds → `.nullish()`.
  - Fields in today's *optional* spec are `.nullish()` too, but a present value of the wrong type is rejected. That already matches `.nullish()`.
- Produces (`crseavail/client.ts`), internal: `parseRows<T>(path: string, schema: z.ZodType<T[]>, body: unknown): T[]`. On failure it throws `new CrseavailError("shape", `${path}: ${formatZodIssue(err)}`)`.
- The exported fetcher signatures (`caSubjects`, `caCrossList`, `caCourses`, `caCourseDesc`, `caCourseGrading`) and their return types are unchanged.

- [ ] **Step 1: Add the failing test** to `crseavail-units.spec.ts`. Add a server mode `fail-badtype` that returns `[{"ssbsectCrn1":"1","crseNumb":"101","subjCode":"ICS","creditHrHigh":"3"}]` for `/courses`. Then assert:
  - `caCourses` against `${base}/fail-badtype` rejects with `err.reason === "shape"`
  - and `err.message` contains `creditHrHigh`.

  Follow the existing `fail-*` pattern in that file for pointing the base URL at a mode.

- [ ] **Step 2: Run the tests and confirm the new one fails.**
  Run: `yarn test --project=chromium e2e/crseavail-units.spec.ts`
  Expected: the new test FAILS on the message assertion (today's message is `bad "creditHrHigh"` from `validate`, so if it already passes, keep it as a regression guard and continue). All existing tests PASS.

- [ ] **Step 3: Implement `schemas.ts`, `parseRows`, and the `types.ts` re-exports. Delete the old validator.**

- [ ] **Step 4: Run the tests and confirm they pass.**
  Run: `yarn test --project=chromium e2e/crseavail-units.spec.ts e2e/course-facts.spec.ts`
  Expected: all PASS. The existing `empty-row`, `nulls-omitted`, `no-crse` and sample cases still behave as before.

- [ ] **Step 5: Commit.**
  ```bash
  git add web/src/lib/crseavail web/e2e/crseavail-units.spec.ts
  git commit -m "refactor(crseavail): replace hand-rolled row validation with Zod schemas"
  ```

---

### Task 4: MCP tools defined from Zod schemas (reject wrong types, clamp ranges)

**Files:**
- Create: `web/src/lib/mcp/schemas.ts`
- Modify: `web/src/lib/mcp/tools.ts` (each `TOOLS` entry is built with `defineTool`; delete `reqStr`/`optStr`; handlers take typed args)
- Modify: `web/src/lib/mcp/limits.ts`: `clampMcpPage` now takes already-typed values, `clampMcpPage(offset: number | undefined, size: number | undefined)`. It keeps today's rules: size absent or < 1 → 20, size > 50 → 50, offset absent → 0. Range checking for the offset moves into the schema.
- Test: `web/e2e/mcp-units.spec.ts` (extend), `web/e2e/mcp.spec.ts` (extend)

**Interfaces:**
- Consumes: `formatZodIssue` from Task 1.
- Produces (`mcp/schemas.ts`):
  - `defineTool<S extends z.ZodType>(def: { name: string; description: string; schema: S; run(args: z.output<S>): Promise<McpToolResult> }): McpTool`.
    - `inputSchema` = `toolInputSchema(def.schema)`.
    - `handler(raw)` parses `raw` with `def.schema`. On failure it throws `new McpInvalidInput(formatZodIssue(err))`; on success it calls `run`.
    - The `McpTool` interface in `mcp/types.ts` and the dispatcher in `rpc.ts` are unchanged.
  - `toolInputSchema(schema: z.ZodType): Record<string, unknown>` = `z.toJSONSchema(schema, { io: "input" })` with the top-level `$schema` key removed.
  - Building blocks:
    - `reqString`: trimmed, min length 1, with error text `is required and must be a non-empty string`.
    - `optString`: a string, trimmed, `""` → `undefined`, optional.
- Per-tool schemas: `z.strictObject` (so unknown keys are rejected), with exactly the properties, descriptions, enums and `required` lists of today's hand-written `inputSchema`s in `tools.ts:160-288`.
  - `pageOffset`: `z.number().int().min(0).max(200)`, optional. The `max` error text is today's message from `clampMcpPage`: `pageOffset exceeds the maximum of 200. Narrow your search with filters (subject, courseNumber, campus) instead of paging deeper.`
  - `pageMaxSize`: `z.number().int().optional().meta({ minimum: 1, maximum: 50, description: … })`. It is not range-checked, so out-of-range values are clamped by `clampMcpPage`.
  - `depth`: `z.number().int().optional().meta({ minimum: 1, maximum: 8, description: … })`. The handler clamps it to [1, 8], absent → 3.
  - `attribute`: `z.array(z.string()).optional()`. The handler trims, upper-cases, drops empty entries and keeps the first 20.
  - `kind`: `z.enum(FILTER_KINDS)`. `direction`: `z.enum(["prereqs","unlocks","both"])`, optional (handler default `prereqs`). `sortDirection`: `z.enum(["asc","desc"])`, optional.
  - `subject` is upper-cased by the handler (as today).
  - If `.meta()` keys don't appear in the generated JSON Schema, use `toJSONSchema`'s `override` option instead. The Step 1 test is the arbiter.

- [ ] **Step 1: Write the failing unit tests** in `mcp-units.spec.ts`. Call `TOOLS.find(t => t.name === …)!.handler(args)` directly, but only with args that must be rejected: rejection happens before `run`, which would hit the DB. To check successful parsing, call the exported per-tool schema's `.parse()` instead.
  - `search_sections rejects openOnly:"true"`: rejects with an `McpInvalidInput` whose message contains `openOnly`.
  - `search_sections rejects attribute as a string`: `attribute: "WI"` → `McpInvalidInput` mentioning `attribute`.
  - `search_sections rejects pageMaxSize:"20"`: `McpInvalidInput`.
  - `search_sections rejects an unknown key`: `{ term: "202710", attributes: ["WI"] }` → `McpInvalidInput` mentioning `attributes`.
  - `list_filters rejects an unknown kind` and `get_prereq_graph rejects direction:"sideways"` and `depth: 3.5`: each → `McpInvalidInput`.
  - `clampMcpPage clamps`:
    - `clampMcpPage(undefined, 0)` → `{ pageOffset: 0, pageMaxSize: 20 }`
    - `clampMcpPage(0, 9999).pageMaxSize` → `50`
    - `clampMcpPage(0, undefined).pageMaxSize` → `20`

    Replace the existing tests that pass non-number values, or that expect `clampMcpPage` to throw on the offset. Those rules now live in the schema. Pin them instead with: `search_sections rejects pageOffset 201 with the narrow-your-search message` and `rejects pageOffset -1`.
  - `optional empty strings are absent`: parsing the `search_sections` schema with `{ term: " 202710 ", subject: "  " }` gives `term === "202710"` and `subject === undefined`.
  - `generated inputSchemas keep today's contract`: for every tool, `inputSchema.type === "object"` and `additionalProperties === false`.
    - `required` (sorted) equals: list_terms none/empty; list_filters `["kind","term"]`; search_sections `["term"]`; get_course `["campus","courseNumber","subject","term"]`; get_section `["crn","term"]`; get_instructor `["bannerId"]`; get_prereq_graph `["campus","course"]`.
    - search_sections `properties.pageOffset.maximum === 200`, `properties.pageMaxSize.maximum === 50`, and `properties.sortDirection.enum` equals `["asc","desc"]`.
    - get_prereq_graph `properties.depth.minimum === 1`, `properties.depth.maximum === 8`.
    - list_filters `properties.kind.enum` equals `[...FILTER_KINDS]`.
- Add to `mcp.spec.ts` (Review Focus 4), over HTTP like the existing -32602 tests:
  - `tools/call search_sections with arguments omitted → -32602`
  - `tools/call search_sections with arguments: [] → -32602`
  - `tools/call list_terms with arguments omitted → a result, not an error`
  - the existing over-cap `pageOffset` and missing-`term` tests still pass.

- [ ] **Step 2: Run the tests and confirm they fail.**
  Run: `yarn test --project=chromium e2e/mcp-units.spec.ts e2e/mcp.spec.ts`
  Expected: the new tests FAIL (the forgiving behavior today, or `mcp/schemas` not found).

- [ ] **Step 3: Implement `mcp/schemas.ts`, rewrite the `TOOLS` entries with `defineTool`, and update `clampMcpPage`.**

- [ ] **Step 4: Run the tests and confirm they pass.**
  Run: `yarn test --project=chromium e2e/mcp-units.spec.ts e2e/mcp.spec.ts`
  Expected: all PASS.

- [ ] **Step 5: Commit.**
  ```bash
  git add web/src/lib/mcp web/e2e/mcp-units.spec.ts web/e2e/mcp.spec.ts
  git commit -m "feat(mcp): derive tool inputSchemas and arg parsing from Zod; reject wrong types, clamp ranges"
  ```

---

### Task 5: Gateway request body validated with Zod

**Files:**
- Modify: `web/gateway/server.ts` (`parseRequest`, ~L71–92)
- Test: `web/e2e/gateway-units.spec.ts` (extend)

**Interfaces:**
- Consumes: `formatZodIssue` from Task 1 (import `../src/lib/validation`).
- `parseRequest(raw: string): { db: GatewayDbName; statements: Statement[]; batch: boolean }` keeps its signature.
  - The `JSON.parse` + "body is not valid JSON" 400 stays as it is.
  - The body schema is: `db: z.enum(["search","analytics"])`; `statements: z.array(z.object({ sql: z.string(), params: z.array(z.unknown()).optional() }))`; `batch: z.unknown()`.
  - Output: `batch === true`, and `params ?? []`.
  - Failure → `HttpError(400, formatZodIssue(err))`.

- [ ] **Step 1: Write the failing tests** in `gateway-units.spec.ts`. Each POSTs to `/v1/query` with the valid bearer secret and asserts the status is `400` with a JSON `error` containing the named path:
  - `db: "other"` → error contains `db`
  - `statements: {}` → error contains `statements`
  - `statements: [{ sql: 1 }]` → error contains `statements.0.sql`
  - `statements: [{ sql: "SELECT 1", params: "x" }]` → error contains `statements.0.params`
  - `statements: [{ sql: "SELECT 1", params: null }]` → 400 (Review Focus 5)
  - `batch: "yes"` with valid statements → 200, run as non-batch (unchanged leniency).

  Reuse the file's `startGateway()` fixture.

- [ ] **Step 2: Run the tests and confirm they fail.**
  Run: `yarn test --project=chromium e2e/gateway-units.spec.ts`
  Expected: the path-content assertions FAIL (today's messages say e.g. `statements[0].sql must be a string`); the status-only ones may already pass.

- [ ] **Step 3: Implement the schema in `parseRequest`.**

- [ ] **Step 4: Run the tests and confirm they pass.**
  Run: `yarn test --project=chromium e2e/gateway-units.spec.ts e2e/gateway-down.spec.ts`
  Expected: all PASS.

- [ ] **Step 5: Commit.**
  ```bash
  git add web/gateway/server.ts web/e2e/gateway-units.spec.ts
  git commit -m "refactor(gateway): validate the query body with Zod"
  ```

---

### Task 6: Whole-branch verification, bundle size, docs

**Files:**
- Modify: `CLAUDE.md` (root). Add one sentence each where the boundaries are described:
  - `sis/client.ts`: Banner JSON is checked by `sis/schemas.ts`, and section rows are checked but the original object is stored.
  - `crseavail/`: "validated client" is now via `crseavail/schemas.ts`.
  - MCP: tools are built with `defineTool` from Zod schemas.
  - The gateway body is Zod-checked.
  - Also mention `scripts/check-raw-json.ts` + `dump-raw-json.mjs` as the gate to re-run whenever the Banner section schema is tightened.

- [ ] **Step 1: Measure the Worker bundle before and after.**
  - Before: `git stash` is forbidden here (the stash stack is shared). Instead run `git worktree add /private/tmp/claude-501/-Users-ethan-Documents-github-uh-course-search/6fe23b22-ad10-412f-b488-f67932153d4c/scratchpad/zod-base 41b86ef` from the worktree root, then in its `web/` run `yarn install && yarn build && yarn wrangler deploy --dry-run --outdir /private/tmp/claude-501/-Users-ethan-Documents-github-uh-course-search/6fe23b22-ad10-412f-b488-f67932153d4c/scratchpad/zod-base-out`, and note `Total Upload: … / gzip: …`.
  - After: in this worktree's `web/`, run `yarn build && yarn wrangler deploy --dry-run --outdir /private/tmp/claude-501/-Users-ethan-Documents-github-uh-course-search/6fe23b22-ad10-412f-b488-f67932153d4c/scratchpad/zod-after-out`, and note the same line.
  - Then remove the base worktree with `git worktree remove --force /private/tmp/claude-501/-Users-ethan-Documents-github-uh-course-search/6fe23b22-ad10-412f-b488-f67932153d4c/scratchpad/zod-base`.
  - Expected: the gzip delta is modest (tens of KiB) and the total is well under 3 MiB. If the delta exceeds ~150 KiB gzip, report it and stop. Switching to `zod/mini` is a user decision.

- [ ] **Step 2: Confirm Zod stays out of client islands.**
  Run: `grep -rln "from \"zod\"" src/components || echo none`
  Expected: `none`.

- [ ] **Step 3: Run the full build and test suite.**
  Run: `yarn build && yarn test`
  Expected: build succeeds; all projects pass.

- [ ] **Step 4: Update `CLAUDE.md` and commit.**
  ```bash
  git add CLAUDE.md
  git commit -m "docs: note Zod validation at the data boundaries"
  ```
  Include the before/after bundle sizes in the commit body.
