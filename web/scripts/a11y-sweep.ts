/**
 * Accessibility sweep: run axe (WCAG 2.1 A + AA rules) over every page state,
 * in light and dark, at desktop and phone widths, and write the raw results
 * plus a summary table. An audit tool, not a gate: it exits 0 with violations
 * and throws only when a scenario can't reach its state.
 *
 *   yarn tsx scripts/a11y-sweep.ts --base http://127.0.0.1:4400 --out <dir> \
 *     [--term 202710] [--subject ICS] [--course ICS311] \
 *     [--campus "University of Hawaii at Manoa"] [--only search-results,analytics]
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import AxeBuilder from "@axe-core/playwright";
import { chromium, type Page } from "@playwright/test";

const { values: args } = parseArgs({
  options: {
    base: { type: "string" },
    out: { type: "string" },
    term: { type: "string", default: "" },
    subject: { type: "string", default: "ICS" },
    course: { type: "string", default: "ICS311" },
    campus: { type: "string", default: "University of Hawaii at Manoa" },
    only: { type: "string", default: "" },
  },
});
if (!args.base || !args.out) throw new Error("--base and --out are required");
const base = args.base.replace(/\/$/, "");
const out = args.out;

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];
const THEMES = ["light", "dark"] as const;
const VIEWPORTS = { desktop: { width: 1280, height: 800 }, phone: { width: 320, height: 640 } } as const;
const TIMEOUT = 30_000;

const q = (params: Record<string, string>) => {
  const p = new URLSearchParams(Object.entries(params).filter(([, v]) => v));
  const s = p.toString();
  return s ? `?${s}` : "";
};
const resultsUrl = () => `/${q({ term: args.term!, subject: args.subject! })}`;

async function waitForResults(page: Page) {
  await page.getByRole("status").filter({ hasText: /section/i }).first().waitFor({ timeout: TIMEOUT });
}
function results(page: Page) {
  return page.getByRole("region", { name: "Course section results" });
}

/** Each scenario leaves the page in the state to scan. */
const scenarios: Record<string, (page: Page) => Promise<void>> = {
  "search-landing": async (page) => {
    await page.goto(`/${q({ term: args.term! })}`);
    await page.locator("#term").waitFor({ timeout: TIMEOUT });
  },
  "search-results": async (page) => {
    await page.goto(resultsUrl());
    await waitForResults(page);
  },
  "search-row-expanded": async (page) => {
    await page.goto(resultsUrl());
    await waitForResults(page);
    await results(page).getByRole("button", { name: /^Details for/ }).first().click();
    await results(page).locator("td[colspan] > div").first().waitFor({ timeout: TIMEOUT });
  },
  "search-section-dialog": async (page) => {
    await page.goto(resultsUrl());
    await waitForResults(page);
    await results(page).getByRole("button", { name: /^\d{5}$/ }).first().click();
    await page.getByRole("dialog").waitFor({ timeout: TIMEOUT });
  },
  "search-coverage-dialog": async (page) => {
    await page.goto(resultsUrl());
    await waitForResults(page);
    await page.getByRole("button", { name: /^(Freshness|[\d,]+ cached)$/ }).first().click();
    await page.getByRole("dialog").waitFor({ timeout: TIMEOUT });
  },
  "search-attributes-open": async (page) => {
    await page.goto(`/${q({ term: args.term! })}`);
    await page.locator("#attributes").click({ timeout: TIMEOUT });
    await page.getByRole("listbox").waitFor({ timeout: TIMEOUT });
  },
  analytics: async (page) => {
    await page.goto(`/analytics${q({ term: args.term! })}`);
    await page.getByRole("table", { name: /Class meetings by day of week/ }).waitFor({ timeout: TIMEOUT });
  },
  prereqs: async (page) => {
    await page.goto(`/prereqs${q({ course: args.course!, campus: args.campus! })}`);
    await page.locator(".react-flow__node").first().waitFor({ timeout: TIMEOUT });
  },
  mcp: async (page) => {
    await page.goto("/mcp");
    await page.getByRole("main").waitFor({ timeout: TIMEOUT });
  },
};

type Row = { rule: string; tags: string; impact: string; scenario: string; theme: string; viewport: string; nodes: number; target: string };

async function main() {
  mkdirSync(out, { recursive: true });
  const only = args.only ? new Set(args.only.split(",")) : null;
  const browser = await chromium.launch();
  const rows: Row[] = [];
  const review: Row[] = []; // axe "incomplete": couldn't decide (e.g. contrast over translucent backgrounds) — check by hand
  let files = 0;
  try {
    for (const [name, reach] of Object.entries(scenarios)) {
      if (only && !only.has(name)) continue;
      for (const theme of THEMES) {
        for (const [vpName, viewport] of Object.entries(VIEWPORTS)) {
          const context = await browser.newContext({ baseURL: base, colorScheme: theme, viewport });
          const page = await context.newPage();
          try {
            await reach(page);
          } catch (err) {
            throw new Error(`scenario "${name}" (${theme}, ${vpName}) did not reach its state: ${(err as Error).message}`);
          }
          await page.waitForTimeout(300); // let transitions settle before scanning
          // The sticky site header overlaps content as axe scrolls through the page, so axe
          // can't decide contrast for most text ("partially obscured"). Un-stick it for the scan.
          await page.addStyleTag({ content: "body > header { position: static !important; }" });
          const result = await new AxeBuilder({ page }).withTags(TAGS).analyze();
          writeFileSync(join(out, `${name}__${theme}__${vpName}.json`), JSON.stringify(result, null, 2));
          files++;
          const toRow = (v: (typeof result.violations)[number]): Row => ({
              rule: v.id,
              tags: v.tags.filter((t) => /^wcag\d/.test(t)).join(" "),
              impact: v.impact ?? "",
              scenario: name,
              theme,
              viewport: vpName,
              nodes: v.nodes.length,
              target: String(v.nodes[0]?.target?.[0] ?? ""),
          });
          rows.push(...result.violations.map(toRow));
          review.push(...result.incomplete.map(toRow));
          await context.close();
          process.stdout.write(`${name} ${theme} ${vpName}: ${result.violations.length} violation(s)\n`);
        }
      }
    }
  } finally {
    await browser.close();
  }
  const esc = (s: string) => s.replace(/\|/g, "\\|");
  const line = (r: Row) =>
    `| ${r.rule} | ${r.tags} | ${r.impact} | ${r.scenario} | ${r.theme} | ${r.viewport} | ${r.nodes} | \`${esc(r.target)}\` |`;
  const table = [
    `# axe sweep — ${base} — ${new Date().toISOString()}`,
    "",
    `${files} scans, ${rows.length} violation rows, ${new Set(rows.map((r) => r.rule)).size} distinct rules.`,
    "",
    "| Rule | WCAG tags | Impact | Scenario | Theme | Viewport | Nodes | First target |",
    "|---|---|---|---|---|---|---|---|",
    ...rows.map(line),
    "",
    `## Needs review (axe "incomplete") — ${review.length} rows`,
    "",
    "| Rule | WCAG tags | Impact | Scenario | Theme | Viewport | Nodes | First target |",
    "|---|---|---|---|---|---|---|---|",
    ...review.map(line),
  ].join("\n");
  writeFileSync(join(out, "summary.md"), table + "\n");
  console.log(`\n${files} scans → ${out}/summary.md (${rows.length} violation rows)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
