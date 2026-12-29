/**
 * Generates src/data/buildings.ts (Banner building code → map pin) from the
 * hand-reviewed table in building-map.ts and UH's public map server.
 *
 *   yarn buildings
 *
 * Rerun after editing the table, or when UH adds or renumbers buildings. Fails,
 * writing nothing, if a listed building is gone from UH's map or if a code with
 * many in-person meetings is in neither table (needs the local search DB).
 */
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { BuildingPin } from "../src/lib/mapLinks";
import { interiorPoint, type Ring } from "../src/lib/geo";
import { BUILDINGS, UNMAPPED, type Campus } from "./building-map";

const SERVER = "https://map.hawaii.edu/server/rest/services";
/** Each campus's public building-outline layer. */
const LAYERS: Record<Campus, string> = {
  MA: "OneMap_Public/MA_OneMapPublic/MapServer/0",
  HA: "HA/HA_Buildings/MapServer/3",
  HI: "HI/HI_Buildings20230210/MapServer/3",
  HO: "HO/HO_Buildings20230210/MapServer/0",
  KA: "KA/KA_Buildings20230213/MapServer/0",
  KU: "KU/KU_Buildings20230213/MapServer/0",
  LE: "LE/LE_Buildings20230214/MapServer/0",
  MU: "MU/MU_Buildings20230215/MapServer/0",
  WI: "WI/WI_Buildings20230215/MapServer/0",
  WO: "WO/WO_Buildings20230215/MapServer/0",
};
/** A code with at least this many meetings must be mapped or explained. */
const MUST_DECIDE = 10;
const OUT = join(import.meta.dirname, "../src/data/buildings.ts");
const SEARCH_DB = process.env.SEARCH_DB_FILE ?? join(import.meta.dirname, "../.data/search.sqlite");

interface Feature {
  attributes: { PROP_NUM: string | null };
  geometry?: { rings?: Ring[] };
}

async function fetchOutlines(campus: Campus): Promise<Map<string, Ring[]>> {
  const url = `${SERVER}/${LAYERS[campus]}/query?where=1%3D1&outFields=PROP_NUM&outSR=4326&f=json`;
  const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  const body = (await res.json()) as { features?: Feature[]; exceededTransferLimit?: boolean };
  // ArcGIS reports errors as 200s with an `error` body.
  if (!res.ok || !body.features?.length || body.exceededTransferLimit) {
    throw new Error(`${campus}: unusable building layer (HTTP ${res.status}) ${url}`);
  }
  const outlines = new Map<string, Ring[]>();
  for (const { attributes, geometry } of body.features) {
    if (attributes.PROP_NUM && geometry?.rings?.length) outlines.set(attributes.PROP_NUM, geometry.rings);
  }
  return outlines;
}

/** Prints coverage and returns the busy codes nobody has decided about. */
function checkCoverage(): string[] {
  if (!existsSync(SEARCH_DB)) {
    console.log(`No search DB at ${SEARCH_DB}: coverage not checked.`);
    return [];
  }
  const db = new DatabaseSync(SEARCH_DB, { readOnly: true });
  const rows = db
    .prepare(
      `SELECT cs.campus_description AS campus, m.building AS code, m.building_desc AS name, COUNT(*) AS n
         FROM section_meeting m
         JOIN course_section cs ON cs.term = m.term AND cs.crn = m.crn
         JOIN term t ON t.code = m.term
        WHERE t.is_view_only = 0 AND m.building IS NOT NULL AND m.building <> 'ONLINE'
        GROUP BY 1, 2, 3`
    )
    .all() as { campus: string; code: string; name: string; n: number }[];
  db.close();

  const byCampus = new Map<string, { mapped: number; total: number }>();
  const undecided = new Map<string, { name: string; n: number }>();
  for (const { campus, code, name, n } of rows) {
    const tally = byCampus.get(campus) ?? { mapped: 0, total: 0 };
    tally.total += n;
    if (code in BUILDINGS) tally.mapped += n;
    else if (!(code in UNMAPPED)) undecided.set(code, { name, n: (undecided.get(code)?.n ?? 0) + n });
    byCampus.set(campus, tally);
  }
  for (const [campus, { mapped, total }] of [...byCampus].sort()) {
    console.log(`${campus}: ${mapped}/${total} meetings mapped (${((100 * mapped) / total).toFixed(1)}%)`);
  }
  for (const [code, { name, n }] of undecided) console.log(`  undecided: ${code} (${name}), ${n} meetings`);
  return [...undecided].filter(([, { n }]) => n >= MUST_DECIDE).map(([code]) => code);
}

const campuses = Object.keys(LAYERS) as Campus[];
const outlines = Object.fromEntries(
  await Promise.all(campuses.map(async (c) => [c, await fetchOutlines(c)] as const))
) as Record<Campus, Map<string, Ring[]>>;

const problems: string[] = [];
const round = (n: number) => Math.round(n * 1e6) / 1e6;
const out: Record<string, BuildingPin> = {};
for (const code of Object.keys(BUILDINGS).sort()) {
  const b = BUILDINGS[code];
  if ("source" in b) {
    out[code] = { name: b.name, lat: round(b.lat), lng: round(b.lng) };
    continue;
  }
  const rings = outlines[b.campus].get(b.prop);
  if (!rings) {
    problems.push(`${code}: building ${b.prop} is not on UH's ${b.campus} map`);
    continue;
  }
  const [lng, lat] = interiorPoint(rings);
  out[code] = { name: b.name, lat: round(lat), lng: round(lng) };
}
problems.push(...checkCoverage().map((code) => `${code}: add it to BUILDINGS or UNMAPPED in building-map.ts`));

if (problems.length > 0) {
  console.error(problems.join("\n"));
  process.exit(1);
}
const lines = Object.entries(out).map(([code, pin]) => `  ${JSON.stringify(code)}: ${JSON.stringify(pin)},\n`);
writeFileSync(
  OUT,
  `// Generated by \`yarn buildings\` from scripts/building-map.ts. Do not edit by hand.
import type { BuildingPin } from "@/lib/mapLinks";

export const BUILDING_PINS: Record<string, BuildingPin> = {
${lines.join("")}};
`
);
console.log(`Wrote ${Object.keys(out).length} buildings to ${OUT}`);
