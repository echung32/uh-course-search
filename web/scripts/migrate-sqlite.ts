/**
 * Applies pending schema migrations to a SQLite database file.
 *
 * Usage:
 *   yarn db:migrate-sqlite --db search|analytics [--file <path>] [--dryRun]
 *
 * `--file` defaults to the database's configured file (SEARCH_D1_LOCAL_FILE /
 * ANALYTICS_D1_LOCAL_FILE, else `.data/<db>.sqlite`). `yarn db:init` runs this
 * for both default local files.
 */
import { dbFilePath } from "@/lib/db/client";
import { applyMigrations } from "@/lib/db/migrate";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

const dbName = arg("db");
if (dbName !== "search" && dbName !== "analytics") {
  console.error("Usage: yarn db:migrate-sqlite --db search|analytics [--file <path>] [--dryRun]");
  process.exit(1);
}
// A bare trailing `--file` must not fall back to the default database.
if (process.argv.includes("--file") && !arg("file")) {
  console.error("--file needs a path");
  process.exit(1);
}
const file = arg("file") ?? dbFilePath(dbName);

try {
  console.log(`${dbName}: ${file}`);
  applyMigrations(dbName, file, { dryRun: process.argv.includes("--dryRun"), log: console.log });
} catch (err) {
  console.error((err as Error).message);
  process.exit(1);
}
