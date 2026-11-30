# Zod 4 runtime validation at the data boundaries — design

Date: 2026-11-30 · Branch: `worktree-zod-validation` (based on `41b86ef`)

## Intent

Data from outside the app is currently trusted via unchecked casts or hand-rolled checks:

- **Banner JSON** in `web/src/lib/sis/client.ts` is cast without checking (`res.json() as Promise<SearchResultsResponse>` in `searchCourses`; `as Array<{code, description}>` in `getTerms`, `getSubjects`, `getFilterOptions`). If Banner changes shape, bad rows flow silently into `course_section` and its child tables.
- **crseavail** has a hand-rolled `validate()` + `Kind` spec in `crseavail/client.ts` that duplicates the interfaces in `crseavail/types.ts` (two sources of truth that can drift).
- **MCP tools** (`web/src/lib/mcp/tools.ts`) declare a hand-written JSON Schema `inputSchema` per tool, then re-check arguments separately with `reqStr`/`optStr`/`typeof` (again two sources of truth).
- **Gateway** `parseRequest` (`web/gateway/server.ts`) hand-checks the request body.

Goal: adopt **Zod 4** so each boundary has one schema that both checks the data and (where we own the shape) supplies the TypeScript type, and so an upstream shape change fails loudly at the boundary instead of corrupting the DB.

Effect TS was considered and rejected (too invasive for the gain); Valibot was considered and rejected in favor of Zod 4, which is already in the dependency tree via Astro 6.4.4 (`zod@^4.3.6`) and has built-in `z.toJSONSchema` for the MCP `inputSchema`s.

## Goals

1. Validate Banner `searchResults` responses and the Banner `{code, description}` lists (`getTerms`, `getSubjects`, `getFilterOptions`).
2. Replace crseavail's hand-rolled validation with Zod schemas, inferring the `Ca*Row` types from them.
3. Make each MCP tool's Zod schema the single source for both its advertised `inputSchema` and its argument parsing, with the agreed strictness rules (below).
4. Validate the gateway request body with Zod.

## Non-goals

- API route query params (`src/pages/api/*`): unchanged this round.
- `getContactCard`: it has no callers; leave it alone.
- Validating stored `raw_json` on the read path (`mappers.ts`): it's our own data, and per-row cost on the hot path buys nothing.
- HTML-fragment endpoints and their parsers (`sis/parse/`).
- Any UI change. Zod must not end up in client-side island bundles.

## Anti-goals (a failure even if it "works")

- **Changing the stored `raw_json` bytes of Banner sections.** The delta sync (`ingest/diff.ts:classifyForWrite`) decides "unchanged" by `JSON.stringify(incoming) === stored raw_json`. If parsed Zod output (which drops unknown keys with `z.object`, and may rebuild objects with a different key order even with `z.looseObject`) is what gets stored, every section in every term would look changed: a mass rewrite plus "structural" churn that triggers detail re-fetches. **Banner section rows are validated, but the original parsed-JSON object is what is returned and stored.** Never the Zod output.
- Making the Banner schema so complete that a harmless Banner addition or a nullable field breaks the daily sync.
- MCP behavior changes beyond the rules agreed below.

## Decisions (made with the user)

### D1. Banner: check only what we read (option "B")

The principle governs: the section schema type-checks **every field the write path reads**, meaning `diff.ts` (`classifyForWrite`/`structuralFingerprint`) and the row mappers in `db/mappers.ts` (section row, `section_faculty`, `section_meeting`, `section_attribute`). Unknown keys are allowed (`z.looseObject`). As of `41b86ef` that set is:

- section: `courseReferenceNumber`, `term`, `subject`, `subjectDescription`, `courseNumber`, `sequenceNumber`, `subjectCourse`, `courseTitle`, `campusDescription`, `scheduleTypeDescription`, `partOfTerm`, `creditHours`, `creditHourLow`, `creditHourHigh`, `maximumEnrollment`, `enrollment`, `seatsAvailable`, `waitCapacity`, `waitCount`, `waitAvailable`, `openSection`, `linkIdentifier`, `isSectionLinked`
- `faculty[]`: `bannerId`, `displayName`, `emailAddress`, `primaryIndicator`, `category`
- `meetingsFaculty[].meetingTime`: `beginTime`, `endTime`, `startDate`, `endDate`, `building`, `buildingDescription`, `room`, `campus`, `meetingType`, `meetingTypeDescription`, and the seven day booleans
- `sectionAttributes[]`: `code`, `description`

The builder re-derives this list from the code at implementation time (grep both files) rather than trusting it blindly. Fields read only by the UI/read path are not checked.

**Nullability is deliberately permissive where the mappers already tolerate absence.** For example, `f.bannerId` missing → the row is skipped, `a.description ?? null`, and `bool()` on the day flags. A check should reject wrong *types* (a string where a number belongs, an object where an array belongs), not an absent optional value the code already handles. The starting point is the `CourseSection` interface in `sis/types.ts`, loosened to match the mappers' tolerance. It is then **confirmed against production data** (see Verification): it must accept every `raw_json` row already stored, across all terms, including old view-only terms.

The three arrays (`faculty`, `meetingsFaculty`, `sectionAttributes`) are **required arrays**, because `diff.ts` calls `.map` on them without a guard. If the production gate shows stored rows where one is null or missing, allow null in the schema and add the matching `?? []` guard in `diff.ts` (assistant's call).

The response envelope check is `totalCount: number` and `data: array`. Every row of `data` is checked against the section schema.

On failure: throw. The resulting behavior is unchanged from today's error paths. In `syncTerm` the subject retries (`SUBJECT_MAX_ATTEMPTS`) and then the run is marked `partial`. `pageCache` and `crnLazy` take their existing error paths. The error message must say which row (index + CRN if present) and which field path failed, so the log line is actionable.

`getTerms`/`getSubjects`/`getFilterOptions`: `z.array(z.looseObject({ code: z.string(), description: z.string() }))`. These results are mapped, not stored raw, so using parsed output is fine.

### D2. MCP: reject wrong types, keep clamping ranges (option "C")

- **Rejected with JSON-RPC -32602** (via `McpInvalidInput`, message names the field):
  - a missing required arg, or an empty/whitespace required string (as today)
  - an arg of the wrong JSON type, e.g. `openOnly: "true"`, `attribute: "WI"`, `pageMaxSize: "20"`, or a non-integer where an integer is declared. These are silently ignored or defaulted today.
  - `pageOffset < 0` or `> 200` (as today)
- **Clamped, not rejected** (exactly as `clampMcpPage` does today): `pageMaxSize` absent or < 1 → 20, > 50 → 50; `get_prereq_graph` `depth` to [1, 8] (absent → 3); `attribute` list truncated to 20 entries.
- Optional strings that are empty or whitespace-only are treated as absent (as today). Strings are trimmed; `subject` and `attribute` entries are upper-cased (as today).
- `inputSchema` for every tool is generated from its Zod schema with `z.toJSONSchema`. It must still convey the limits agents rely on today (`pageOffset` max 200, `pageMaxSize` max 50, `depth` 1–8, the `enum`s, `required`, per-field `description`s). The schema accepts values beyond a clamped range, so the advertised maximum may be added via metadata/override, or stated in the description. How is left to the builder.
- Tool handlers receive typed, parsed args; `reqStr`/`optStr`/`clampMcpPage` are replaced or reimplemented on top of the schemas. The `McpInvalidInput` → -32602 mapping in the dispatcher is unchanged.

### D3. Structure: schemas live next to the boundary that uses them (approach 1)

- `web/src/lib/sis/schemas.ts`: Banner section/envelope schema + the `{code, description}` list schema. The `CourseSection` interface **stays hand-written** in `sis/types.ts`; the schema checks a subset and is not the source of the type.
- `web/src/lib/crseavail/schemas.ts`: one schema per endpoint; `CaSubjectRow`/`CaCourseRow`/`CaCourseDescRow`/`CaGradingRow`/`CaCrossListRow` become `z.infer` exports (`CaUnit` stays a plain interface). The hand-rolled `validate()`/`Kind`/`okKind` are deleted.
- MCP: each entry in `TOOLS` gains its Zod schema (in `mcp/tools.ts`, or a sibling `mcp/schemas.ts` if `tools.ts` gets crowded; builder's call).
- Gateway: schema inline in `gateway/server.ts`.

Alternatives considered:
- (2) One central `src/lib/schemas/`. Cuts against the repo's by-boundary layout (`sis/`, `crseavail/`, `mcp/`); every schema has exactly one consumer.
- (3) Full Banner schema as the source of `CourseSection`. Requires modeling every field (the fragility D1 avoids) and invites storing parsed output (the anti-goal).

### Calls made by the assistant (user may override)

- **Gateway is in scope.** Same 400 status codes, clearer path-bearing messages. Node-only, so no Worker bundle cost.
- **crseavail failure semantics unchanged:** a schema failure is still `CrseavailError("shape", …)`, so the unit is rejected and falls back to Banner. crseavail rows are mapped, not stored raw, so its parsed (stripped) output may be returned.
- **`zod` is added as a direct dependency of `web/`** at `^4.3.6` (Astro's range, so Yarn dedupes to one copy). Import from `"zod"`, not `astro/zod`; the gateway and ingest CLI run outside Astro. Yarn PnP requires the dependency to be declared.
- **MCP unknown arguments are rejected** (-32602). Every tool already advertises `additionalProperties: false`, and rejecting a typo like `attributes` for `attribute` is in the spirit of D2.
- **MCP enum mismatches are rejected** (`kind`, `direction`, `sortDirection`). Today `direction` silently falls back to `prereqs` and `sortDirection` passes through anything.

## Constraints

- The Worker runs on Cloudflare's Free plan (3 MB compressed script limit). Zod reaches the Worker bundle through `sis/client.ts` (page cache / CRN lookup) and `mcp/tools.ts`. Measure the built Worker size before and after; the delta must be reported and stay modest. Prefer classic `zod` for readability; switch to `zod/mini` only if the delta is unreasonable. (Builder check: the current server output is ~0.5 MB compressed and Astro already bundles Zod, so there should be plenty of headroom.)
- Typecheck is `yarn build` (no `astro check` under PnP).
- Tests are Playwright, including pure-module "unit" specs (`e2e/*-units.spec.ts`). Existing specs must keep passing:
  - `crseavail-units.spec.ts` asserts on `err.reason` (`"http"`/`"not-json"`/`"shape"`), not on message text.
  - `mcp.spec.ts` asserts -32602 for an over-cap `pageOffset` and a missing `term`.
  - `ingest.spec.ts` drives sync against the mock SIS, whose sections (`e2e/mock-sis-server.mjs`) must satisfy the Banner schema.
- Another session has uncommitted edits on master to `sis/client.ts`, `sectionLazy.ts`, `courseTextLazy.ts` and `lazyLimit.ts`. Keep `client.ts` changes small (a validate call at each JSON site; schemas in `sis/schemas.ts`) to make the eventual rebase easy.

## Verification (required before merge)

1. **Key-order / byte-faithfulness test:** a unit spec feeding a real Banner section (from `discovery/intercepted_calls.json`, which has ~15 keys beyond the interface, e.g. `crossList`, `instructionalMethod`, `courseDisplay`) through the validation path. It asserts the returned object is the *same object* (or at least `JSON.stringify`-identical) as the input.
2. **Production acceptance gate:** run the Banner section schema, read-only, over **every** stored `course_section.raw_json` row in the production search DB. Require 0 failures, and report the count of rows checked, per term. Access is `ssh aeri@192.168.1.254 'docker exec -i uhcs-cron node --input-type=module -' < script.mjs`, opening `/data/db/search.sqlite` with `new DatabaseSync(path, { readOnly: true })`. The container has no `zod` until deploy, so the script must be self-contained (e.g. esbuild-bundled with zod inlined); method is the builder's call. Failures mean the schema's nullability is wrong; fix the schema, not the data.
3. Unit specs for each MCP rule in D2 (reject wrong type, reject unknown key, clamp `pageMaxSize`/`depth`, truncate `attribute`, empty optional → absent), plus a check that each generated `inputSchema` keeps `type: "object"`, the same `required` list, and the limits/enums listed in D2.
4. crseavail: existing `crseavail-units.spec.ts` passes unchanged; add a case where an optional field has the wrong type → `reason: "shape"`.
5. Gateway: `gateway-units.spec.ts` passes; bad `db`, non-array `statements`, non-string `sql`, non-array `params` → 400.
6. `yarn build` succeeds; full `yarn test` passes; report the Worker bundle size delta.

## Left to the builder

- Exact Zod idioms (`z.looseObject`, `.check`, transforms vs. post-processing for trim/upper-case/clamp).
- Error class for Banner shape failures (a plain `Error` with a clear message is acceptable; a small `BannerShapeError` is fine too).
- How the advertised `inputSchema` limits are produced (metadata/override vs. description).
- Whether MCP schemas live in `tools.ts` or a sibling file.
- How the production gate script is packaged.
