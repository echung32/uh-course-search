// Streams every stored Banner section as NDJSON ({term, crn, raw}) — the input
// for scripts/check-raw-json.ts. Dependency-free so it can be piped into the
// production container, which has no app deps beyond its own image:
//
//   ssh aeri@192.168.1.254 'docker exec -i uhcs-cron node --input-type=module -' \
//     < scripts/dump-raw-json.mjs | yarn tsx scripts/check-raw-json.ts
//
// Read-only. Optional argv[2] = DB path (default /data/db/search.sqlite); with
// `--input-type=module -` there is no argv[2], so the default applies.
import { DatabaseSync } from "node:sqlite";

const path = process.argv[2] ?? "/data/db/search.sqlite";
const db = new DatabaseSync(path, { readOnly: true });
const stmt = db.prepare("SELECT term, crn, raw_json FROM course_section ORDER BY term, crn");

let buf = "";
for (const row of stmt.iterate()) {
  buf += JSON.stringify({ term: row.term, crn: row.crn, raw: row.raw_json }) + "\n";
  if (buf.length > 1 << 20) {
    if (!process.stdout.write(buf)) await new Promise((r) => process.stdout.once("drain", r));
    buf = "";
  }
}
process.stdout.write(buf);
db.close();
