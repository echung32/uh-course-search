/**
 * Node-side DB access (the ingestion CLI, the home SQL gateway, backups, e2e;
 * never bundled into the Worker).
 *
 * The query/ingest code targets the narrow `SqlDb` interface in `./types`. Here
 * it is backed by Node's built-in `node:sqlite` over a plain SQLite
 * file. The Worker reaches the same files through the gateway (`./binding`), so
 * `node:sqlite` stays out of the Worker bundle.
 *
 * File locations: `SEARCH_DB_FILE` / `ANALYTICS_DB_FILE`, defaulting
 * to `.data/search.sqlite` / `.data/analytics.sqlite` under the working
 * directory (`yarn db:init` creates and migrates them). Production sets both to
 * the files under `/data/db` on the home server.
 */
import { DatabaseSync } from "node:sqlite";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import type { SqlDb, SqlStatement, SqlResult } from "./types";

export type { SqlDb, SqlStatement, SqlResult } from "./types";

const EMPTY_META: Record<string, unknown> = {};

/** Default file for each database when its env override is unset. */
export const DEFAULT_DB_FILES = {
  search: ".data/search.sqlite",
  analytics: ".data/analytics.sqlite",
} as const;

const FILE_ENV = {
  search: "SEARCH_DB_FILE",
  analytics: "ANALYTICS_DB_FILE",
} as const;

/**
 * The SQLite file for `db`: its env override (`SEARCH_DB_FILE` /
 * `ANALYTICS_DB_FILE`) if set, else the `.data/` default.
 */
export function dbFilePath(db: keyof typeof DEFAULT_DB_FILES): string {
  // Renamed from SEARCH_/ANALYTICS_D1_LOCAL_FILE. Refuse a stale env file rather
  // than silently falling back to the `.data/` default.
  const legacy = `${db.toUpperCase()}_D1_LOCAL_FILE`;
  if (process.env[legacy] && !process.env[FILE_ENV[db]]) {
    throw new Error(`${legacy} was renamed to ${FILE_ENV[db]}; update your env file.`);
  }
  return resolve(process.env[FILE_ENV[db]] || DEFAULT_DB_FILES[db]);
}

/** Like `dbFilePath`, but fails clearly when the file was never created. */
function existingDbFile(db: keyof typeof DEFAULT_DB_FILES): string {
  const path = dbFilePath(db);
  if (!existsSync(path)) {
    throw new Error(
      `No ${db} database at ${path}. Set ${FILE_ENV[db]}, or run \`yarn db:init\` ` +
        "to create and migrate the default local files."
    );
  }
  return path;
}

function localStatement(
  db: DatabaseSync,
  sql: string,
  params: unknown[]
): SqlStatement {
  return {
    bind(...values: unknown[]) {
      return localStatement(db, sql, values);
    },
    async first<T>(colName?: string): Promise<T | null> {
      const row = db.prepare(sql).get(...(params as never[])) as
        | Record<string, unknown>
        | undefined;
      if (!row) return null;
      return (colName ? (row[colName] as T) : (row as T)) ?? null;
    },
    async all<T>(): Promise<SqlResult<T>> {
      const results = db.prepare(sql).all(...(params as never[])) as T[];
      return { results, success: true, meta: EMPTY_META };
    },
    async run(): Promise<SqlResult> {
      db.prepare(sql).run(...(params as never[]));
      return { results: [], success: true, meta: EMPTY_META };
    },
  };
}

/**
 * Opens a SQLite file for read/write with the pragmas every backend process
 * (ingestion CLI, home SQL gateway, backups) shares:
 *   - foreign keys OFF (node:sqlite enables them by default). The schema was
 *     written for a store that did not enforce them, and child rows are pruned
 *     explicitly in the upsert path.
 *   - WAL so the gateway keeps serving reads while ingestion holds a write
 *     transaction on the same file (separate processes / containers).
 *   - busy_timeout so a writer briefly blocked by another writer waits instead
 *     of failing with SQLITE_BUSY.
 */
export function openSqliteFile(path: string): DatabaseSync {
  const db = new DatabaseSync(path, { enableForeignKeyConstraints: false });
  db.exec("PRAGMA busy_timeout = 5000");
  db.exec("PRAGMA journal_mode = WAL");
  return db;
}

export function localSqliteDb(file?: string | DatabaseSync): SqlDb {
  const db =
    file instanceof DatabaseSync
      ? file
      : openSqliteFile(file ?? existingDbFile("search"));
  return {
    prepare(query: string) {
      return localStatement(db, query, []);
    },
    async batch(statements: SqlStatement[]) {
      db.exec("BEGIN");
      try {
        const out: SqlResult[] = [];
        // all() (not run()) so batched SELECTs return their rows; for writes it
        // executes identically.
        for (const stmt of statements) out.push(await stmt.all());
        db.exec("COMMIT");
        return out;
      } catch (err) {
        db.exec("ROLLBACK");
        throw err;
      }
    },
  };
}

// ── process-wide clients ────────────────────────────────────────────────────

let cached: SqlDb | null = null;
let cachedAnalytics: SqlDb | null = null;

/** The process-wide search DB client for the Node ingestion CLI. */
export function getDb(): SqlDb {
  cached ??= localSqliteDb(existingDbFile("search"));
  return cached;
}

/** The process-wide analytics DB client for the Node ingestion CLI. */
export function getAnalyticsDb(): SqlDb {
  cachedAnalytics ??= localSqliteDb(existingDbFile("analytics"));
  return cachedAnalytics;
}
