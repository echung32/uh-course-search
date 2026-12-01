/**
 * Demand-driven page cache for not-yet-backfilled ("dynamic") terms.
 *
 * A dynamic term (`term.last_synced_at IS NULL`) is never fully backfilled.
 * Instead, each search fetches only the offset window(s) the user is viewing
 * live from Banner, stores the section bodies in `course_section`, and records
 * the covered window in `search_chunk` (keyed by sort order + the live-applied
 * filters). A revisit then serves from D1 (lib/db/queries.getSearchPageFromChunks);
 * coverage fills incrementally as users page through. View-only terms are
 * immutable so their windows never expire; other terms revalidate after
 * PAGE_TTL_MS (seats change).
 *
 * Banner-facing — invoked from the /api/search route (never the read-path query
 * layer), gated by DYNAMIC_SYNC (e2e sets it to 0 so read-path tests stay off the
 * live SIS). Backfilled terms short-circuit here and use the SQL path instead.
 *
 * Failure: a fill is bounded by `searchDeadlineMs`. If it fails or runs out of
 * time and every window it needed is already cached (merely past its TTL), the
 * stale windows are served; a window with no cached copy makes the search fail.
 * Concurrent fills of the same window are NOT shared through a module-level
 * promise map: the search UI aborts superseded requests, and on Workers a
 * request awaiting a promise owned by a cancelled request fails or never
 * settles. Window writes are idempotent upserts, so a duplicate fill is harmless.
 */
import { establishSession, searchCourses } from "@/lib/sis/client";
import { upsertSections } from "@/lib/db/upsert";
import {
  CHUNK_SIZE,
  chunkIndicesFor,
  filterSignature,
  getTermSyncMeta,
  type TermSyncMeta,
} from "@/lib/db/queries";
import type { D1Like } from "@/lib/db/types";
import type { SearchParams, SisSession } from "@/lib/sis/types";
import { logSis } from "@/lib/log";
import { searchDeadlineMs, withDeadline } from "@/lib/ingest/deadline";

/** Revalidation window for a non-view-only term's cached page (seats change). */
const PAGE_TTL_MS = 30 * 60 * 1000;

function dynamicEnabled(): boolean {
  return process.env.DYNAMIC_SYNC !== "0";
}

function normalizeSort(params: SearchParams): {
  sortColumn: string;
  sortDirection: "asc" | "desc";
} {
  return {
    sortColumn: params.sortColumn ?? "subjectDescription",
    sortDirection:
      (params.sortDirection ?? "asc").toLowerCase() === "desc" ? "desc" : "asc",
  };
}

/**
 * Of `indices`, the windows we must (re)fetch — absent or stale — plus which
 * windows already have a cached copy (fresh or stale).
 */
async function staleOrMissingChunks(
  db: D1Like,
  term: string,
  sig: string,
  sortColumn: string,
  sortDirection: string,
  indices: number[],
  isViewOnly: boolean
): Promise<{ needed: number[]; cached: Set<number> }> {
  const ph = indices.map(() => "?").join(",");
  const { results } = await db
    .prepare(
      `SELECT chunk_index, fetched_at, total_count FROM search_chunk
         WHERE term = ? AND filter_sig = ? AND sort_column = ? AND sort_direction = ?
           AND chunk_index IN (${ph})`
    )
    .bind(term, sig, sortColumn, sortDirection, ...indices)
    .all<{ chunk_index: number; fetched_at: number; total_count: number }>();

  const now = Date.now();
  const fresh = new Set<number>();
  for (const r of results) {
    const stale = !isViewOnly && now - r.fetched_at > PAGE_TTL_MS;
    if (!stale) fresh.add(r.chunk_index);
  }
  // If any covering window is known, its total bounds which windows can hold data.
  const total = results[0]?.total_count;
  const needed = indices.filter((i) => {
    if (fresh.has(i)) return false;
    // A window that starts past the known end has nothing to fetch.
    if (total != null && i * CHUNK_SIZE >= total) return false;
    return true;
  });
  return { needed, cached: new Set(results.map((r) => r.chunk_index)) };
}

async function writeChunk(
  db: D1Like,
  term: string,
  sig: string,
  sortColumn: string,
  sortDirection: string,
  chunkIndex: number,
  crns: string[],
  totalCount: number,
  fetchedAt: number
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO search_chunk
         (term, filter_sig, sort_column, sort_direction, chunk_index,
          crns_json, total_count, fetched_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(term, filter_sig, sort_column, sort_direction, chunk_index)
       DO UPDATE SET crns_json = excluded.crns_json,
                     total_count = excluded.total_count,
                     fetched_at = excluded.fetched_at`
    )
    .bind(term, sig, sortColumn, sortDirection, chunkIndex, JSON.stringify(crns), totalCount, fetchedAt)
    .run();
}

/**
 * Ensures the cached windows covering `params`' page exist (filling any
 * missing/stale ones from Banner). Returns true when the page-cache path applies
 * (the caller should then read via getSearchPageFromChunks), false when the term
 * is backfilled/unknown or DYNAMIC_SYNC is off (caller uses the SQL path).
 */
export async function ensureSearchPage(
  db: D1Like,
  params: SearchParams,
  /** The term's sync meta when the caller already read it (saves a round-trip). */
  knownMeta?: TermSyncMeta | null
): Promise<boolean> {
  if (!dynamicEnabled()) return false;
  const meta = knownMeta !== undefined ? knownMeta : await getTermSyncMeta(db, params.term);
  if (!meta || meta.lastSyncedAt != null) return false; // unknown or backfilled

  const indices = chunkIndicesFor(params.pageOffset, params.pageMaxSize);
  if (indices.length === 0) return true;

  const { sortColumn, sortDirection } = normalizeSort(params);
  const sig = filterSignature(params);
  const { needed, cached } = await staleOrMissingChunks(
    db,
    params.term,
    sig,
    sortColumn,
    sortDirection,
    indices,
    meta.isViewOnly
  );
  if (needed.length === 0) return true;

  const label = `page ${params.term}/${params.subject || "*"} ${sortColumn} ${sortDirection}`;
  try {
    await withDeadline(
      fillChunks(db, params, sig, sortColumn, sortDirection, needed),
      searchDeadlineMs(),
      label
    );
  } catch (err) {
    // Banner down or too slow. A window that was merely stale is still worth
    // showing; one never fetched has nothing to show, so the search fails.
    if (!needed.every((ci) => cached.has(ci))) throw err;
    console.warn(`${label}: refresh failed (${(err as Error).message}) — serving stale windows`);
  }
  return true;
}

/**
 * Fetches the `needed` windows sequentially on one reused session (polite to
 * Banner and avoids a handshake per window), storing each as it lands.
 */
async function fillChunks(
  db: D1Like,
  params: SearchParams,
  sig: string,
  sortColumn: string,
  sortDirection: "asc" | "desc",
  needed: number[]
): Promise<void> {
  let session: SisSession | null = null;
  for (const ci of needed) {
    session ??= await establishSession(params.term);
    logSis(
      `page ${params.term}/${params.subject || "*"} ${sortColumn} ${sortDirection}` +
        ` chunk ${ci} — live Banner`
    );
    const res = await searchCourses(session, {
      term: params.term,
      subject: params.subject,
      courseNumber: params.courseNumber,
      openOnly: params.openOnly,
      sortColumn,
      sortDirection,
      pageOffset: ci * CHUNK_SIZE,
      pageMaxSize: CHUNK_SIZE,
    });
    const now = Date.now();
    await upsertSections(db, res.data, now);
    await writeChunk(
      db,
      params.term,
      sig,
      sortColumn,
      sortDirection,
      ci,
      res.data.map((s) => s.courseReferenceNumber),
      res.totalCount,
      now
    );
    logSis(
      `page ${params.term}/${params.subject || "*"} chunk ${ci} →` +
        ` ${res.data.length} sections (total ${res.totalCount})`
    );
  }
}
