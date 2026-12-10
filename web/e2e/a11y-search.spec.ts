// WCAG 2.1 AA fixes for the search page and shared components (docs/accessibility/audit.md F-13–F-20).
import { expect, test, type Page } from "@playwright/test";
import { THEMES, boundaryContrast, textContrast } from "./a11y-helpers";

const RESULTS = "/?term=202710&courseNumber=311";

async function waitForResults(page: Page) {
  await expect(page.getByRole("status")).toContainText("section");
}

for (const colorScheme of THEMES) {
  test.describe(`${colorScheme} theme`, () => {
    test.use({ colorScheme });

    test("F-13: search error banner text has at least 4.5:1 contrast", async ({ page }) => {
      await page.route("**/api/search?**", (route) => route.fulfill({ status: 503, contentType: "application/json", body: '{"error":"Backend offline"}' }));
      await page.goto(RESULTS);
      const alert = page.getByRole("alert");
      await expect(alert).toContainText("Backend offline");
      expect(await textContrast(alert)).toBeGreaterThanOrEqual(4.5);
    });

    test("F-13: destructive surfaces keep at least 4.5:1 for their text", async ({ page }) => {
      await page.goto("/mcp");
      await page.evaluate(() => {
        document.querySelector("main")!.insertAdjacentHTML(
          "afterbegin",
          '<p id="inline-error" class="text-sm text-destructive">Failed to load coverage.</p>' +
            '<span id="destructive-badge" class="bg-destructive text-destructive-foreground px-2">Error</span>',
        );
      });
      expect(await textContrast(page.locator("#inline-error"))).toBeGreaterThanOrEqual(4.5);
      expect(await textContrast(page.locator("#destructive-badge"))).toBeGreaterThanOrEqual(4.5);
    });

    test("F-14: text input boundaries have at least 3:1 contrast", async ({ page }) => {
      await page.goto(RESULTS);
      await waitForResults(page);
      expect(await boundaryContrast(page.getByLabel("Course Number"))).toBeGreaterThanOrEqual(3);
      expect(await boundaryContrast(page.getByLabel("CRN", { exact: true }))).toBeGreaterThanOrEqual(3);
    });

    test("F-15: the keyboard-active option in a combobox list has a 3:1 indicator", async ({ page }) => {
      await page.goto(RESULTS);
      await waitForResults(page);
      await page.locator("#term").click();
      await page.getByPlaceholder("Search terms…").press("ArrowDown");
      const active = page.locator('[cmdk-item][data-selected="true"]');
      await expect(active).toHaveCount(1);
      const outline = await active.evaluate((el) => {
        const cs = getComputedStyle(el);
        return { style: cs.outlineStyle, width: parseFloat(cs.outlineWidth) };
      });
      expect(outline.style).not.toBe("none");
      expect(outline.width).toBeGreaterThanOrEqual(2);
      expect(await boundaryContrast(active, "outlineColor")).toBeGreaterThanOrEqual(3);
    });
  });
}
