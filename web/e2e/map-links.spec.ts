// A class's room opens its building in Google or Apple Maps, from the results
// table and from the detail dialog. CRN 10005 (ICS 311) meets in POST 318A, in
// KELLER 101 (not a real Banner code, so no pin) and online.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { mapLinks } from "../src/lib/mapLinks";

const POST = mapLinks("POST", "318A")!;

async function expectPostLinks(page: Page) {
  const menu = page.getByRole("dialog", { name: POST.name });
  const google = menu.getByRole("link", { name: "Open in Google Maps" });
  const apple = menu.getByRole("link", { name: "Open in Apple Maps" });
  await expect(google).toHaveAttribute("href", POST.google);
  await expect(apple).toHaveAttribute("href", POST.apple);
  for (const link of [google, apple]) {
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  }
  return { menu, google };
}

test("a room in the results table opens in maps without expanding the row", async ({ page, context }) => {
  // The map sites themselves are out of scope (and off limits to the suite).
  await context.route(/google\.com|apple\.com/, (route) => route.fulfill({ body: "map" }));
  await page.goto("/?term=202710&subject=ICS");
  const row: Locator = page.getByRole("row").filter({ hasText: "10005" });
  const details = row.getByRole("button", { name: /^Details for/ });

  await row.getByRole("button", { name: "POST 318A: open in maps" }).click();
  const { google } = await expectPostLinks(page);
  await expect(details).toHaveAttribute("aria-expanded", "false");

  const opened = page.waitForEvent("popup");
  await google.click();
  await (await opened).close();
  await expect(details).toHaveAttribute("aria-expanded", "false");
});

test("rooms without a known place stay plain text", async ({ page }) => {
  await page.goto("/?term=202710&subject=ICS");
  const rooms = page.getByRole("row").filter({ hasText: "10005" }).getByTestId("schedule-room");
  await expect(rooms).toContainText("KELLER 101");
  await expect(rooms).toContainText("ONLINE ASYNC");
  await expect(rooms.getByRole("button")).toHaveCount(1); // POST 318A only
});

for (const [size, width] of [["desktop", 1280], ["phone", 320]] as const) {
  test(`the detail dialog's location opens in maps; Escape closes only the menu (${size})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/?term=202710&view=10005");
    const dialog = page.getByRole("dialog").filter({ hasText: "CRN 10005" });
    await dialog.getByRole("button", { name: /318A: open in maps$/ }).click();
    const { menu } = await expectPostLinks(page);

    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
  });
}
