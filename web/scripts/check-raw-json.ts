/**
 * Acceptance gate for the Banner section schema (src/lib/sis/schemas.ts): reads
 * NDJSON `{term, crn, raw}` lines (from scripts/dump-raw-json.mjs) on stdin and
 * checks every stored raw_json row against `bannerSectionSchema`. Prints a
 * per-term table plus the first 20 failures; exits 1 if any row failed.
 *
 * Re-run against production whenever the schema is tightened — see the header
 * of dump-raw-json.mjs for the command.
 */
import { createInterface } from "node:readline";
import { bannerSectionSchema } from "../src/lib/sis/schemas";
import { formatZodIssue } from "../src/lib/validation";

const perTerm = new Map<string, { checked: number; failed: number }>();
const failures: string[] = [];
let total = 0;
let failed = 0;

const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
for await (const line of rl) {
  if (!line) continue;
  const { term, crn, raw } = JSON.parse(line) as { term: string; crn: string; raw: string };
  const t = perTerm.get(term) ?? { checked: 0, failed: 0 };
  perTerm.set(term, t);
  t.checked++;
  total++;
  const r = bannerSectionSchema.safeParse(JSON.parse(raw));
  if (!r.success) {
    t.failed++;
    failed++;
    if (failures.length < 20) failures.push(`${term} ${crn} ${formatZodIssue(r.error)}`);
  }
}

console.log("term     checked  failed");
for (const [term, t] of [...perTerm].sort()) {
  console.log(`${term.padEnd(8)} ${String(t.checked).padStart(7)} ${String(t.failed).padStart(7)}`);
}
console.log(`TOTAL    ${String(total).padStart(7)} ${String(failed).padStart(7)}  (${perTerm.size} terms)`);
if (failures.length) {
  console.log("\nfirst failures:");
  for (const f of failures) console.log(`  ${f}`);
}
if (total === 0) console.log("no rows read — the dump produced nothing (ssh/docker failure?)");
process.exit(failed > 0 || total === 0 ? 1 : 0);
