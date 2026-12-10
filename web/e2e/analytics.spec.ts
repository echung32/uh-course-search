import { test, expect } from "@playwright/test";

// Read-path analytics tests: served from the seeded local analytics DB
// (e2e/global-setup.ts), no SIS. Runs on all browsers.

test("api: enrollment-trend returns the seeded course series", async ({ request }) => {
  const res = await request.get(
    "/api/analytics/enrollment-trend?subjectCourse=" + encodeURIComponent("ICS 1110")
  );
  expect(res.ok()).toBeTruthy();
  const body = await res.json();
  const totalEnrByTerm = new Map<string, number>();
  for (const p of body.points) {
    totalEnrByTerm.set(p.term, (totalEnrByTerm.get(p.term) ?? 0) + p.enrollment);
  }
  // Per-term totals now sum Manoa + Hilo: 202610 → 50+20, 202710 → 70+25.
  expect(totalEnrByTerm.get("202610")).toBe(70);
  expect(totalEnrByTerm.get("202710")).toBe(95);
  // The series carries per-campus points: both campuses present for 202710.
  const campuses202710 = new Set(
    body.points.filter((p: { term: string }) => p.term === "202710").map((p: { campus: string }) => p.campus)
  );
  expect(campuses202710.has("University of Hawaii at Manoa")).toBe(true);
  expect(campuses202710.has("University of Hawaii at Hilo")).toBe(true);
});

test("api: course picker lists a multi-campus common course only once", async ({ request }) => {
  const res = await request.get("/api/analytics/courses");
  expect(res.ok()).toBeTruthy();
  const body = await res.json();
  // PHYS 170 is one logical course taught at Manoa (course 1700) and Hawaii CC
  // (course 1703). The picker keys on the common-course id, so it appears once —
  // not once per campus-encoded course number.
  const phys170 = body.options.filter(
    (o: { subjectCourse: string | null }) => o.subjectCourse === "PHYS 170"
  );
  expect(phys170.length).toBe(1);
});

test("api: enrollment-trend sums campus-encoded variants of one common course", async ({ request }) => {
  const res = await request.get(
    "/api/analytics/enrollment-trend?subjectCourse=" + encodeURIComponent("PHYS 170")
  );
  expect(res.ok()).toBeTruthy();
  const body = await res.json();
  const byTerm = new Map<string, number>();
  for (const p of body.points) byTerm.set(p.term, (byTerm.get(p.term) ?? 0) + p.enrollment);
  // 202610 → Manoa 30 + Hawaii CC 10 = 40 ; 202710 → 40 + 12 = 52.
  expect(byTerm.get("202610")).toBe(40);
  expect(byTerm.get("202710")).toBe(52);
  // Both campuses surface as distinct per-campus points under the one course.
  const campuses = new Set(body.points.map((p: { campus: string }) => p.campus));
  expect(campuses.has("University of Hawaii at Manoa")).toBe(true);
  expect(campuses.has("Hawaii Community College")).toBe(true);
});

test("page: analytics shows no waitlist controls or series", async ({ page }) => {
  await page.goto("/analytics");
  await expect(page.locator("svg.recharts-surface").first()).toBeVisible({ timeout: 10000 });
  await expect(page.getByRole("button", { name: "Waitlist" })).toHaveCount(0);
  await expect(page.locator(".recharts-legend-wrapper").getByText("Waitlist")).toHaveCount(0);
});

test("api: meeting-heatmap returns day/hour cells and a default term", async ({ request }) => {
  const res = await request.get("/api/analytics/meeting-heatmap");
  expect(res.ok()).toBeTruthy();
  const body = await res.json();
  // Defaults to the newest term with meeting rollups (the 202710 fixture).
  expect(body.term).toBe("202710");
  // MWF 9am → three cells (Mon/Wed/Fri, day_of_week 0/2/4) each summing 3.
  const mon9 = body.cells.find(
    (c: { dayOfWeek: number; startHour: number }) => c.dayOfWeek === 0 && c.startHour === 9
  );
  expect(mon9.meetings).toBe(3);
});

test("api: meeting-heatmap campus filter scopes the grid", async ({ request }) => {
  const res = await request.get(
    "/api/analytics/meeting-heatmap?term=202710&campus=" +
      encodeURIComponent("University of Hawaii at Hilo")
  );
  expect(res.ok()).toBeTruthy();
  const body = await res.json();
  // Hilo's only seeded meeting is Mon 8am; Manoa's MWF 9am must be excluded.
  const labels = body.cells.map(
    (c: { dayOfWeek: number; startHour: number }) => `${c.dayOfWeek}:${c.startHour}`
  );
  expect(labels).toContain("0:8");
  expect(labels).not.toContain("0:9");
});

test("api: delivery-mode returns schedule-type facet points", async ({ request }) => {
  const res = await request.get("/api/analytics/delivery-mode");
  expect(res.ok()).toBeTruthy();
  const body = await res.json();
  // Scope to the seeded fixture term so this is independent of other terms'
  // rollups (the ingest spec also recomputes an Online row for term 202750).
  const online = body.points.filter(
    (p: { facetValue: string; term: string }) => p.facetValue === "Online" && p.term === "202710"
  );
  expect(online.length).toBe(1);
  expect(online[0].sections).toBe(1);
});

test("page: analytics dashboard renders the chart sections", async ({ page }) => {
  await page.goto("/analytics");
  await expect(page.getByRole("heading", { name: "Analytics" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Course enrollment over time", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "University enrollment trend", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Delivery-mode shift", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "When classes meet", exact: true })).toBeVisible();
  // Term-range control with its quick presets.
  await expect(page.getByText("Term range")).toBeVisible();
  await expect(page.getByRole("button", { name: "Last 5 yrs" })).toBeVisible();
  // Recharts renders <svg class="recharts-surface"> once data loads.
  await expect(page.locator("svg.recharts-surface").first()).toBeVisible({ timeout: 10000 });
  // The enrollment campus selector defaults to "All campuses" (summed).
  await expect(
    page.getByRole("combobox").filter({ hasText: "All campuses" }).first()
  ).toBeVisible({ timeout: 10000 });
});

test("delivery-mode legend combines encoded and plain schedule labels", async ({ page }) => {
  await page.goto("/analytics?range=all");
  const chart = page.locator("section").filter({
    has: page.getByRole("heading", { name: "Delivery-mode shift", exact: true }),
  }).last();
  await expect(chart.getByText("Lecture & Lab Instruction", { exact: true })).toBeVisible();
  await expect(chart.getByText(/&amp;/)).toHaveCount(0);
});

test("page: charts are grouped under labelled filter bars", async ({ page }) => {
  await page.goto("/analytics");
  const trends = page.getByRole("region", { name: "Trends over time" });
  const oneTerm = page.getByRole("region", { name: "Term snapshot" });
  await expect(trends.getByText("These filters apply to all 3 charts in this group")).toBeVisible();
  await expect(oneTerm.getByText("These filters apply to the chart in this group")).toBeVisible();
  for (const t of ["Course enrollment over time", "University enrollment trend", "Delivery-mode shift"]) {
    await expect(trends.getByRole("heading", { name: t, exact: true })).toBeVisible();
  }
  await expect(oneTerm.getByRole("heading", { name: "When classes meet", exact: true })).toBeVisible();
  for (const t of ["Course demand", "Subject growth"]) {
    await expect(page.getByRole("heading", { name: t, exact: true })).toHaveCount(0);
  }
  await expect(trends.getByText("Term range")).toBeVisible();
  await expect(trends.getByText("This chart").first()).toBeVisible();
});

test("term-snapshot group requests a concrete base term on first load", async ({ page }) => {
  // The heatmap must ask for a concrete term on its FIRST request — no term-less
  // fetch whose late response could overwrite a term the user picked.
  // (Which term is defaultSnapshotTerm's job; see term-filter.spec.ts.)
  const heat = page.waitForRequest((r) => r.url().includes("/api/analytics/meeting-heatmap"));
  await page.goto("/analytics");
  expect(new URL((await heat).url()).searchParams.get("term")).toBeTruthy();
  const snapshot = page.getByRole("region", { name: "Term snapshot" });
  // One term picker + one campus picker drive the group; the card has no pickers.
  await expect(snapshot.getByRole("combobox")).toHaveCount(2);
  // The default is a base semester, never a special sub-term.
  await expect(snapshot.getByRole("combobox").first()).not.toHaveText(/Extension|Apprenticeship|Accelerated/);
});

test("changing the term-snapshot campus refetches the heatmap with it", async ({ page }) => {
  const hilo = "University of Hawaii at Hilo";
  await page.goto("/analytics?term=202710");
  await expect(page.locator("svg.recharts-surface").first()).toBeVisible({ timeout: 10000 });
  const heat = page.waitForRequest(
    (r) => r.url().includes("/api/analytics/meeting-heatmap") && new URL(r.url()).searchParams.get("campus") === hilo
  );
  const oneTerm = page.getByRole("region", { name: "Term snapshot" });
  await oneTerm.getByRole("combobox").filter({ hasText: "All campuses" }).click();
  await page.getByRole("option", { name: hilo }).click();
  expect(new URL((await heat).url()).searchParams.get("term")).toBe("202710");
  await expect(page).toHaveURL(/campus=University/);
});

test("term-snapshot campus from the URL scopes the group", async ({ page }) => {
  await page.goto("/analytics?term=202710&campus=" + encodeURIComponent("University of Hawaii at Hilo"));
  const oneTerm = page.getByRole("region", { name: "Term snapshot" });
  await expect(oneTerm.getByRole("combobox").filter({ hasText: "University of Hawaii at Hilo" })).toHaveCount(1);
  await expect(oneTerm.getByRole("combobox").filter({ hasText: "All campuses" })).toHaveCount(0);
});

test("course picker defaults to ICS 101", async ({ page }) => {
  await page.goto("/analytics");
  await expect(page.locator("svg.recharts-surface").first()).toBeVisible({ timeout: 10000 });
  await expect(page.getByRole("combobox").filter({ hasText: "ICS 101" })).toBeVisible();
});

test("charts trim the (View Only) marker from term labels", async ({ page }) => {
  await page.goto("/analytics");
  await expect(page.locator("svg.recharts-surface").first()).toBeVisible({ timeout: 10000 });
  // 202610's description is "Fall 2025 (View Only)". The chart x-axis shows the
  // trimmed "Fall 2025" (exact match only succeeds if stripping happened — the
  // untrimmed tick would read "Fall 2025 (View Only)").
  await expect(page.getByText("Fall 2025", { exact: true }).first()).toBeVisible();
  // The dropdowns keep the full marker (From is pre-filled to this term).
  await expect(page.getByText("Fall 2025 (View Only)").first()).toBeVisible();
});

test("term selections persist in the URL (nuqs)", async ({ page }) => {
  await page.goto("/analytics");
  await expect(page.locator("svg.recharts-surface").first()).toBeVisible({ timeout: 10000 });
  await page.getByRole("button", { name: "All time" }).click();
  await expect(page).toHaveURL(/range=all/);
  await page.getByRole("button", { name: "Special sessions", exact: true }).click();
  await expect(page).toHaveURL(/special=true/);
});

test("summer is off by default and toggles on via the URL", async ({ page }) => {
  await page.goto("/analytics");
  const trends = page.getByRole("region", { name: "Trends over time" });
  await expect(trends.getByRole("button", { name: "Fall", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(trends.getByRole("button", { name: "Spring", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(trends.getByRole("button", { name: "Summer", exact: true })).toHaveAttribute("aria-pressed", "false");
  await trends.getByRole("button", { name: "Summer", exact: true }).click();
  await expect(page).toHaveURL(/summer=true/);
  await expect(trends.getByRole("button", { name: "Summer", exact: true })).toHaveAttribute("aria-pressed", "true");
});

test("term filters initialise from the URL (nuqs)", async ({ page }) => {
  await page.goto("/analytics?fall=false");
  // Fall toggled off via the URL → button reflects it and the (all-Fall) default
  // course's enrollment chart is empty.
  await expect(page.getByRole("button", { name: "Fall", exact: true })).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByText("No data for this course.")).toBeVisible();
});

test("term range narrows the trend charts", async ({ page }) => {
  await page.goto("/analytics");
  await expect(page.locator("svg.recharts-surface").first()).toBeVisible({ timeout: 10000 });
  // "Fall 2025" appears on the trend-chart x-axes (ICS 1110 has 202610 data).
  const fall2025 = page.getByText("Fall 2025", { exact: true });
  await expect(fall2025.first()).toBeVisible();
  // Set the "From" term to Fall 2026 → the older term drops off every trend chart.
  // (From is the first combobox; it's pre-filled by the last-5-years default.)
  await page.getByRole("combobox").first().click();
  await page.getByRole("option").filter({ hasText: "Fall 2026" }).click();
  await expect(fall2025).toHaveCount(0);
});

test("term range defaults to the last 5 years (From pre-filled)", async ({ page }) => {
  await page.goto("/analytics");
  await expect(page.locator("svg.recharts-surface").first()).toBeVisible({ timeout: 10000 });
  // From is pre-filled to the last-5-years start (fixture: Fall 2025), not the
  // open-ended "Earliest" placeholder.
  await expect(page.getByRole("combobox").first()).toContainText("Fall 2025");
  await expect(page.getByRole("combobox").first()).not.toContainText("Earliest");
});

test("range presets reflect the active selection", async ({ page }) => {
  await page.goto("/analytics");
  await expect(page.locator("svg.recharts-surface").first()).toBeVisible({ timeout: 10000 });
  // Default is last-5-years, so that preset starts active and "All time" doesn't.
  await expect(page.getByRole("button", { name: "Last 5 yrs" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "All time" })).toHaveAttribute("aria-pressed", "false");
  // Clicking "All time" moves the active state.
  await page.getByRole("button", { name: "All time" }).click();
  await expect(page.getByRole("button", { name: "All time" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Last 5 yrs" })).toHaveAttribute("aria-pressed", "false");
});

test("special-sessions info tooltip explains the term kinds", async ({ page }) => {
  await page.goto("/analytics");
  await page.getByRole("button", { name: "What are special sessions?" }).hover();
  await expect(page.getByRole("tooltip")).toContainText("Accelerated");
});

test("semester filter removes a semester's terms from the trend charts", async ({ page }) => {
  await page.goto("/analytics");
  await expect(page.locator("svg.recharts-surface").first()).toBeVisible({ timeout: 10000 });
  // The enrollment chart starts populated (default course ICS 101 — all Fall data).
  await expect(page.getByText("No data for this course.")).toHaveCount(0);
  // Turn the Fall semester off → the (all-Fall) enrollment series empties out.
  await page.getByRole("button", { name: "Fall", exact: true }).click();
  await expect(page.getByText("No data for this course.")).toBeVisible();
});

test("the To term dropdown lists the newest term first", async ({ page }) => {
  await page.goto("/analytics");
  await expect(page.locator("svg.recharts-surface").first()).toBeVisible({ timeout: 10000 });
  // Open the "To" picker (its trigger shows the "Latest" placeholder).
  await page.getByRole("combobox").filter({ hasText: "Latest" }).click();
  // Row 0 is the "Latest (…)" clear entry; the first real term option is newest.
  // The chromium-only ingest spec computes rollups for the 202750 "Analytics
  // Fixture" term, which then sorts first in the later browser projects — skip
  // it so this test doesn't depend on whether that spec has run.
  await expect(page.getByRole("option").nth(1)).toBeVisible();
  const terms = (await page.getByRole("option").allTextContents()).slice(1).filter((t) => t !== "Analytics Fixture");
  expect(terms[0]).toBe("Fall 2026");
});

test("nav: header links between Search and Analytics", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Analytics", exact: true }).click();
  await expect(page).toHaveURL(/\/analytics$/);
  await page.getByRole("link", { name: "Search", exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
});
