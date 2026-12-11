# Post-fix accessibility spot-check

Checked the merged `116e0d8` build identified in the brief at `http://127.0.0.1:4400` through the supplied Chromium connection. Used Spring 2027 real data, the ICS 311 and PHIL 319 graphs at Mānoa, light and dark themes, 320×640, emulated 200% page and text zoom, and the WCAG text-spacing overrides. Checked that the search, charts and graphs hydrated before collecting results. Delay and HTTP 503 simulations were confined to the browser contexts. Announcement evidence comes from the Chromium accessibility tree and focus events. Screen-reader speech remains unverified.

| X-id | F-id | Status | Evidence |
|---|---|---|---|
| X-01 | F-16 | fixed | At 320 px, the header exposes Schedule plus Days, Time, Room and Dates. CRN 54558 pairs “Meeting 1” with 9:00–10:15 AM and ART 132, and “Meeting 2” with 10:30–11:45 AM and POST 318A. Blank slots expose no orphan meeting labels. Under text spacing and both zoom checks, horizontal overflow stayed inside the results region. |
| X-02 | F-17 | fixed | “Waitlist” and “Open” appear in visible text. The Details header is exposed. At 320 px, keyboard scrolling brought “Waitlist” fully into the visible table area. Sampled status text measured **4.76:1** light and **7.80:1** dark. |
| X-03 | F-02 | fixed | Capacity uses a `5 4` dash pattern and Enrolled is solid, in both the plot and the legend and in both themes. The stacked charts point to their data tables, which expose named values by term. |
| X-04 | F-01 | fixed | All three focusable plots have their section names and a disclosure for a named data table. Fall 2024 Mānoa enrollment was **75,272** in the table and the live endpoint. Arrow Right exposed a term and its values in a status region. At 320 px with text spacing, the delivery table exposed 23 headers and its named scroll region could be focused and scrolled by keyboard. |
| X-05 | F-03 | fixed | The smallest computed axis-tick contrast across the three plots was **4.76:1** light and **7.80:1** dark. |
| X-06 | F-04 | fixed | A heatmap zero measured **18.26:1** light and **13.98:1** dark. |
| X-07 | F-08 | fixed | ECE 362’s “not offered this term” text measured **4.76:1** light and **7.80:1** dark. |
| X-08 | F-14 | fixed | The enabled Course Number and CRN input borders measured **3.26:1** in both themes. |
| X-09 | F-15 | fixed | Term, Attributes and Rows per page show a 2 px inset outline on the keyboard-active option. It measured **18.26:1** against the highlighted fill in light and **9.85:1** in dark. |
| X-10 | F-05 | fixed | Moving the pointer into the University enrollment tooltip preserved the Fall 2024 values in both themes and the pointer hit the tooltip itself. Escape dismissed it. |
| X-11 | F-06 | fixed | All 22 Fall 2023 delivery percentages fit at 320×640, at 640×400 with DPR 2, at 320×400 with DPR 2, with text spacing at 320×640, and with 200% root text at 1280×800. No row extended beyond the viewport or a clipping ancestor. The tooltip hid after scrolling away from the chart. |
| X-12 | F-10 | fixed | With ICS 311 focused, Right moved the position from (1032, 210) to (1042, 210), and Shift+Up landed at (1042, 160). The position appeared in a status region in both themes. Space re-centered on ECE 362 and restored node focus. Repeated moves can take the node offscreen as described below. |
| X-13 | F-07 | fixed | Tab from Depth went straight to ICS 311. Zero edges were tabbable. The 2 px outline with a 3 px offset measured **20.01:1** light and **12.41:1** dark against the canvas. |
| X-14 | Dropped, fixed in passing | fixed | At 320×640, Shift+Tab returned to Course Number at y=340–380. The sticky header ended at y=57, and a hit test at the field midpoint reached the input. |
| X-15 | Dropped | not fixed | With the same synthetic seven-second delay, the progress line was still moving after **5.68 seconds**, with no pause control. This reproduces the behavior the merged audit classified as essential loading feedback. |
| X-16 | F-18 | fixed | During the delay, the accessibility tree exposed “Searching…” in the status region. After completion it reported “Showing 1–8 of 8 sections.” |
| X-17 | F-19 | fixed | A Freshness request returning 503 produced `alert: Failed to load coverage` while focus stayed on Close. The alert text measured **6.42:1** light and **7.28:1** dark. |
| X-18 | F-20 | partly | Enter in CRN, keyboard activation of Search, and `?crn=abc` all displayed the five-digit correction, exposed an invalid field and sent zero malformed lookups. Replacing the value with 54558 returned one section. The correction can still be out of view or arrive after the CRN focus event. See the first new issue. |
| X-19 | Dropped | not fixed | The same shared navigation links Search, Analytics, MCP and Prereqs on all four pages. The merged audit treats the complete homepage link list as sufficient for this four-page site. |
| X-20 | F-11 | fixed | In PHIL 319, ENG 272’s long title had 272 px of text in a 158 px line before focus. Tabbing onto it wrapped the title within 158 px over two lines. Hover also revealed it. |
| X-21 | F-03 | fixed | The Capacity legend label measured **20.01:1** light and **19.12:1** dark. The Enrolled label used the same text color. |
| X-22 | F-12 | fixed | Changing campus with the next graph request set to 503 produced “Couldn’t load the prerequisite graph. Try again later.” as an alert. Focus returned to Campus. The empty-graph message and success timing were absent. |

## New issues

### Important · CRN correction can remain offscreen or arrive after focus

**Criterion** 4.1.3 Status Messages

**Location** `web/src/components/SearchForm.tsx:343` and `web/src/components/SearchForm.tsx:419`

**Reproduction** At 320×400 CSS px with DPR 2, enter `abc`, scroll until the CRN field occupies y=352–392, and press Enter while the field is focused. The correction renders at y=400–416, entirely below the viewport, and has no live role. In the separate Search-button path at 320×640, the correction ends up visible, but the CRN `focusin` event fired while the error element was still absent and `aria-describedby` contained only `crn-hint`.

Reveal the correction after the error has rendered, and expose it through a live region when focus is already on CRN. Verify the message with a screen reader for both submission paths.

### Important · Keyboard graph movement can hide the focused node

**Criterion** 2.4.7 Focus Visible

**Location** `web/src/components/prereq/PrereqApp.tsx:343` and `web/src/components/prereq/PrereqApp.tsx:351`

**Reproduction** At 1280×800, open ICS 311 at Mānoa and press Tab from Depth to focus the root. Press Shift+Right repeatedly. After 29 moves in this run, the node’s left edge was x=1253, past the graph viewport’s right edge at x=1241. Focus remained on ICS 311 and the status kept updating, while the clipped node and its ring were out of sight.

Pan the graph as needed after each keyboard move so the focused node and outline stay in the canvas viewport.

### Minor · A whitespace-only CRN link stops the initial search without feedback

**Criterion** 3.3.1 Error Identification

**Location** `web/src/components/SearchApp.tsx:257` and `web/src/components/SearchForm.tsx:144`

**Reproduction** Open `/?term=202730&crn=%20%20`. The field looks empty, the results area has no rows, the status region is empty, and the form shows no error. The URL guard treats the raw whitespace as a supplied CRN and skips the search. The form trims it and treats it as empty.

Normalize the URL value before choosing the search or error path, so a whitespace-only value behaves like an omitted CRN.

## Re-check at 3a0ac26

| Issue | Status | Evidence |
|---|---|---|
| CRN correction can be offscreen or arrive after focus | fixed | At 320×400 CSS px and DPR 2, Enter in CRN scrolled the correction into view at y=384–400 and exposed it as an alert. At 320×640, activating Search moved focus to CRN after the alert rendered. At the focus event, `aria-describedby` already included `crn-error`. |
| A whitespace-only CRN link leaves search blank | fixed | `/?term=202730&crn=%20%20` sent a normal search request without a CRN parameter. It showed 25 rows and “Showing 1–25 of 3834 sections,” matching the URL with CRN omitted. |
| Keyboard movement can hide the focused graph node | fixed | At 1280×800, Tab from Depth focused ICS 311. After 29 Shift+Right presses, focus stayed on the node and the graph panned left. The node ended at x=1145–1229 inside the canvas ending at x=1241. It stayed within the canvas at every sampled step. |
