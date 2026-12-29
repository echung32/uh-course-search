// WCAG 2.1 A/AA regression gate: axe-core finds no violations on any page or
// key UI state, in either theme, at desktop and phone widths. Chromium only
// (see playwright.config.ts) — axe's rules don't vary by engine.
// docs/accessibility/audit.md has the manual checks axe can't make.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { THEMES } from "./a11y-helpers";

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];
const VIEWPORTS = { desktop: { width: 1280, height: 800 }, phone: { width: 320, height: 640 } } as const;
const RESULTS = "/?term=202710&subject=ICS";

async function waitForResults(page: Page) {
  await expect(page.getByRole("status").filter({ hasText: /section/ })).toBeVisible();
}
const results = (page: Page) => page.getByRole("region", { name: "Course section results" });

/** Each scenario leaves the page in the state to scan. */
const SCENARIOS: Record<string, (page: Page) => Promise<void>> = {
  "search landing": async (page) => {
    await page.goto("/?term=202710");
    await expect(page.locator("#term")).toBeVisible();
  },
  "search results": async (page) => {
    await page.goto(RESULTS);
    await waitForResults(page);
  },
  "search row expanded": async (page) => {
    await page.goto(RESULTS);
    await waitForResults(page);
    await results(page).getByRole("button", { name: /^Details for/ }).first().click();
    await expect(results(page).locator("td[colspan] > div").first()).toBeVisible();
  },
  "section dialog": async (page) => {
    await page.goto(RESULTS);
    await waitForResults(page);
    await results(page).getByRole("button", { name: /^\d{5}$/ }).first().click();
    await expect(page.getByRole("dialog")).toBeVisible();
  },
  "map links open": async (page) => {
    await page.goto(RESULTS);
    await waitForResults(page);
    await results(page).getByRole("button", { name: /open in maps$/ }).first().click();
    await expect(page.getByRole("link", { name: "Open in Google Maps" })).toBeVisible();
  },
  "map links open in dialog": async (page) => {
    await page.goto("/?term=202710&view=10005");
    await page.getByRole("dialog").getByRole("button", { name: /open in maps$/ }).first().click();
    await expect(page.getByRole("link", { name: "Open in Google Maps" })).toBeVisible();
  },
  "coverage dialog": async (page) => {
    await page.goto(RESULTS);
    await waitForResults(page);
    await page.getByRole("button", { name: "Freshness" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
  },
  "attribute menu open": async (page) => {
    await page.goto("/?term=202710");
    await page.locator("#attributes").click();
    await expect(page.getByRole("listbox")).toBeVisible();
  },
  "CRN error": async (page) => {
    await page.goto(RESULTS);
    await waitForResults(page);
    await page.getByLabel("CRN", { exact: true }).fill("abc");
    await page.getByLabel("CRN", { exact: true }).press("Enter");
    await expect(page.getByText("Enter a 5-digit CRN, e.g. 71843.")).toBeVisible();
  },
  analytics: async (page) => {
    await page.goto("/analytics?term=202710");
    await expect(page.getByRole("table", { name: /Class meetings by day of week/ })).toBeVisible({ timeout: 15_000 });
    // Open every chart's data table so it is scanned too.
    for (const summary of await page.getByText("Show data table").all()) await summary.click();
  },
  prereqs: async (page) => {
    await page.goto("/prereqs?course=ICS311&campus=" + encodeURIComponent("University of Hawaii at Manoa"));
    await expect(page.locator(".react-flow__node").first()).toBeVisible({ timeout: 15_000 }); // cold graph load
  },
  mcp: async (page) => {
    await page.goto("/mcp");
    await expect(page.getByRole("main")).toBeVisible();
  },
};

for (const [name, reach] of Object.entries(SCENARIOS)) {
  for (const colorScheme of THEMES) {
    for (const [vpName, viewport] of Object.entries(VIEWPORTS)) {
      test(`axe: ${name} — ${colorScheme}, ${vpName}`, async ({ browser }) => {
        const context = await browser.newContext({ colorScheme, viewport });
        const page = await context.newPage();
        try {
          await reach(page);
          await page.waitForTimeout(300); // let transitions (dialog fade, theme) settle
          // The sticky header makes axe report contrast under it as "incomplete";
          // un-stick it so every text node is measured.
          await page.addStyleTag({ content: "body > header { position: static !important; }" });
          const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
          const summary = violations.map((v) => ({
            rule: v.id,
            help: v.help,
            targets: v.nodes.slice(0, 5).map((n) => n.target.join(" ")),
          }));
          expect(summary, JSON.stringify(summary, null, 2)).toEqual([]);
        } finally {
          await context.close();
        }
      });
    }
  }
}
