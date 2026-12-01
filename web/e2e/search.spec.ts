import { test, expect, type Page } from "@playwright/test";

// These tests drive the real Astro SSR app against a seeded local DB (see
// e2e/global-setup.ts) — searches are served from the database, not the live
// SIS. The Banner-facing ingestion path (incl. the resetDataForm regression
// guard) is covered separately in ingest.spec.ts.

/** Reads the "Showing X–Y of N sections" summary into the section count N. */
async function totalSections(page: Page): Promise<number> {
  const summary = page.getByText(/of \d+ sections/);
  await expect(summary).toBeVisible();
  const text = (await summary.textContent()) ?? "";
  const match = /of (\d+) sections/.exec(text);
  return match ? Number(match[1]) : 0;
}

// Each combobox's search box has a distinct placeholder — used to target the
// right cmdk input even while a previous popover is still animating closed.
const COMBO_PLACEHOLDER: Record<string, string> = {
  term: "Search terms",
  subject: "Search subjects",
  campus: "Search campuses",
  college: "Search colleges",
  department: "Search departments",
};

/**
 * Drives one of the form's Comboboxes (cmdk): open the trigger by its id, filter
 * by `query`, then select the highlighted item with Enter. The command input is
 * portalled outside the <form>, so Enter selects rather than submitting.
 */
async function pickCombobox(page: Page, triggerId: string, query: string) {
  await page.locator(`#${triggerId}`).click();
  const input = page.getByPlaceholder(COMBO_PLACEHOLDER[triggerId]);
  await input.fill(query);
  // Options load asynchronously (subject/catalog fetches), so wait for the typed
  // option to render before committing — pressing Enter against a not-yet-
  // populated list selects nothing, silently dropping the filter.
  await page.getByRole("option").filter({ hasText: query }).first().waitFor();
  await input.press("Enter");
}

async function runSearch(page: Page, subject: string, courseNumber: string) {
  // Subject is an (optional) combobox; empty query selects "All Subjects".
  await pickCombobox(page, "subject", subject || "All Subjects");

  const courseInput = page.getByLabel("Course Number");
  await courseInput.fill("");
  if (courseNumber) await courseInput.pressSequentially(courseNumber);

  const searchButton = page.getByRole("button", { name: "Search", exact: true });
  await expect(searchButton).toBeEnabled();
  await searchButton.click();
}

const selectCampus = (page: Page, label: string) =>
  pickCombobox(page, "campus", label);

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  // The Term combobox is populated from the seeded term table; wait for the app.
  await expect(page.locator("#term")).toBeVisible();
});

test("loads the course search page with a populated term", async ({ page }) => {
  await expect(page.getByRole("heading", { name: "Course Search" })).toBeVisible();
  await expect(page.locator("#term")).toContainText("Fall 2026");
});

test("a section stored without its nested lists still renders", async ({ page }) => {
  // Fall 2024 (202690) is a backfill fixture whose one section is stored as a
  // bare `{}` blob. The read path defaults the missing faculty/meeting/attribute
  // lists, so the row renders instead of crashing the island.
  await page.goto("/?term=202690");
  await expect(page.getByText(/of 1 sections/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Search", exact: true })).toBeVisible();
});

test("a render error in the results is contained — the form survives", async ({
  page,
}) => {
  // Bypass the server-side defaults with a stubbed malformed response, so the
  // table itself throws; the boundary must keep the rest of the page alive.
  await page.route("**/api/search?**", (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        totalCount: 1,
        data: [{}],
        pageOffset: 0,
        pageMaxSize: 25,
        sectionsFetchedCount: 1,
        pathMode: "search",
      }),
    })
  );
  await page.goto("/");
  await expect(page.getByRole("alert")).toContainText("couldn't be displayed");
  await expect(page.getByRole("button", { name: "Search", exact: true })).toBeVisible();

  // A fresh (well-formed) search replaces the fallback with real results.
  await page.unroute("**/api/search?**");
  await pickCombobox(page, "subject", "ICS");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByText(/of \d+ sections/)).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("subject is optional — omitting it searches all subjects", async ({ page }) => {
  // ICS only.
  await runSearch(page, "ICS", "");
  const icsOnly = await totalSections(page);
  expect(icsOnly).toBeGreaterThan(0);

  // "All Subjects" must return at least as many sections (a superset) without
  // erroring — the read path treats an empty subject as no filter.
  await runSearch(page, "", "");
  expect(await totalSections(page)).toBeGreaterThanOrEqual(icsOnly);
});

test("subject search ranks the code match above a description-only match", async ({
  page,
}) => {
  // The menu has AERO ("Aeronautics & Astronautics") and ICS. AERO sorts first
  // alphabetically and its description contains "ics", so a plain substring
  // filter would list AERO above ICS. Ranking by code must surface ICS first.
  await page.locator("#subject").click();
  await page.getByPlaceholder("Search subjects").fill("ics");
  await expect(page.getByRole("option").first()).toContainText("ICS");
});

test("subject search still matches on the full title (description text)", async ({
  page,
}) => {
  // Typing the long-form name must still find the subject — the description is a
  // lower-ranked match, not an excluded one. "Aeronautics" only matches AERO.
  await page.locator("#subject").click();
  await page.getByPlaceholder("Search subjects").fill("Aeronautics");
  await expect(page.getByRole("option").first()).toContainText("AERO");
});

test("changing term clears the subject selection", async ({ page }) => {
  // Pick a subject in the default (Fall) term.
  await pickCombobox(page, "subject", "ICS");
  await expect(page.locator("#subject")).toContainText("ICS");

  // Switching term must reset the subject to the "All Subjects" placeholder —
  // otherwise the stale value would be submitted on the next search.
  await pickCombobox(page, "term", "Spring 2026");
  await expect(page.locator("#subject")).toContainText("All Subjects");
});

test("subject search returns matching sections", async ({ page }) => {
  await runSearch(page, "ICS", "");
  // The mock catalog has 6 ICS sections total.
  expect(await totalSections(page)).toBe(6);
  await expect(page.getByRole("cell", { name: "ICS 111", exact: true }).first()).toBeVisible();
});

test("campus filter defaults to UH Manoa and widens to all campuses", async ({ page }) => {
  // Default campus is UH Manoa, so only the 6 Manoa ICS sections show — the
  // Hilo section is hidden. With the search pinned to one campus the Campus
  // column is redundant (every row would read "UHM"), so it's hidden.
  await runSearch(page, "ICS", "");
  expect(await totalSections(page)).toBe(6);
  await expect(page.getByRole("columnheader", { name: "Campus" })).toHaveCount(0);
  await expect(
    page.getByRole("cell", { name: "UHM", exact: true })
  ).toHaveCount(0);

  // Widen to all campuses → the Hilo section appears (7 total) and the Campus
  // column returns to tell the rows apart.
  await selectCampus(page, "All Campuses");
  await runSearch(page, "ICS", "");
  await expect(page.getByText(/of 7 sections/)).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Campus" })).toBeVisible();
  await expect(
    page.getByRole("cell", { name: "UHH", exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole("cell", { name: "UHM", exact: true }).first()
  ).toBeVisible();
});

test("college filter narrows results to the selected academic college", async ({ page }) => {
  // Default campus (Manoa): 6 ICS sections across courses 111/141/211 (Natural
  // Sciences) and 311 (Engineering, per the seeded catalog).
  await runSearch(page, "ICS", "");
  expect(await totalSections(page)).toBe(6);

  // Filter to College of Natural Sciences → excludes the 2 ICS 311 sections.
  await pickCombobox(page, "college", "College of Natural Sciences");
  await runSearch(page, "ICS", "");
  await expect(page.getByText(/of 4 sections/)).toBeVisible();
  await expect(page.getByRole("cell", { name: "ICS 311", exact: true })).toHaveCount(0);

  // Switch to College of Engineering → only the 2 ICS 311 sections.
  await pickCombobox(page, "college", "College of Engineering");
  await runSearch(page, "ICS", "");
  await expect(page.getByText(/of 2 sections/)).toBeVisible();
  await expect(page.getByRole("cell", { name: "ICS 311", exact: true })).toHaveCount(2);
});

test("open sections render a green status rail, not the default border gray", async ({
  page,
}) => {
  // The seeded ICS sections are all open, so their leading rail cell carries
  // `border-l-green-500`. Regression guard: an unlayered `* { border-color }`
  // reset in globals.css overrode every `border-*` color utility (Tailwind v4
  // cascade-layer trap), so the rail computed to the `--border` gray instead of
  // green — open and closed looked identical.
  await runSearch(page, "ICS", "");
  // Wait for real results (not the loading skeleton, whose cells carry no rail).
  await expect(page.getByRole("cell", { name: "ICS 111", exact: true }).first()).toBeVisible();
  const railCell = page.locator("tbody tr td.border-l-green-500").first();
  await expect(railCell).toBeVisible();

  const { actual, expectedGreen } = await railCell.evaluate((cell) => {
    // Resolve green-500 through the same getComputedStyle normalization so the
    // comparison is robust to oklch/rgb serialization differences.
    const probe = document.createElement("div");
    probe.style.borderLeftColor = "var(--color-green-500)";
    document.body.appendChild(probe);
    const expectedGreen = getComputedStyle(probe).borderLeftColor;
    probe.remove();
    return { actual: getComputedStyle(cell).borderLeftColor, expectedGreen };
  });

  expect(actual).toBe(expectedGreen);
});

test("College/Department only claim 'not backfilled' when the term truly isn't synced", async ({
  page,
}) => {
  const notBackfilled = page.getByText(
    "Not available until this term is backfilled.",
  );

  // Default term (Fall 2026) is backfilled and the default campus (Manoa) has
  // catalog rows → the College menu is populated (enabled), no message.
  await expect(page.locator("#college")).toBeEnabled();
  await expect(notBackfilled).toHaveCount(0);

  // The seeded catalog has no rows for the community colleges. Selecting one
  // empties the (campus-scoped) College/Department facets — but the term IS
  // backfilled, so the menus must NOT claim otherwise. (Regression: the message
  // keyed off facet emptiness, mislabeling Outreach/Extension terms whose campus
  // descriptions never match the menu.) Wait for the post-fetch campus note to
  // settle, then assert the misleading message is absent.
  await selectCampus(page, "Honolulu Community College");
  await expect(
    page.getByText("No colleges at the selected campus."),
  ).toBeVisible();
  await expect(notBackfilled).toHaveCount(0);

  // A genuinely un-backfilled (dynamic) term still surfaces the message.
  await pickCombobox(page, "term", "Summer 2026");
  await expect(notBackfilled.first()).toBeVisible();
});

test("expanding a section row shows catalog, lazily-fetched detail, and instructor", async ({
  page,
}) => {
  await runSearch(page, "ICS", "");
  expect(await totalSections(page)).toBe(6);

  // The first row is ICS 111 §001 (CRN 10001, tiebreak by crn). Click it to
  // expand the details panel.
  await page.getByRole("cell", { name: "ICS 111", exact: true }).first().click();

  // Catalog facts come from the seeded `course` row (read path, DB).
  await expect(
    page.getByText("College of Natural Sciences").last()
  ).toBeVisible();

  // Instructor name + email render from the section's faculty[] (email is
  // panel-only — the table column shows just the name — so it's a clean signal
  // the instructor block rendered).
  await expect(page.getByText("jane@hawaii.edu")).toBeVisible();

  // Section detail is NOT seeded — it's fetched live from the mock SIS on first
  // view and stored (lazy cache-on-miss). The mock serves a $50 fee and marks
  // CRN 10001 cross-listed with 10002.
  await expect(page.getByText("$50.00")).toBeVisible({ timeout: 15_000 });
  // CRN 10002 now also appears in the table's CRN column, so scope this to the
  // expanded panel's "Cross-listed CRNs" section.
  await expect(
    page.getByText("Cross-listed CRNs").locator("xpath=../following-sibling::div")
  ).toHaveText("10002");

  // Collapsing hides the panel again.
  await page.getByRole("cell", { name: "ICS 111", exact: true }).first().click();
  await expect(page.getByText("jane@hawaii.edu")).toHaveCount(0);
});

test("the detail panel retries a dropped request instead of spinning forever", async ({
  page,
}) => {
  // The first /api/section request dies on the wire (as a stalled or reset
  // connection would); the panel must retry on its own, not wait forever.
  let dropped = 0;
  await page.route("**/api/section?**", (route) => {
    if (dropped++ === 0) return route.abort("failed");
    return route.continue();
  });
  await runSearch(page, "ICS", "");
  await page.getByRole("cell", { name: "ICS 111", exact: true }).first().click();
  await expect(page.getByText("$50.00")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("Loading section details…")).toHaveCount(0);
});

test("the detail panel offers Retry when its requests keep failing", async ({ page }) => {
  let failing = true;
  await page.route("**/api/section?**", (route) =>
    failing ? route.abort("failed") : route.continue()
  );
  await runSearch(page, "ICS", "");
  await page.getByRole("cell", { name: "ICS 111", exact: true }).first().click();
  const retry = page.getByRole("button", { name: "Retry" });
  await expect(retry).toBeVisible({ timeout: 15_000 });
  // Course-level facts that did load still render alongside the notice.
  await expect(page.getByText("College of Natural Sciences").last()).toBeVisible();

  failing = false;
  await retry.click();
  await expect(page.getByText("$50.00")).toBeVisible({ timeout: 15_000 });
  await expect(retry).toHaveCount(0);
});

test("a shared URL pre-fills the form and auto-runs the search", async ({ page }) => {
  // Open a link carrying the executed search in the querystring (as another user
  // would receive it). Campus is left at the default (Manoa), so 6 ICS sections.
  await page.goto("/?term=202710&subject=ICS&courseNumber=111");

  // The form is seeded from the URL — no manual selection/submit.
  await expect(page.locator("#term")).toContainText("Fall 2026");
  await expect(page.locator("#subject")).toContainText("ICS");
  await expect(page.getByLabel("Course Number")).toHaveValue("111");

  // …and the results render on their own (2 ICS 111 sections at Manoa).
  await expect(page.getByText(/of 2 sections/)).toBeVisible();
  await expect(page.getByRole("cell", { name: "ICS 311", exact: true })).toHaveCount(0);
});

test("running a search reflects the filters in the URL", async ({ page }) => {
  await runSearch(page, "ICS", "111");
  await expect(page.getByText(/of 2 sections/)).toBeVisible();

  // The address bar now carries the executed search, ready to share.
  await expect(page).toHaveURL(/[?&]subject=ICS\b/);
  await expect(page).toHaveURL(/[?&]courseNumber=111\b/);
});

test("CRN search returns the single matching section", async ({ page }) => {
  // CRN search is exclusive: entering a CRN looks up one section in the default
  // term (202710, backfilled → served straight from the DB) and ignores every other
  // filter. CRN 10001 is ICS 111 §001.
  await page.getByLabel("CRN", { exact: true }).fill("10001");
  const searchButton = page.getByRole("button", { name: "Search", exact: true });
  await expect(searchButton).toBeEnabled();
  await searchButton.click();

  await expect(page.getByText(/of 1 sections/)).toBeVisible();
  await expect(page.getByRole("cell", { name: "10001", exact: true })).toBeVisible();
  await expect(page.getByRole("cell", { name: "ICS 111", exact: true })).toHaveCount(1);
  await expect(page).toHaveURL(/[?&]crn=10001\b/);
  // CRN mode ignores the (default Manoa) campus filter, so the row could be
  // from any campus — the Campus column stays visible.
  await expect(page.getByRole("columnheader", { name: "Campus" })).toBeVisible();

  // A CRN absent from the (backfilled) term yields no rows — no live call.
  await page.getByLabel("CRN", { exact: true }).fill("99999");
  await expect(searchButton).toBeEnabled();
  await searchButton.click();
  await expect(page.getByText("No results found")).toBeVisible();
});

test("clicking a cross-listed CRN opens the detail dialog for that section", async ({
  page,
}) => {
  await runSearch(page, "ICS", "");
  expect(await totalSections(page)).toBe(6);

  // Expand ICS 311 §001 (CRN 10005) via its Course cell; the seeded section
  // detail cross-lists 10004. (Clicking the CRN itself opens the dialog instead.)
  await page.getByRole("cell", { name: "ICS 311", exact: true }).first().click();

  // The cross-listed CRN renders as a clickable control. Scope to the panel's
  // "Cross-listed CRNs" section — the table CRN column now also has a 10004
  // button, so an unscoped role=button lookup would be ambiguous.
  const crossListPanel = page
    .getByText("Cross-listed CRNs")
    .locator("xpath=../following-sibling::div");
  const crossLink = crossListPanel.getByRole("button", { name: "10004", exact: true });
  await expect(crossLink).toBeVisible();
  await crossLink.click();

  // The dialog opens showing CRN 10004 = ICS 211 "Intro to Computer Science II",
  // and the permalink param is in the URL.
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("CRN 10004")).toBeVisible();
  await expect(dialog.getByText("Intro to Computer Science II")).toBeVisible();
  await expect(page).toHaveURL(/[?&]view=10004\b/);
});

test("clicking a CRN in the table opens the dialog and sets the permalink", async ({
  page,
}) => {
  await runSearch(page, "ICS", "");
  expect(await totalSections(page)).toBe(6);

  // The CRN cell is its own link (the rest of the row toggles the inline panel).
  // CRN 10004 is ICS 211 "Intro to Computer Science II".
  await page.getByRole("button", { name: "10004", exact: true }).click();

  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("CRN 10004")).toBeVisible();
  await expect(dialog.getByText("Intro to Computer Science II")).toBeVisible();
  // The URL now carries the shareable permalink (Copy link grabs this href).
  await expect(page).toHaveURL(/[?&]view=10004\b/);

  // The inline panel did NOT toggle open (CRN click stopped propagation): the
  // instructor email only renders in the inline panel, never the dialog header.
  await expect(page.getByText("jane@hawaii.edu")).toHaveCount(0);
});

test("a CRN permalink opens the detail dialog on load", async ({ page }) => {
  // A shared link with the `view` param opens the dialog directly (as a recipient
  // would experience it). CRN 10004 is ICS 211 "Intro to Computer Science II".
  await page.goto("/?term=202710&view=10004");

  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("CRN 10004")).toBeVisible();
  await expect(dialog.getByText("Intro to Computer Science II")).toBeVisible();

  await expect(dialog.getByText("Lecture & Lab Instruction", { exact: true })).toBeVisible();

  // Waitlist status renders in the header (10004 is seeded with a 2/5 waitlist).
  await expect(dialog.getByText("2/5 waitlist (3 open)")).toBeVisible();

  // The dedicated Meetings table shows the location, not just the time — the
  // building/room appears alongside the day/time on its own row.
  await expect(dialog.getByRole("columnheader", { name: "Location" })).toBeVisible();
  await expect(dialog.getByRole("cell", { name: "Pacific Ocean Science & Tech 101" })).toBeVisible();
  // Dates render from Banner's `startDate`/`endDate` (start must not be blank).
  await expect(
    dialog.getByRole("cell", { name: "08/25/2025 – 12/12/2025" })
  ).toBeVisible();
});

test("the detail dialog surfaces a section's attributes near the top", async ({
  page,
}) => {
  // CRN 10001 (ICS 111 sec 001) carries Focus attributes WI + ETH. The dialog
  // shows them as badges under an "Attributes" heading, above enrollment.
  await page.goto("/?term=202710&view=10001");

  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("CRN 10001")).toBeVisible();

  const attributes = dialog.getByRole("heading", { name: "Attributes" });
  await expect(attributes).toBeVisible();
  await expect(dialog.getByText("WI", { exact: true })).toBeVisible();
  await expect(dialog.getByText("ETH", { exact: true })).toBeVisible();
});

test("course number filter narrows the results", async ({ page }) => {
  // First search: subject only.
  await runSearch(page, "ICS", "");
  expect(await totalSections(page)).toBe(6);

  // Add a course-number filter — served by the SQL WHERE clause.
  await runSearch(page, "ICS", "111");
  await expect(page.getByText(/of 2 sections/)).toBeVisible();
  expect(await totalSections(page)).toBe(2);

  // Every visible course cell should be ICS 111.
  const courseCells = page.getByRole("cell", { name: "ICS 111", exact: true });
  await expect(courseCells).toHaveCount(2);
  await expect(page.getByRole("cell", { name: "ICS 311", exact: true })).toHaveCount(0);

  // Clearing the course number widens the results again.
  await runSearch(page, "ICS", "");
  await expect(page.getByText(/of 6 sections/)).toBeVisible();
});

/** Records the given /api/search query param of every search request sent. */
function recordSearchParam(page: Page, param: string): string[] {
  const seen: string[] = [];
  page.on("request", (r) => {
    const u = new URL(r.url());
    if (u.pathname === "/api/search") seen.push(u.searchParams.get(param) ?? "");
  });
  return seen;
}

test("a filter change auto-searches without clicking Search", async ({ page }) => {
  await pickCombobox(page, "subject", "ICS");
  await expect(page).toHaveURL(/[?&]subject=ICS\b/);
  expect(await totalSections(page)).toBe(6);
});

test("typing a course number auto-searches once complete and keeps focus", async ({
  page,
}) => {
  await pickCombobox(page, "subject", "ICS");
  await expect(page.getByText(/of 6 sections/)).toBeVisible();
  const courseNumbers = recordSearchParam(page, "courseNumber");

  const input = page.getByLabel("Course Number");
  await input.pressSequentially("111", { delay: 50 });
  await expect(page.getByText(/of 2 sections/)).toBeVisible();
  await expect(page).toHaveURL(/[?&]courseNumber=111\b/);
  // The form isn't remounted by its own commit — the caret stays put.
  await expect(input).toBeFocused();
  await expect(input).toHaveValue("111");
  // Partial values ("1", "11") are exact-match dead ends and never hit the API.
  expect(courseNumbers.filter((c) => c === "1" || c === "11")).toEqual([]);
});

test("a partial CRN doesn't auto-search; a complete one does", async ({ page }) => {
  await expect(page.getByText(/of \d+ sections/)).toBeVisible();
  const crns = recordSearchParam(page, "crn");

  const input = page.getByLabel("CRN", { exact: true });
  await input.pressSequentially("1000", { delay: 50 });
  await page.waitForTimeout(800); // well past the debounce
  expect(crns.filter(Boolean)).toEqual([]);

  await input.pressSequentially("1");
  await expect(page.getByText(/of 1 sections/)).toBeVisible();
  expect(crns.filter(Boolean)).toEqual(["10001"]);
});

test("Back restores the previous search into the form", async ({ page }) => {
  await pickCombobox(page, "subject", "ICS");
  await expect(page).toHaveURL(/[?&]subject=ICS\b/);
  await page.getByLabel("Course Number").pressSequentially("111", { delay: 50 });
  await expect(page).toHaveURL(/[?&]courseNumber=111\b/);
  await expect(page.getByText(/of 2 sections/)).toBeVisible();

  await page.goBack();
  await expect(page).not.toHaveURL(/courseNumber=/);
  await expect(page.getByLabel("Course Number")).toHaveValue("");
  await expect(page.getByText(/of 6 sections/)).toBeVisible();
});

test("attribute filter narrows to sections carrying the tag", async ({ page }) => {
  // WI is on ICS 111 sec 001 (10001) and ICS 311 sec 001 (10005) → 2 sections.
  await page.goto("/?term=202710&subject=ICS&attribute=WI");
  await expect(page.getByText(/of 2 sections/)).toBeVisible();
});

test("attribute filter requires every selected tag (match-all)", async ({ page }) => {
  // Multiple attributes intersect: WI ∩ ETH → only 10001 has both = 1 section.
  await page.goto("/?term=202710&subject=ICS&attribute=WI&attribute=ETH");
  await expect(page.getByText(/of 1 sections/)).toBeVisible();
});

test("attribute filter menu lists the seeded codes", async ({ request }) => {
  const res = await request.get("/api/filters?term=202710&kind=attribute");
  expect(res.ok()).toBeTruthy();
  const body = await res.json();
  const codes = (body.options as Array<{ code: string }>).map((o) => o.code);
  expect(codes).toEqual(expect.arrayContaining(["DS", "ETH", "WI"]));
});

test("results table shows attribute badges with a tooltip", async ({ page }) => {
  await page.goto("/?term=202710&subject=ICS&courseNumber=111");
  // ICS 111 sec 001 (10001) carries WI + ETH — the badge is the only exact-"WI" text.
  const wi = page.getByText("WI", { exact: true }).first();
  await expect(wi).toBeVisible();
  await wi.hover();
  await expect(page.getByText("Writing Intensive")).toBeVisible();
});

test("attribute multi-select filters the results", async ({ page }) => {
  await page.goto("/?term=202710&subject=ICS");
  await expect(page.getByText(/of 6 sections/)).toBeVisible();

  // Open the Attributes multi-select and choose WI.
  await page.locator("#attributes").click();
  const input = page.getByPlaceholder("Search attributes");
  await input.fill("WI");
  await page.getByRole("option", { name: /WI/ }).first().click();
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByText(/of 2 sections/)).toBeVisible();
  // The committed filter is reflected in the shareable URL.
  await expect(page).toHaveURL(/attribute=WI/);
});

test("typing an attribute code ranks that code first (not description matches)", async ({
  page,
}) => {
  // "DS — Diversification: Social Sci" contains the letters "oc" (in "Social"),
  // so a plain substring search could surface it above the real "OC" code.
  // Ranking by code keeps OC first. (Seeded codes: DS, ETH, WI — none start with
  // "OC", so the typed code must out-rank the description match.)
  await page.goto("/?term=202710&subject=ICS");
  await page.locator("#attributes").click();
  await page.getByPlaceholder("Search attributes").fill("DS");
  // DS is an exact code match → first row, even though "ETH"/others may also match.
  await expect(page.getByRole("option").first()).toContainText("DS");
});

test("the attributes menu surfaces selected items on top when reopened", async ({
  page,
}) => {
  await page.goto("/?term=202710&subject=ICS");

  // The menu lists codes alphabetically: DS, ETH, WI. Pick WI (last).
  await page.locator("#attributes").click();
  await page.getByRole("option", { name: /WI/ }).first().click();
  await page.keyboard.press("Escape");

  // Reopen — the selected WI should now sort to the top of the list.
  await page.locator("#attributes").click();
  await expect(page.getByRole("option").first()).toContainText("WI");
});

test("rows-per-page offers 250 and applies it to the search", async ({ page }) => {
  await page.goto("/?term=202710&subject=ICS");
  // Wait for results so the rows-per-page Select is mounted.
  await expect(page.getByText(/of \d+ sections/)).toBeVisible();

  await page.getByLabel("Rows per page").click();
  await page.getByRole("option", { name: "250", exact: true }).click();

  // The choice is reflected in the shareable URL (250 ≠ the 25 default).
  await expect(page).toHaveURL(/[?&]size=250\b/);
});

test("rows-per-page persists on device across a reload", async ({ page }) => {
  await page.goto("/?term=202710&subject=ICS");
  await expect(page.getByText(/of \d+ sections/)).toBeVisible();

  // Pick 100; it lands in the URL (100 ≠ the 25 default-at-load).
  await page.getByLabel("Rows per page").click();
  await page.getByRole("option", { name: "100", exact: true }).click();
  await expect(page).toHaveURL(/[?&]size=100\b/);

  // Reload the BARE site: the saved pref is now the default, so the size is
  // applied but omitted from the URL, and the selector shows 100.
  await page.goto("/?term=202710&subject=ICS");
  await expect(page.getByText(/of \d+ sections/)).toBeVisible();
  await expect(page).not.toHaveURL(/[?&]size=/);
  await expect(page.getByLabel("Rows per page")).toContainText("100");
});

test("an explicit ?size in the URL overrides the saved preference", async ({ page }) => {
  // Save 100 as the device preference first.
  await page.goto("/?term=202710&subject=ICS");
  await expect(page.getByText(/of \d+ sections/)).toBeVisible();
  await page.getByLabel("Rows per page").click();
  await page.getByRole("option", { name: "100", exact: true }).click();
  await expect(page).toHaveURL(/[?&]size=100\b/);

  // A link with an explicit size wins for whoever opens it.
  await page.goto("/?term=202710&subject=ICS&size=50");
  await expect(page.getByText(/of \d+ sections/)).toBeVisible();
  await expect(page.getByLabel("Rows per page")).toContainText("50");
  // 50 ≠ the saved pref (100), so nuqs keeps it in the URL rather than omitting it.
  await expect(page).toHaveURL(/[?&]size=50\b/);
});

// --- Next-page prefetch (client-side result cache) -------------------------
// The read-path fixture term (202710) is backfilled, so prefetch is active.
// We intercept /api/search with a synthetic 60-section response so the result
// spans multiple pages (the fixture has too few rows to paginate) and count
// requests per pageOffset — the backfilled flag comes from the terms prop, so
// the body can be fully synthetic.
function stubSearchPaged(page: import("@playwright/test").Page, pathMode: string) {
  const offsets: number[] = [];
  return page
    .route("**/api/search?*", async (route) => {
      const url = new URL(route.request().url());
      // CRN-mode and any non-paged request: let the real server handle it.
      if (!url.searchParams.has("pageOffset")) return route.continue();
      offsets.push(Number(url.searchParams.get("pageOffset")));
      await route.fulfill({
        json: {
          success: true,
          totalCount: 60,
          data: [],
          pageOffset: Number(url.searchParams.get("pageOffset")),
          pageMaxSize: Number(url.searchParams.get("pageMaxSize")),
          sectionsFetchedCount: 0,
          pathMode,
        },
      });
    })
    .then(() => offsets);
}

test("prefetches the next page and serves Next from the client cache", async ({
  page,
}) => {
  const offsets = await stubSearchPaged(page, "db");
  // Re-navigate with the route active so the mount auto-search is intercepted.
  await page.goto("/");
  await expect(page.getByText(/of 60 sections/)).toBeVisible();

  // The next page (offset 25) is prefetched in the background after page 1.
  await expect.poll(() => offsets.filter((o) => o === 25).length).toBe(1);

  // Navigating Next is served from the client cache: NO new request for offset 25.
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(page.getByText(/Showing 26.50 of 60 sections/)).toBeVisible();
  expect(offsets.filter((o) => o === 25).length).toBe(1);
});

test("does not prefetch the next page for a dynamic (un-backfilled) term", async ({
  page,
}) => {
  const offsets = await stubSearchPaged(page, "page-cache");
  await page.goto("/");
  // The initial auto-search is for the default (backfilled) term, so let any
  // prefetch it triggers settle before we switch to the dynamic term, to avoid
  // counting the backfilled term's prefetch as the dynamic term's.
  await expect(page.getByText(/of 60 sections/)).toBeVisible();
  await expect.poll(() => offsets.filter((o) => o === 25).length).toBe(1);
  // Snapshot the count of 25s seen so far (from the backfilled initial search).
  const prefetchesBefore = offsets.filter((o) => o === 25).length;

  // Summer 2026 (202740) is left dynamic in the fixture (last_synced_at NULL).
  await pickCombobox(page, "term", "Summer 2026");
  await expect(page.getByText(/of 60 sections/)).toBeVisible();

  // Give any (incorrect) prefetch a chance to fire, then assert none new did.
  await page.waitForTimeout(500);
  expect(offsets.filter((o) => o === 25).length).toBe(prefetchesBefore);
});

test("search responses carry the term's usualDateRange", async ({ request }) => {
  const usual = { start: "08/25/2025", end: "12/12/2025" };
  const search = await (await request.get("/api/search?term=202710&subject=ICS")).json();
  expect(search.usualDateRange).toEqual(usual);
  const crn = await (await request.get("/api/search?term=202710&crn=10004")).json();
  expect(crn.usualDateRange).toEqual(usual);
  // A term with no computed range reports null (→ every meeting shows its dates).
  const none = await (await request.get("/api/search?term=202610&subject=ICS")).json();
  expect(none.usualDateRange).toBeNull();
});

test("schedule column keeps each meeting's time and room together", async ({ page }) => {
  await runSearch(page, "ICS", "");
  await expect(page.getByRole("columnheader", { name: "Schedule" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Days/Times" })).toHaveCount(0);
  await expect(page.getByRole("columnheader", { name: "Location" })).toHaveCount(0);

  // ICS 311 sec 001 (CRN 10005): Days | Time | Room | Dates are real table
  // columns, one line per meeting; the no-set-time online meeting goes last.
  const row = page.getByRole("row").filter({ hasText: "10005" });
  const parts = (col: string) => row.getByTestId(`schedule-${col}`).getByTestId("meeting-part");
  await expect(parts("days")).toHaveText(["MWF", "T", ""]);
  await expect(parts("time")).toHaveText(["10:30–11:20 AM", "6:00–7:50 PM", "—"]);
  await expect(parts("room")).toHaveText(["POST 318A", "KELLER 101", "ONLINE ASYNC"]);
  // Only the off-range one-day meeting carries dates.
  await expect(parts("dates")).toHaveText(["", "Sep 2 only", ""]);

  // A meeting's parts share a baseline across the four columns…
  for (let i = 0; i < 3; i++) {
    const ys = await Promise.all(
      ["days", "time", "room", "dates"].map(async (c) => (await parts(c).nth(i).boundingBox())!.y)
    );
    expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(1);
  }
  // …and every row's times start at the same x (shared table column).
  const xOf = async (crn: string) =>
    (await page.getByRole("row").filter({ hasText: crn }).getByTestId("schedule-time").boundingBox())!.x;
  expect(await xOf("10004")).toBe(await xOf("10005"));

  // ICS 211 (CRN 10004) meets on the usual dates → no date text at all.
  await expect(page.getByRole("row").filter({ hasText: "10004" }).getByTestId("schedule-dates")).toHaveText("");
});

