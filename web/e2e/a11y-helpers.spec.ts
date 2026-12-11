import { expect, test } from "@playwright/test";
import { contrastRatio, textContrast, boundaryContrast, focusIndicator } from "./a11y-helpers";

test("contrastRatio follows the WCAG formula for any CSS colour", async ({ page }) => {
  await page.goto("/mcp");
  expect(await contrastRatio(page, "#000", "#fff")).toBeCloseTo(21, 1);
  expect(await contrastRatio(page, "rgb(22, 163, 74)", "#ffffff")).toBeCloseTo(3.3, 1);
  // Tailwind v4 colours compute to oklch(); green-600 is the same 3.3:1 colour.
  expect(await contrastRatio(page, "oklch(0.627 0.194 149.214)", "#fff")).toBeLessThan(4.5);
});

test("textContrast reads computed text colour over the composited background", async ({ page }) => {
  await page.goto("/mcp");
  expect(await textContrast(page.getByRole("heading", { level: 1 }))).toBeGreaterThan(15);
  await page.evaluate(() => {
    const d = document.createElement("div");
    d.id = "probe";
    d.style.cssText = "background: rgba(0,0,0,0.5); opacity: 1";
    d.innerHTML = '<span style="color: rgba(255,255,255,0.5)">probe</span>';
    document.querySelector("main")!.prepend(d);
  });
  // white@50% over (black@50% over white) = rgb(191) on rgb(128) ≈ 2.2:1
  expect(await textContrast(page.locator("#probe span"))).toBeCloseTo(2.2, 0);
});

test("boundaryContrast and focusIndicator measure UI boundaries", async ({ page }) => {
  await page.goto("/mcp");
  await page.evaluate(() => {
    document.querySelector("main")!.insertAdjacentHTML(
      "afterbegin",
      '<input id="probe-in" style="border: 1px solid #767676; outline: none">' +
        '<button id="probe-btn" style="outline: none; box-shadow: none">x</button>',
    );
  });
  expect(await boundaryContrast(page.locator("#probe-in"))).toBeCloseTo(4.54, 1);
  const none = await focusIndicator(page.locator("#probe-btn"));
  expect(none.visible).toBe(false);
  const ring = await focusIndicator(page.getByRole("link", { name: "Model Context Protocol" }));
  expect(ring.visible).toBe(true);
  expect(ring.contrast).toBeGreaterThanOrEqual(3);
});
