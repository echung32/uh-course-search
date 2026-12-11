// WCAG 2.1 AA fixes for the search page and shared components (docs/accessibility/audit.md F-13–F-20).
import { expect, test, type Page } from "@playwright/test";
import { THEMES, boundaryContrast, textContrast } from "./a11y-helpers";
import { badgeVariants } from "../src/components/ui/badge";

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

    test("F-13: the destructive badge keeps 4.5:1 while hovered", async ({ page }) => {
      await page.goto("/mcp");
      await page.evaluate((cls) => {
        document.querySelector("main")!.insertAdjacentHTML("afterbegin", `<div id="closed-badge" class="${cls}">Closed</div>`);
      }, badgeVariants({ variant: "destructive" }));
      const badge = page.locator("#closed-badge");
      expect(await textContrast(badge)).toBeGreaterThanOrEqual(4.5);
      await badge.hover();
      await page.waitForTimeout(250); // colour transition
      expect(await textContrast(badge)).toBeGreaterThanOrEqual(4.5);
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

    test("F-15: the active Attributes option and focused Rows per page option have a 3:1 indicator", async ({ page }) => {
      await page.goto(RESULTS);
      await waitForResults(page);
      const hasRing = async (option: import("@playwright/test").Locator) => {
        // Retrying: Radix moves focus between options as the pointer settles.
        await expect(option).toHaveCSS("outline-style", "solid");
        await expect(option).toHaveCSS("outline-width", "2px");
        expect(await boundaryContrast(option, "outlineColor")).toBeGreaterThanOrEqual(3);
      };
      await page.locator("#attributes").click();
      await page.getByRole("listbox", { name: "Attributes" }).waitFor();
      await page.keyboard.press("ArrowDown");
      const activeId = await page.locator('[role="combobox"][aria-activedescendant]').last().getAttribute("aria-activedescendant");
      await hasRing(page.locator(`[id="${activeId}"]`));
      await page.keyboard.press("Escape");

      await page.getByRole("combobox", { name: "Rows per page" }).click();
      await page.keyboard.press("ArrowDown");
      await hasRing(page.locator('[role="option"]:focus'));
    });
  });
}

test.describe("results table structure", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/?term=202710&subject=ICS");
    await waitForResults(page);
  });

  test("F-16: each schedule column has its own header under Schedule", async ({ page }) => {
    await expect(page.getByRole("columnheader", { name: "Schedule" })).toBeVisible();
    for (const name of ["Days", "Time", "Room", "Dates"]) {
      await expect(page.getByRole("columnheader", { name, exact: true })).toHaveCount(1);
    }
    // A schedule cell is announced under its own column header.
    const row = page.getByRole("row").filter({ hasText: "10005" });
    const headerOf = async (testId: string) =>
      row.getByTestId(testId).evaluate((td) => {
        const table = td.closest("table")!;
        const x = td.getBoundingClientRect().left + 1;
        const ths = [...table.querySelectorAll("thead tr:last-child th")];
        return ths.find((th) => {
          const r = th.getBoundingClientRect();
          return r.left <= x && x <= r.right;
        })?.textContent;
      });
    expect(await headerOf("schedule-days")).toBe("Days");
    expect(await headerOf("schedule-dates")).toBe("Dates");
  });

  test("F-16: no Dates column when no meeting on the page has dates to show", async ({ page }) => {
    // CRN 10004 (ICS 211) meets on the term's usual dates, so its Dates cell
    // would be empty: the page drops the column and its header.
    await page.goto("/?term=202710&crn=10004");
    await expect(page.getByText(/of 1 sections/)).toBeVisible();
    for (const name of ["Days", "Time", "Room"]) {
      await expect(page.getByRole("columnheader", { name, exact: true })).toHaveCount(1);
    }
    await expect(page.getByRole("columnheader", { name: "Dates", exact: true })).toHaveCount(0);
    await expect(page.getByTestId("schedule-dates")).toHaveCount(0);
    await expect(page.getByRole("columnheader", { name: "Schedule" })).toHaveAttribute("colspan", "3");
  });

  test("F-16: multi-meeting lines are numbered for screen readers, visible text unchanged", async ({ page }) => {
    const row = page.getByRole("row").filter({ hasText: "10005" });
    const time = row.getByTestId("schedule-time");
    await expect(time).toHaveText(/Meeting 1:.*10:30–11:20 AM.*Meeting 2:.*6:00–7:50 PM.*Meeting 3:/);
    // What a sighted user sees: the cell's lines without the visually hidden numbering.
    const visible = await time.evaluate((el) => {
      const copy = el.cloneNode(true) as HTMLElement;
      copy.querySelectorAll(".sr-only").forEach((n) => n.remove());
      return [...copy.querySelectorAll('[data-testid="meeting-part"]')].map((n) => n.textContent).join(" | ");
    });
    expect(visible).toBe("10:30–11:20 AM | 6:00–7:50 PM | —");
    // A blank slot (no set days for the online meeting) gets no number of its own.
    await expect(row.getByTestId("schedule-days")).toHaveText(/^Meeting 1:\s*MWF\s*Meeting 2:\s*T$/);
    // A single-meeting row is not numbered.
    await expect(page.getByRole("row").filter({ hasText: "10004" }).getByTestId("schedule-time")).not.toContainText("Meeting");
  });

  test("F-17: section status is visible text, and the first column header is named", async ({ page }) => {
    const row = page.getByRole("row").filter({ hasText: "10005" });
    await expect(row.getByTestId("section-status")).toBeVisible();
    await expect(row.getByTestId("section-status")).toHaveText(/^(Open|Waitlist|Closed)$/);
    await expect(page.getByRole("columnheader", { name: "Details" })).toHaveCount(1);
  });
});

test.describe("announcements and input errors", () => {
  test("F-18: the results status says Searching… while a search runs", async ({ page }) => {
    await page.goto(RESULTS);
    await waitForResults(page);
    await page.route("**/api/search?**", async (route) => {
      await new Promise((r) => setTimeout(r, 1500));
      await route.continue();
    });
    await page.getByLabel("Course Number").fill("211");
    await page.getByLabel("Course Number").press("Enter");
    await expect(page.getByRole("status")).toHaveText("Searching…");
    await waitForResults(page);
  });

  test("F-19: a coverage load failure is announced as an alert", async ({ page }) => {
    await page.route("**/api/coverage?**", (route) => route.fulfill({ status: 503, contentType: "application/json", body: '{"error":"Coverage unavailable"}' }));
    await page.goto("/?term=202710&subject=ICS");
    await waitForResults(page);
    await page.getByRole("button", { name: "Freshness" }).click();
    await expect(page.getByRole("dialog").getByRole("alert")).toBeVisible();
  });

  test("F-20: a malformed CRN is flagged on the field and not searched", async ({ page }) => {
    await page.goto(RESULTS);
    await waitForResults(page);
    const crnRequests: string[] = [];
    page.on("request", (r) => {
      if (r.url().includes("/api/search") && r.url().includes("crn=")) crnRequests.push(r.url());
    });
    const crn = page.getByLabel("CRN", { exact: true });
    await crn.fill("abc");
    await crn.press("Enter");
    await expect(crn).toHaveAttribute("aria-invalid", "true");
    await expect(crn).toHaveAccessibleDescription(/Enter a 5-digit CRN/);
    await expect(page.getByText("Enter a 5-digit CRN, e.g. 71843.")).toBeVisible();
    expect(crnRequests).toEqual([]);
    // Fixing the value clears the error.
    await crn.fill("10005");
    await expect(crn).not.toHaveAttribute("aria-invalid", "true");
    await expect(page.getByText("Enter a 5-digit CRN, e.g. 71843.")).toHaveCount(0);
  });

  test("F-20: submitting from the Search button moves focus to the flagged CRN field", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto(RESULTS);
    await waitForResults(page);
    const crn = page.getByLabel("CRN", { exact: true });
    await crn.fill("abc");
    await page.getByRole("button", { name: "Search", exact: true }).focus();
    await page.keyboard.press("Enter");
    await expect(crn).toBeFocused();
    await expect(crn).toHaveAccessibleDescription(/Enter a 5-digit CRN/);
    await expect(page.getByText("Enter a 5-digit CRN, e.g. 71843.")).toBeInViewport();
  });

  test("F-20: the CRN error is an alert and is scrolled into view on a short screen", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 400 });
    await page.goto(RESULTS);
    await waitForResults(page);
    const crn = page.getByLabel("CRN", { exact: true });
    await crn.fill("abc");
    // Park the field at the bottom edge, so anything rendered under it is off screen.
    await crn.evaluate((el) => el.scrollIntoView({ block: "end" }));
    await crn.press("Enter");
    const error = page.locator("#crn-error");
    await expect(error).toHaveAttribute("role", "alert");
    await expect(error).toBeInViewport({ ratio: 1 });
  });

  test("F-20: a whitespace-only CRN in a link is treated as no CRN", async ({ page }) => {
    await page.goto("/?term=202710&subject=ICS&crn=%20%20");
    await waitForResults(page);
    await expect(page.getByLabel("CRN", { exact: true })).not.toHaveAttribute("aria-invalid", "true");
  });

  test("F-20: a malformed CRN in a shared link is flagged, not searched", async ({ page }) => {
    const crnRequests: string[] = [];
    page.on("request", (r) => {
      if (r.url().includes("/api/search") && r.url().includes("crn=")) crnRequests.push(r.url());
    });
    await page.goto("/?term=202710&crn=abc");
    const crn = page.getByLabel("CRN", { exact: true });
    await expect(crn).toHaveValue("abc");
    await expect(crn).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByText("Enter a 5-digit CRN, e.g. 71843.")).toBeVisible();
    await expect(page.getByText("No results found")).toHaveCount(0);
    expect(crnRequests).toEqual([]);
  });

  test("F-20: going Back to a malformed-CRN link mid-search shows the field error, not a request error", async ({ page }) => {
    await page.goto("/?term=202710&crn=abc");
    const crn = page.getByLabel("CRN", { exact: true });
    await expect(crn).toHaveAttribute("aria-invalid", "true");
    await page.route("**/api/search?**", async (route) => {
      await new Promise((r) => setTimeout(r, 2000));
      await route.continue().catch(() => {});
    });
    await crn.fill("");
    await page.getByLabel("Course Number").fill("311");
    await page.getByLabel("Course Number").press("Enter");
    await expect(page).toHaveURL(/courseNumber=311/);
    await page.goBack(); // the 311 search is still in flight
    await expect(page).toHaveURL(/crn=abc/);
    await page.waitForTimeout(500);
    await expect(page.getByRole("alert").filter({ hasText: /abort/i })).toHaveCount(0);
    await expect(page.getByRole("status")).not.toHaveText("Searching…");
  });

  test("X-14: a focused field is not hidden under the sticky header", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto(RESULTS);
    await waitForResults(page);
    // Park the CRN field just below the header with Course Number scrolled up
    // behind it, then Shift+Tab back: sequential focus scrolls to the nearest
    // edge, i.e. the top of the viewport, where the sticky header sits.
    const headerHeight = await page.locator("body > header").evaluate((h) => h.getBoundingClientRect().height);
    await page.getByLabel("CRN", { exact: true }).evaluate((el, top) => {
      window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - top - 4);
      (el as HTMLElement).focus({ preventScroll: true });
    }, headerHeight);
    for (let i = 0; i < 5 && !(await page.getByLabel("Course Number").evaluate((el) => el === document.activeElement)); i++) {
      await page.keyboard.press("Shift+Tab");
    }
    await expect(page.getByLabel("Course Number")).toBeFocused();
    const headerBottom = await page.locator("body > header").evaluate((h) => h.getBoundingClientRect().bottom);
    // Polled: under load WebKit finishes the focus scroll after the key press
    // returns. Without the fix the settled position is still under the header.
    await expect.poll(() => page.getByLabel("Course Number").evaluate((el) => el.getBoundingClientRect().top))
      .toBeGreaterThanOrEqual(headerBottom);
  });
});
