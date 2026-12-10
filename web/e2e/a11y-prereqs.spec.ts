import { expect, test, type Page } from "@playwright/test";
import { focusIndicator, textContrast, THEMES } from "./a11y-helpers";

const GRAPH_URL = "/prereqs?course=ICS311&campus=" + encodeURIComponent("University of Hawaii at Manoa");
const LONG_TITLE = "Introduction to Literature: Culture and Literature";

async function useLongUnavailableTitle(page: Page) {
  await page.route("**/api/prereqs?*", async (route) => {
    const response = await route.fetch();
    const graph = await response.json();
    graph.nodes = graph.nodes.map((node: { id: string }) => node.id === "ICS211"
      ? { ...node, title: LONG_TITLE, offered: false }
      : node);
    await route.fulfill({ response, json: graph });
  });
}

test("F-07: the first graph tab stop is a course and relationships stay in the list", async ({ page }) => {
  await page.goto(GRAPH_URL);
  const canvas = page.getByTestId("prereq-canvas");
  await expect(canvas.locator(".react-flow__node").first()).toBeVisible();
  await page.getByRole("combobox", { name: "Depth" }).focus();
  await page.keyboard.press("Tab");
  await expect(canvas.locator(".react-flow__node:focus")).toHaveCount(1);
  await expect(canvas.locator(".react-flow__edge[tabindex='0']")).toHaveCount(0);
  await page.getByText("Relationships in this graph", { exact: true }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "ICS 311 requires ICS 211" })).toBeVisible();
});

for (const colorScheme of THEMES) {
  test.describe(colorScheme, () => {
    test.use({ colorScheme });

    test("F-07: the course focus outline is visible and meets contrast", async ({ page }) => {
      await page.goto(GRAPH_URL);
      const node = page.getByRole("button", { name: /^ICS 211/ });
      await expect(node).toBeVisible();
      const indicator = await focusIndicator(node);
      expect(indicator.visible).toBeTruthy();
      expect(indicator.contrast).toBeGreaterThanOrEqual(3);
      await expect(node).toHaveCSS("outline-width", "2px");
    });

    test("F-08: the unavailable label meets text contrast", async ({ page }) => {
      await useLongUnavailableTitle(page);
      await page.goto(GRAPH_URL);
      const label = page.getByText("not offered this term", { exact: true }).first();
      await expect(label).toBeVisible();
      expect(await textContrast(label)).toBeGreaterThanOrEqual(4.5);
    });

    test("F-09: the React Flow attribution meets text contrast", async ({ page }) => {
      await page.goto(GRAPH_URL);
      const link = page.getByTestId("prereq-canvas").locator(".react-flow__attribution a");
      await expect(link).toHaveText("React Flow");
      expect(await textContrast(link)).toBeGreaterThanOrEqual(4.5);
    });
  });
}

test("F-10: move a node with the arrows and re-center with Enter", async ({ page }) => {
  await page.goto(GRAPH_URL);
  const node = page.getByRole("button", { name: /^ICS 211/ });
  await expect(node).toBeVisible();
  await node.focus();
  const position = () => node.evaluate((el) => {
    const matrix = new DOMMatrixReadOnly(getComputedStyle(el).transform);
    return [matrix.m41, matrix.m42];
  });
  const [x, y] = await position();
  await page.keyboard.press("ArrowRight");
  await expect.poll(position).toEqual([x + 10, y]);
  const announcement = page.getByRole("status").filter({ hasText: /^ICS 211 moved/ });
  await expect(announcement).toContainText(`Position ${Math.round(x + 10)}, ${Math.round(y)}.`);
  await page.keyboard.press("Shift+ArrowUp");
  await expect.poll(position).toEqual([x + 10, y - 50]);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/course=ICS211/);
  await expect(node).toBeFocused();
});

test("F-10: a node moved by keyboard stays inside the visible canvas", async ({ page }) => {
  await page.goto(GRAPH_URL);
  const node = page.getByRole("button", { name: /^ICS 311/ });
  await expect(node).toBeVisible();
  await node.focus();
  // Far enough to leave the 620px-tall, page-wide canvas in either direction.
  for (let i = 0; i < 40; i++) await page.keyboard.press("Shift+ArrowRight");
  for (let i = 0; i < 20; i++) await page.keyboard.press("Shift+ArrowDown");
  await expect(node).toBeFocused();
  const inside = () => node.evaluate((el) => {
    const n = el.getBoundingClientRect();
    const c = el.closest('[data-testid="prereq-canvas"]')!.getBoundingClientRect();
    return n.left >= c.left && n.right <= c.right && n.top >= c.top && n.bottom <= c.bottom;
  });
  await expect.poll(inside).toBe(true);
});

test("F-11: a long title fits on keyboard focus and hover", async ({ page }) => {
  await useLongUnavailableTitle(page);
  await page.goto(GRAPH_URL);
  const node = page.getByRole("button", { name: /^ICS 211/ });
  await expect(node).toBeVisible();
  const title = node.getByText(LONG_TITLE, { exact: true });
  const clipped = () => title.evaluate((el) => el.scrollWidth > el.clientWidth);
  expect(await clipped()).toBeTruthy();
  await node.focus();
  await expect.poll(clipped).toBeFalsy();
  await page.getByRole("combobox", { name: "Depth" }).focus();
  await expect.poll(clipped).toBeTruthy();
  await node.hover();
  await expect.poll(clipped).toBeFalsy();
});

test("F-12: a failed campus request is announced separately from empty data", async ({ page }) => {
  await page.goto(GRAPH_URL);
  const canvas = page.getByTestId("prereq-canvas");
  await expect(canvas.getByRole("button", { name: /^ICS 311/ })).toBeVisible();
  const campus = page.getByRole("combobox", { name: "Campus", exact: true });
  let status = 503;
  await page.route("**/api/prereqs?*", (route) => route.fulfill({
    status,
    json: status === 503
      ? { error: "Unavailable" }
      : { term: "202710", roots: [], nodes: [], edges: [], ast: null },
  }));

  await campus.press("Enter");
  await page.getByRole("option", { name: "University of Hawaii at Hilo" }).click();
  await expect(canvas.getByRole("alert")).toHaveText("Couldn't load the prerequisite graph. Try again later.");
  await expect(canvas.getByText("No prerequisite data for this course.")).toHaveCount(0);
  await expect(page.getByText(/loaded in \d+ ms/)).toHaveCount(0);
  await expect(campus).toBeFocused();

  status = 200;
  await campus.press("Enter");
  await page.getByRole("option", { name: "University of Hawaii at Manoa" }).click();
  await expect(canvas.getByText("No prerequisite data for this course.")).toBeVisible();
  await expect(canvas.getByRole("alert")).toBeEmpty();
});

test("4.1.3: an empty graph says so in a status message", async ({ page }) => {
  await page.route("**/api/prereqs?*", async (route) => {
    const response = await route.fetch();
    const graph = await response.json();
    await route.fulfill({ response, json: { ...graph, nodes: [], edges: [] } });
  });
  await page.goto(GRAPH_URL);
  await expect(page.getByTestId("prereq-canvas").getByRole("status")).toHaveText("No prerequisite data for this course.");
});

