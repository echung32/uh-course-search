import { expect, test, type Page } from "@playwright/test";

const TREND_HEADINGS = [
  "Course enrollment over time",
  "University enrollment trend",
  "Delivery-mode shift",
] as const;

function chartCard(page: Page, name: string) {
  return page.locator("section").filter({
    has: page.getByRole("heading", { name, exact: true }),
  }).last();
}

test("F-01: each trend chart has a name", async ({ page }) => {
  await page.goto("/analytics?range=all");
  await expect(page.getByRole("application")).toHaveCount(3);
  for (const name of TREND_HEADINGS) {
    await expect(page.getByRole("application", { name, exact: true })).toHaveAttribute("tabindex", "0");
  }
});

test("F-01: each trend chart has a data table with its plotted values", async ({ page, request }) => {
  const response = await request.get("/api/analytics/university-trend?facet=campus");
  expect(response.ok()).toBeTruthy();
  const { points } = await response.json() as {
    points: Array<{ term: string; facetValue: string; enrollment: number }>;
  };
  const manoa = points.find(({ term, facetValue }) =>
    term === "202710" && facetValue === "University of Hawaii at Manoa"
  );
  expect(manoa).toBeDefined();

  await page.goto("/analytics?range=all");
  for (const name of TREND_HEADINGS) {
    const chart = chartCard(page, name);
    await chart.getByText("Show data table", { exact: true }).click();
    const table = chart.getByRole("table", { name, exact: true });
    await expect(table.getByRole("rowheader", { name: "Fall 2026" })).toBeVisible();
    if (name === "University enrollment trend") {
      const headers = await table.getByRole("columnheader").allTextContents();
      const column = headers.indexOf("University of Hawaii at Manoa") - 1;
      expect(column).toBeGreaterThanOrEqual(0);
      const row = table.getByRole("row").filter({
        has: page.getByRole("rowheader", { name: "Fall 2026", exact: true }),
      });
      await expect(row.getByRole("cell").nth(column)).toHaveText(String(manoa!.enrollment));
    }
  }
});
