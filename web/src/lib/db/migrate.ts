/**
 * Applies pending schema migrations to a SQLite file (Node only).
 *
 * Reads/writes a `d1_migrations` bookkeeping table. The name is a leftover from
 * when these databases lived on Cloudflare D1 (wrangler's table name); the
 * production files already use it, so it stays. Each migration and its bookkeeping row commit in one
 * transaction. Creates the file and its directory when missing.
 */
import { mkdirSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { openSqliteFile } from "./client";

export const MIGRATION_DIRS = { search: "migrations", analytics: "migrations-analytics" } as const;

export interface MigrateOptions {
  dryRun?: boolean;
  log?: (msg: string) => void;
  /** Directory holding the migrations dirs (default: the working directory). */
  root?: string;
}

/** Applies every pending migration for `db` to `file`; returns their names. */
export function applyMigrations(
  db: keyof typeof MIGRATION_DIRS,
  file: string,
  opts: MigrateOptions = {}
): string[] {
  const log = opts.log ?? (() => {});
  const dir = join(opts.root ?? process.cwd(), MIGRATION_DIRS[db]);
  mkdirSync(dirname(file), { recursive: true });
  const conn = openSqliteFile(file);
  try {
    conn.exec(`CREATE TABLE IF NOT EXISTS d1_migrations(
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      name       TEXT UNIQUE,
      applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL
    )`);
    const applied = new Set(
      (conn.prepare("SELECT name FROM d1_migrations").all() as Array<{ name: string }>).map((r) => r.name)
    );
    const pending = readdirSync(dir)
      .filter((f) => f.endsWith(".sql"))
      .sort()
      .filter((f) => !applied.has(f));
    log(`${pending.length} pending${pending.length ? `: ${pending.join(", ")}` : ""}`);
    if (opts.dryRun) return pending;

    for (const name of pending) {
      conn.exec("BEGIN");
      try {
        conn.exec(readFileSync(join(dir, name), "utf8"));
        conn.prepare("INSERT INTO d1_migrations (name) VALUES (?)").run(name);
        conn.exec("COMMIT");
        log(`applied ${name}`);
      } catch (err) {
        conn.exec("ROLLBACK");
        throw new Error(`migration ${name} failed: ${(err as Error).message}`);
      }
    }
    return pending;
  } finally {
    conn.close();
  }
}
