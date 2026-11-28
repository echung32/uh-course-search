import { expect, test } from "@playwright/test";

test("result updates, row disclosure, and section focus are keyboard accessible", async ({ page }) => {
  await page.goto("/");
  const number = page.getByLabel("Course Number");
  await number.fill("999");
  await expect(page.getByRole("status")).toHaveText("No results found");
  await expect(number).toBeFocused();
  await number.fill("111");
  await expect(page.getByRole("status")).toContainText("2 sections");
  const disclosure = page.getByRole("button", { name: /Details for ICS 111, CRN 10001/i });
  await disclosure.press("Space");
  await expect(disclosure).toHaveAttribute("aria-expanded", "true");
  await disclosure.press("Enter");
  await expect(disclosure).toHaveAttribute("aria-expanded", "false");
  const crn = page.getByRole("button", { name: "10001", exact: true });
  await crn.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(crn).toBeFocused();
});

test("attributes keep their selected state when the active option moves", async ({ page }) => {
  await page.goto("/");
  await page.locator("#attributes").click();
  const list = page.getByRole("listbox");
  await expect(list).toHaveAttribute("aria-multiselectable", "true");
  const ds = list.getByRole("option", { name: /^DS/ });
  const eth = list.getByRole("option", { name: /^ETH/ });
  const search = page.getByPlaceholder("Search attributes");
  await search.press("Enter");
  await search.press("ArrowDown");
  await search.press("Enter");
  await page.getByPlaceholder("Search attributes").press("ArrowDown");
  await expect(ds).toHaveAttribute("aria-selected", "true");
  await expect(eth).toHaveAttribute("aria-selected", "true");
  await expect(list.getByRole("option", { selected: true })).toHaveCount(2);
});

test("phone analytics fits both term controls and exposes meeting counts", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/analytics?term=202710");
  for (const name of ["Start term", "End term", "Course for course enrollment", "Campus for course enrollment", "Term for term snapshot", "Campus for term snapshot"]) {
    const control = page.getByRole("combobox", { name, exact: true });
    await expect(control).toBeVisible();
    const contained = await control.evaluate((el) => {
      const rect = el.getBoundingClientRect();
      const group = el.closest("section[aria-labelledby]")!.getBoundingClientRect();
      return rect.left >= group.left && rect.right <= group.right;
    });
    expect(contained, name).toBe(true);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  const table = page.getByRole("table", { name: "Class meetings by day of week and start hour" });
  const monday = table.getByRole("row").filter({ has: page.getByRole("rowheader", { name: "Mon" }) });
  await expect(monday.getByRole("cell").first()).toHaveText("1");
});

test("keyboard navigation re-centers the graph and preserves focus", async ({ page }) => {
  await page.goto("/prereqs?course=ICS311&campus=University%20of%20Hawaii%20at%20Manoa");
  const node = page.getByRole("button", { name: /^ICS 211/ });
  await node.press("Enter");
  await expect(page).toHaveURL(/course=ICS211/);
  await expect(node).toBeFocused();
  const neighbor = page.getByRole("button", { name: /^ICS 111/ });
  await neighbor.press("Space");
  await expect(page).toHaveURL(/course=ICS111/);
  await expect(neighbor).toBeFocused();
});

test("section details reflow and keep each meeting together on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/?term=202710&courseNumber=311");
  const results = page.getByRole("region", { name: "Course section results" });
  await results.getByRole("button", { name: /Details for ICS 311, CRN 10005/ }).click();
  const panel = results.locator("td[colspan] > div");
  await expect(panel.getByRole("heading", { name: "Description" })).toBeVisible();
  expect(await panel.evaluate((el) => el.clientWidth <= el.closest('[role="region"]')!.clientWidth)).toBe(true);

  await results.getByRole("button", { name: "10005", exact: true }).click();
  const dialog = page.getByRole("dialog");
  const meetings = dialog.getByRole("list", { name: "Section meetings" }).getByRole("listitem");
  await expect(meetings).toHaveCount(3);
  await expect(meetings.filter({ hasText: "POST" })).toContainText("10:30");
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
});

test("the MCP guide can be reached directly by keyboard", async ({ page }) => {
  await page.goto("/mcp");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to main content" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
});

test("the graph exposes course relationships as text", async ({ page }) => {
  await page.goto("/prereqs?course=ICS311&campus=University%20of%20Hawaii%20at%20Manoa&depth=2");
  const relationships = page.locator("details").filter({ hasText: "Relationships in this graph" });
  await relationships.locator("summary").press("Enter");
  await expect(relationships.getByRole("listitem").filter({ hasText: "ICS 311 requires ICS 211" })).toBeVisible();
  await expect(relationships.getByRole("listitem").filter({ hasText: "ICS 211 requires ICS 111" })).toBeVisible();
});

test("mobile navigation supports keyboard, dismissal, and page changes", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/");
  const trigger = page.locator("#mobile-menu summary");
  const nav = page.getByRole("navigation", { name: "Main navigation" });
  await expect(nav).toHaveCount(0);
  await trigger.press("Enter");
  await expect(nav.getByRole("link")).toHaveCount(4);
  await page.keyboard.press("Tab");
  await expect(nav.getByRole("link", { name: "Search" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(nav).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await trigger.press("Space");
  await nav.getByRole("link", { name: "MCP" }).click();
  await expect(page).toHaveURL(/\/mcp$/);
  await expect(nav).toHaveCount(0);
  await trigger.click();
  await expect(nav.locator('[aria-current="page"]')).toHaveText("MCP");
  await page.getByRole("contentinfo").click();
  await expect(nav).toHaveCount(0);
  await page.setViewportSize({ width: 1024, height: 768 });
  await expect(trigger).toBeHidden();
  await expect(nav.getByRole("link")).toHaveCount(4);
});
