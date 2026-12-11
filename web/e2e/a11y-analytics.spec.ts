import { expect, test, type Page } from "@playwright/test";
import { THEMES, contrastRatio, textContrast } from "./a11y-helpers";
import { DELIVERY_PALETTE, TREND_PALETTE } from "../src/components/analytics/palette";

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

for (const colorScheme of THEMES) {
  test.describe(colorScheme, () => {
    test.use({ colorScheme });

    test("F-02: every series colour has at least 3:1 against the chart background", async ({ page }) => {
      await page.goto("/analytics?range=all");
      const chart = page.getByRole("application", { name: "University enrollment trend" });
      await expect(chart).toBeVisible();
      // The first opaque background behind the plot (the page background today).
      const background = await chart.evaluate((el) => {
        for (let e: Element | null = el; e; e = e.parentElement) {
          const c = getComputedStyle(e).backgroundColor;
          if (c !== "rgba(0, 0, 0, 0)" && c !== "transparent") return c;
        }
        return getComputedStyle(document.documentElement).backgroundColor;
      });
      for (const colour of new Set([...TREND_PALETTE, ...DELIVERY_PALETTE])) {
        expect(await contrastRatio(page, colour, background), `${colour} on ${background}`).toBeGreaterThanOrEqual(3);
      }
    });

    test("F-02: stacked bands: soft fills with full-colour edges in light mode, opaque 3:1 fills with separators in dark", async ({ page }) => {
      await page.goto("/analytics?range=all");
      for (const name of ["University enrollment trend", "Delivery-mode shift"]) {
        const card = chartCard(page, name);
        const bands = card.locator("path.recharts-area-area");
        await expect(bands.first()).toBeVisible();
        const marks = await bands.evaluateAll((paths) => paths.map((path) => {
          const cs = getComputedStyle(path);
          let background = "";
          for (let e: Element | null = path; e && !background; e = e.parentElement) {
            const c = getComputedStyle(e).backgroundColor;
            if (c !== "rgba(0, 0, 0, 0)" && c !== "transparent") background = c;
          }
          const edge = path.parentElement!.querySelector("path.recharts-area-curve");
          return { fill: cs.fill, opacity: Number(cs.fillOpacity) * Number(cs.opacity), background, edge: edge ? getComputedStyle(edge).stroke : "" };
        }));
        expect(marks.length).toBeGreaterThan(0);
        for (const mark of marks) {
          if (colorScheme === "light") {
            // Soft fills (WCAG 1.4.11 rests on the data table that follows each chart);
            // each band's edge is its own colour at full strength, at least 3:1 on the card.
            expect(mark.opacity, `${name} ${mark.fill}`).toBeLessThan(1);
            expect(mark.edge, `${name} edge`).toBe(mark.fill);
            expect(await contrastRatio(page, mark.edge, mark.background), `${name} ${mark.edge} on ${mark.background}`).toBeGreaterThanOrEqual(3);
          } else {
            expect(mark.opacity, `${name} ${mark.fill}`).toBe(1);
            expect(await contrastRatio(page, mark.fill, mark.background), `${name} ${mark.fill} on ${mark.background}`).toBeGreaterThanOrEqual(3);
            // Neighbouring bands can't all contrast with each other; a separator line in the background colour divides them.
            expect(await contrastRatio(page, mark.fill, mark.edge), `${name} ${mark.fill} vs separator ${mark.edge}`).toBeGreaterThanOrEqual(3);
          }
        }
      }
    });

    for (const [size, viewport] of [["desktop", { width: 1280, height: 900 }], ["phone", { width: 390, height: 844 }]] as const) {
    test(`stacked-chart tooltips show each series' colour square (${size})`, async ({ page }) => {
      await page.setViewportSize(viewport);
      // The fixture has few series; add long-named ones so the tooltip uses its
      // many-series (more than 8) layout, as on the real site.
      for (const api of ["university-trend", "delivery-mode"]) {
        await page.route(`**/api/analytics/${api}*`, async (route) => {
          const body = await (await route.fetch()).json();
          const terms = [...new Set(body.points.map((p: { term: string }) => p.term))];
          for (const term of terms) for (let i = 1; i <= 12; i++) {
            body.points.push({ ...body.points.find((p: { term: string }) => p.term === term), facetValue: `Long series name number ${i} Community College` });
          }
          await route.fulfill({ json: body });
        });
      }
      await page.goto("/analytics?range=all");
      for (const name of ["University enrollment trend", "Delivery-mode shift"]) {
        const card = chartCard(page, name);
        const chart = card.getByRole("application");
        await chart.focus();
        await page.keyboard.press("ArrowRight");
        const rows = card.locator(".recharts-tooltip-wrapper li").filter({ has: page.locator("span[aria-hidden]") });
        await expect(rows.first()).toBeVisible();
        const squares = await rows.evaluateAll((items) => items.map((li) => ({
          name: li.querySelector(".text-muted-foreground")?.textContent?.trim() ?? "",
          color: getComputedStyle(li.querySelector("span[aria-hidden]")!).backgroundColor,
          drawn: li.querySelector("span[aria-hidden]")!.getBoundingClientRect().width > 0,
          card: (() => { let e: Element | null = li; while (e) { const c = getComputedStyle(e).backgroundColor; if (c !== "rgba(0, 0, 0, 0)") return c; e = e.parentElement; } return ""; })(),
        })));
        expect(squares.length).toBeGreaterThan(0);
        for (const square of squares) {
          expect(square.drawn, `${name}: ${square.name} square is shown`).toBe(true);
          expect(square.color, `${name}: ${square.name}`).not.toBe(square.card);
          expect(await contrastRatio(page, square.color, square.card), `${name}: ${square.name}`).toBeGreaterThanOrEqual(3);
        }
        // The card fits the screen sideways, so no row is cut off.
        const panel = await card.locator(".recharts-tooltip-wrapper > div").first().boundingBox();
        expect(panel!.x).toBeGreaterThanOrEqual(0);
        expect(panel!.x + panel!.width).toBeLessThanOrEqual(viewport.width);
        await page.keyboard.press("Escape");
      }
    });
    }

    test("F-03: chart ticks and legend labels meet minimum text contrast", async ({ page }) => {
      await page.goto("/analytics?range=all");
      for (const name of TREND_HEADINGS) {
        const card = chartCard(page, name);
        const ticks = card.locator(".recharts-cartesian-axis-tick-value");
        await expect(ticks.first()).toBeVisible();
        for (const label of await ticks.all()) {
          expect.soft(await textContrast(label), `${name} axis tick`).toBeGreaterThanOrEqual(4.5);
        }
      }
      const card = chartCard(page, "Course enrollment over time");
      for (const name of ["Enrolled", "Capacity"]) {
        const label = card.locator(".recharts-legend-wrapper").getByText(name, { exact: true });
        expect.soft(await textContrast(label), name).toBeGreaterThanOrEqual(4.5);
      }
    });

    test("F-04: zero counts meet minimum text contrast", async ({ page }) => {
      await page.goto("/analytics?term=202710");
      const zero = page.getByRole("table", { name: "Class meetings by day of week and start hour" })
        .getByRole("cell", { name: "0", exact: true }).first();
      await expect(zero).toBeVisible();
      expect(await textContrast(zero)).toBeGreaterThanOrEqual(4.5);
    });
  });
}

test("F-02: the capacity line has a dash pattern", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/analytics?range=all");
  const lines = chartCard(page, "Course enrollment over time").locator(".recharts-line-curve");
  await expect(lines).toHaveCount(2);
  await expect(lines.and(page.locator('[stroke="#2563eb"]'))).toHaveCSS("stroke-dasharray", "none");
  await expect(lines.and(page.locator('[stroke="#16a34a"]'))).not.toHaveCSS("stroke-dasharray", "none");
  const card = chartCard(page, "Course enrollment over time");
  await expect(card.getByRole("img", { name: "Capacity legend icon" }).locator("line"))
    .toHaveAttribute("stroke-dasharray", "5 4");
  await expect(card.getByRole("img", { name: "Enrolled legend icon" }).locator("line"))
    .toHaveCSS("stroke-dasharray", "none");
});

test("F-05: a chart tooltip keeps its values when hovered and dismisses on Escape", async ({ page }) => {
  await page.goto("/analytics?range=all");
  const card = chartCard(page, "University enrollment trend");
  await card.getByRole("application").hover({ position: { x: 190, y: 100 } });
  const tooltip = card.locator(".recharts-tooltip-wrapper > div");
  await expect(tooltip).toBeVisible();
  const original = await tooltip.textContent();
  expect(original).toContain("University of Hawaii at Manoa");
  const row = await tooltip.locator("li").first().boundingBox();
  expect(row).not.toBeNull();
  await page.mouse.move(row!.x + row!.width / 2, row!.y + row!.height / 2);
  await expect(tooltip).toBeVisible();
  await expect(tooltip).toHaveText(original!);
  expect(await tooltip.evaluate((panel, point) =>
    panel.contains(document.elementFromPoint(point.x, point.y)),
    { x: row!.x + row!.width / 2, y: row!.y + row!.height / 2 })).toBeTruthy();
  await page.keyboard.press("Escape");
  await expect(tooltip).toBeHidden();
});

test("F-01: keyboard navigation announces the active term and values", async ({ page }) => {
  await page.goto("/analytics?range=all");
  const chart = page.getByRole("application", { name: "University enrollment trend" });
  await chart.focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("status").filter({ hasText: /Fall 2026.*University of Hawaii at Manoa/ })).toBeAttached();
});

test("F-06: the tooltip goes out of view when its chart is scrolled off screen", async ({ page }) => {
  await page.goto("/analytics?range=all");
  const card = chartCard(page, "Delivery-mode shift");
  const chart = card.getByRole("application");
  const tooltip = card.locator(".recharts-tooltip-wrapper > div");
  await chart.focus();
  await page.keyboard.press("ArrowRight");
  await expect(tooltip).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(chart).toBeFocused();
  await expect(tooltip).toBeHidden();
});

const tooltipModes = [
  { name: "phone", viewport: { width: 320, height: 640 }, deviceScaleFactor: 1 },
  { name: "200% page zoom", viewport: { width: 640, height: 400 }, deviceScaleFactor: 2 },
  { name: "phone with text spacing", viewport: { width: 320, height: 640 }, deviceScaleFactor: 1, spacing: true },
  { name: "200% text size", viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, textZoom: true },
];

for (const mode of tooltipModes) {
  test.describe(mode.name, () => {
    test.use({ viewport: mode.viewport, deviceScaleFactor: mode.deviceScaleFactor });

    test("F-06: all 22 delivery-mode tooltip rows fit", async ({ page }) => {
      const categories = Array.from({ length: 22 }, (_, index) =>
        `Instruction ${index + 1} ${index % 2 ? "and Directed Study" : ""}`.trim());
      await page.route("**/api/analytics/delivery-mode", (route) => route.fulfill({
        json: {
          points: ["202610", "202710"].flatMap((term) => categories.map((facetValue, index) => ({
            term, facetValue, enrollment: 0, sections: index + 1,
          }))),
        },
      }));
      await page.goto("/analytics?range=all");
      if (mode.spacing) {
        await page.addStyleTag({
          content: "*{line-height:1.5!important;letter-spacing:.12em!important;word-spacing:.16em!important}p{margin-bottom:2em!important}",
        });
      }
      if (mode.textZoom) await page.addStyleTag({ content: "html{font-size:200%!important}" });
      const card = chartCard(page, "Delivery-mode shift");
      await card.getByRole("application").focus();
      await page.keyboard.press("ArrowRight");
      const rows = card.locator(".recharts-tooltip-wrapper li");
      await expect(rows).toHaveCount(22);
      await expect.poll(() => rows.evaluateAll((items) => items.every((item) => {
        const rect = item.getBoundingClientRect();
        const epsilon = 1;
        if (rect.left < -epsilon || rect.top < -epsilon ||
            rect.right > innerWidth + epsilon || rect.bottom > innerHeight + epsilon) return false;
        for (let parent = item.parentElement; parent; parent = parent.parentElement) {
          const { overflowX, overflowY } = getComputedStyle(parent);
          const bounds = parent.getBoundingClientRect();
          if (/hidden|clip|auto|scroll/.test(overflowX) &&
              (rect.left < bounds.left - epsilon || rect.right > bounds.right + epsilon)) return false;
          if (/hidden|clip|auto|scroll/.test(overflowY) &&
              (rect.top < bounds.top - epsilon || rect.bottom > bounds.bottom + epsilon)) return false;
        }
        return true;
      }))).toBe(true);
    });
  });
}

test("F-05: moving the pointer across a chart still changes the tooltip's term", async ({ page }) => {
  // A dense tooltip (22 series, as in the real delivery-mode data) is wide
  // enough to sit under the pointer; it must not block scrubbing.
  const categories = Array.from({ length: 22 }, (_, index) => `Instruction ${index + 1}`);
  // Seven codes inside the fixture's term range, so "All terms" plots all seven.
  const terms = ["202610", "202620", "202630", "202640", "202650", "202660", "202710"];
  await page.route("**/api/analytics/delivery-mode", (route) => route.fulfill({
    json: { points: terms.flatMap((term) => categories.map((facetValue, index) => ({ term, facetValue, enrollment: 0, sections: index + 1 }))) },
  }));
  await page.goto("/analytics?range=all");
  const card = chartCard(page, "Delivery-mode shift");
  const chart = card.getByRole("application");
  await chart.scrollIntoViewIfNeeded();
  const box = (await chart.boundingBox())!;
  const y = box.y + box.height / 2;
  const header = card.locator(".recharts-tooltip-wrapper .font-medium").first();
  const seen = new Set<string>();
  for (let x = box.x + box.width * 0.15; x <= box.x + box.width * 0.85; x += 12) {
    await page.mouse.move(x, y);
    seen.add((await header.textContent().catch(() => "")) ?? "");
  }
  const scrubbed = await header.textContent();
  // Arriving at the same point from outside the chart shows that point's term.
  await page.mouse.move(0, 0);
  await page.mouse.move(box.x + box.width * 0.85, y);
  await expect(header).toBeVisible();
  expect(scrubbed).toBe(await header.textContent());
  // The sweep (15%–85% of the width) passes the middle five of the seven terms.
  expect(seen.size).toBeGreaterThanOrEqual(5);
});

test("4.1.3: a failed chart request is announced as an error, not shown as No data", async ({ page }) => {
  await page.route("**/api/analytics/university-trend?*", (route) => route.fulfill({ status: 503, contentType: "application/json", body: '{"error":"offline"}' }));
  await page.goto("/analytics?range=all");
  const card = chartCard(page, "University enrollment trend");
  await expect(card.getByRole("alert")).toHaveText("Couldn't load this chart. Try again later.");
  await expect(card.getByText("No data.")).toHaveCount(0);
  // The other charts are unaffected.
  await expect(chartCard(page, "Delivery-mode shift").getByRole("application")).toBeVisible();
});

test("4.1.3: an empty chart says so in a status message", async ({ page }) => {
  await page.route("**/api/analytics/delivery-mode", (route) => route.fulfill({ status: 200, contentType: "application/json", body: '{"points":[]}' }));
  await page.goto("/analytics?range=all");
  await expect(chartCard(page, "Delivery-mode shift").getByRole("status")).toHaveText("No data.");
});

