# WCAG 2.1 A + AA findings — Codex

- **Auditor:** Codex
- **Commit audited:** `c38c3b14a65498f5668aff0923b0ab25fd6195f1`
- **Server / data:** `http://127.0.0.1:4400` served a copy of production data. Snapshot date unavailable. The Spring 2027 ICS URL returned 55 sections with the default Mānoa campus.
- **Conditions covered:** Light and dark at 1280×800 and 320×640. Landscape spot-check at 640×320. Tested 200% root text sizing and emulated 200% page zoom at 640×400 and 320×400 CSS px with DPR 2. Applied all four WCAG 1.4.12 spacing values. Used keyboard navigation and the Chromium accessibility tree across the four routes, including the ICS 311 and PHIL 319 graphs.
- **Tools:** Playwright 1.60.0 with the provided Chromium connection, axe-core 4.14.1, DOM and accessibility-tree inspection, source review, and WCAG contrast calculations using computed colors. Chromium accessibility-tree checks supplied the screen-reader evidence. Synthetic network delay and an HTTP 503 were scoped to isolated Playwright contexts.

## Verdicts

| Criterion | Level | Verdict | Finding IDs | Note |
|---|---|---|---|---|
| 1.1.1 Non-text Content | A | fail | X-04 | The three trend plots need a readily usable text equivalent. |
| 1.2.1 Audio-only and Video-only (Prerecorded) | A | N/A |  | The audited pages contain no prerecorded audio-only or video-only media. |
| 1.2.2 Captions (Prerecorded) | A | N/A |  | The audited pages contain no prerecorded synchronized media. |
| 1.2.3 Audio Description or Media Alternative (Prerecorded) | A | N/A |  | The audited pages contain no prerecorded synchronized media. |
| 1.3.1 Info and Relationships | A | fail | X-01 | The results schedule groups individual meetings visually. |
| 1.3.2 Meaningful Sequence | A | fail | X-01 | A linear reading separates times from their corresponding rooms. |
| 1.3.3 Sensory Characteristics | A | pass |  | Instructions identify controls by name or action. The graph has a text relationship list. |
| 1.4.1 Use of Color | A | fail | X-02, X-03 | The results rails and chart series depend on color. |
| 1.4.2 Audio Control | A | N/A |  | The audited pages contain no autoplay audio. |
| 2.1.1 Keyboard | A | fail | X-12, X-20 | Keyboard users lose graph rearrangement and access to full titles rendered as native tooltips. |
| 2.1.2 No Keyboard Trap | A | pass |  | Escape exits comboboxes and both dialogs. In the freshness dialog it dismisses the active hint before closing the dialog. |
| 2.1.4 Character Key Shortcuts | A | N/A |  | Source review and keyboard checks found no unmodified printable-character shortcuts. |
| 2.2.1 Timing Adjustable | A | N/A |  | The read-only UI has no time limit for completing a task. Search debounce schedules work without limiting entry time. |
| 2.2.2 Pause, Stop, Hide | A | fail | X-15 | A slow type-ahead search moves alongside enabled controls for more than five seconds. |
| 2.3.1 Three Flashes or Below Threshold | A | pass |  | Reviewed search animations, skeletons, transitions and charts. No rapid flashing was observed. |
| 2.4.1 Bypass Blocks | A | pass |  | The first Tab exposes the skip link. Enter moves focus to the main landmark on desktop and phone layouts. |
| 2.4.2 Page Titled | A | pass |  | All four routes have distinct, descriptive document titles. |
| 2.4.3 Focus Order | A | pass |  | Sequential navigation follows the page and dialog structure. Section and freshness dialogs restore focus to their triggers. |
| 2.4.4 Link Purpose (In Context) | A | pass |  | Route, logo, skip, and in-content links describe their destinations or purpose in context. |
| 2.5.1 Pointer Gestures | A | pass |  | Graph zoom has single-pointer controls. Panning and node dragging use a single pointer and depend on the endpoints. |
| 2.5.2 Pointer Cancellation | A | pass |  | Actuation uses click or release for sampled controls. Graph dragging has continuous feedback and can be reversed. |
| 2.5.3 Label in Name | A | pass |  | Sampled text-labeled controls include the visible wording in their accessible names. |
| 2.5.4 Motion Actuation | A | N/A |  | The audited features use no device or user-motion actuation. |
| 3.1.1 Language of Page | A | pass |  | All four pages expose `lang=en` on the document. |
| 3.2.1 On Focus | A | pass |  | Focus alone does not submit forms or navigate. Graph focus may bring a node into view. |
| 3.2.2 On Input | A | pass |  | Search and chart controls refresh content in place. Choosing a graph node is an explicit activation. |
| 3.3.1 Error Identification | A | fail | X-18 | A malformed CRN produces the generic result message. |
| 3.3.2 Labels or Instructions | A | pass |  | Search, analytics and graph controls expose rendered labels and input examples or nearby instructions where appropriate. |
| 4.1.1 Parsing | A | pass |  | Standard HTML parsing and live ID spot-checks found no parsing defects in the exercised markup. |
| 4.1.2 Name, Role, Value | A | fail | X-04 | The focusable chart applications have no programmatic name. |
| 1.2.4 Captions (Live) | AA | N/A |  | The audited pages contain no live synchronized media. |
| 1.2.5 Audio Description (Prerecorded) | AA | N/A |  | The audited pages contain no prerecorded video in synchronized media. |
| 1.3.4 Orientation | AA | pass |  | The four pages render and remain operable in portrait and landscape. |
| 1.3.5 Identify Input Purpose | AA | N/A |  | Inputs request course and schedule search criteria. They do not collect information about the user. |
| 1.4.3 Contrast (Minimum) | AA | fail | X-05, X-06, X-07, X-21 | Computed measurements identified failing axis, legend, heatmap and graph text. |
| 1.4.4 Resize Text | AA | fail | X-11 | Some tooltip data is clipped under 200% text sizing. |
| 1.4.5 Images of Text | AA | pass |  | UI labels and chart axis labels render as text. The wordmark is text alongside a decorative mark. |
| 1.4.10 Reflow | AA | fail | X-11 | At 320 CSS px, the delivery-mode tooltip clips values inside its parent panel. |
| 1.4.11 Non-text Contrast | AA | fail | X-08, X-09 | Input outlines and active option highlights fall below 3:1. |
| 1.4.12 Text Spacing | AA | fail | X-11 | Text-spacing overrides cause additional loss of tooltip data. |
| 1.4.13 Content on Hover or Focus | AA | fail | X-10 | Moving the pointer onto the chart tooltip changes or dismisses its content. |
| 2.4.5 Multiple Ways | AA | fail | X-19 | Analytics and MCP each have one way to be located, the shared navigation. |
| 2.4.6 Headings and Labels | AA | pass |  | Page and subsection headings describe their topics. Sampled filter and pagination labels identify their purposes. |
| 2.4.7 Focus Visible | AA | fail | X-13, X-14 | Graph focus has no visible indicator and the sticky header can cover focused controls. |
| 3.1.2 Language of Parts | AA | N/A |  | Reviewed interface and sampled content were in English with proper names and course-specific terms. |
| 3.2.3 Consistent Navigation | AA | pass |  | Shared desktop and mobile menus keep the same route order across pages. |
| 3.2.4 Consistent Identification | AA | pass |  | Shared navigation, theme toggle, filter controls and dialog close controls use consistent labels and conventions. |
| 3.3.3 Error Suggestion | AA | fail | X-18 | The known five-digit CRN format is omitted from the feedback. |
| 3.3.4 Error Prevention (Legal, Financial, Data) | AA | N/A |  | The audited flow is read-only with no legal, financial, test-response or stored-data submission. |
| 4.1.3 Status Messages | AA | fail | X-04, X-16, X-17, X-22 | Chart values, search progress and asynchronous errors lack live announcement mechanisms. |

## Findings

### X-01: Results rows separate each meeting's related fields

- **Criterion:** 1.3.1 Info and Relationships, 1.3.2 Meaningful Sequence
- **Page / component:** `/`, course section results table
- **Code:** `web/src/components/ResultsTable.tsx:349`, `web/src/components/ScheduleCell.tsx:67`, `web/src/components/ScheduleCell.tsx:113`
- **Conditions:** Both themes, linear or table navigation with a screen reader
- **What fails:** Four adjacent cells carry separate stacks of days, times, rooms and dates under one “Schedule” header. Visual alignment indicates which pieces belong to a single meeting. The programmatic order reads every time before any room, and the individual columns lack field headers.
- **Evidence:** At `/?term=202730&subject=ICS`, the first result, CRN 54558, exposes separate cells for `T, T, [blank]`, then `9:00–10:15 AM, 10:30–11:45 AM, —`, then `ART 132, POST 318A, ONLINE ASYNC`. The first time and its room appear in different stacks. The CRN dialog has semantic meetings that can be consulted as a workaround.
- **Severity:** degrades

### X-02: Results status rails distinguish enrollment states by color

- **Criterion:** 1.4.1 Use of Color
- **Page / component:** `/`, results row status rail
- **Code:** `web/src/components/ResultsTable.tsx:95`, `web/src/lib/sectionStatus.ts:26`
- **Conditions:** Both themes, visual table use with limited color discrimination
- **What fails:** The rail uses the same position, width and shape for every enrollment state. Its state text is visually hidden and also supplied as a native mouse-hover title. Keyboard focus on the disclosure in that cell does not display the title.
- **Evidence:** The Spring 2027 ICS table displays green `border-l-green-500` rails for “Open” and amber `border-l-amber-500` rails for “Waitlist.” The chevron is identical for both when collapsed. You can read status in the separate CRN dialog.
- **Severity:** degrades

### X-03: Trend plots identify their series by color alone

- **Criterion:** 1.4.1 Use of Color
- **Page / component:** `/analytics`, three trend charts
- **Code:** `web/src/components/analytics/EnrollmentOverTime.tsx:61`, `web/src/components/analytics/UniversityTrend.tsx:60`, `web/src/components/analytics/DeliveryModeShift.tsx:66`, `web/src/components/analytics/ChartLegend.tsx:19`
- **Conditions:** Both themes, visual reading of trends
- **What fails:** Viewers must match each unlabeled series to a legend by color. The enrollment and capacity lines use the same solid stroke and omit point markers. The two stacked charts use colored blocks and solid-edged areas. Point tooltips can give named values for one term at a time.
- **Evidence:** The enrollment lines use strokes `#2563eb` and `#16a34a`, both 2 px with `dot=false`. University and delivery series use the same shape and drawing style with a palette substituted by index.
- **Severity:** degrades

### X-04: Trend plots lack a discoverable, named text presentation of the data

- **Criterion:** 1.1.1 Non-text Content, 4.1.2 Name, Role, Value, 4.1.3 Status Messages
- **Page / component:** `/analytics`, course enrollment, university enrollment and delivery-mode shift
- **Code:** `web/src/components/analytics/EnrollmentOverTime.tsx:56`, `web/src/components/analytics/UniversityTrend.tsx:52`, `web/src/components/analytics/DeliveryModeShift.tsx:49`, `web/src/components/analytics/ChartTooltip.tsx:44`
- **Conditions:** Keyboard and Chromium accessibility tree, both themes and viewports
- **What fails:** The focusable chart surfaces are unnamed applications. The initial tree exposes axes and legend labels, with no series-data table or equivalent trend description. Arrow keys render data for a term in a sibling tooltip. The values are available by exploring the tree after that change, with no association to the focused surface or live announcement.
- **Evidence:** On University enrollment trend, the SVG has `role=application`, `tabindex=0` and no accessible name or description. Arrow Right added a Spring 2022 list including “University of Hawaii at Manoa 60710.” Focus remained on the SVG. The tooltip wrapper and its children exposed zero live or status regions. The separate meeting heatmap has a named data table.
- **Severity:** degrades

### X-05: Dark theme axis labels are below minimum text contrast

- **Criterion:** 1.4.3 Contrast (Minimum)
- **Page / component:** `/analytics`, three trend charts
- **Code:** `web/src/components/analytics/EnrollmentOverTime.tsx:58`, `web/src/components/analytics/UniversityTrend.tsx:54`, `web/src/components/analytics/DeliveryModeShift.tsx:51`
- **Conditions:** Dark, 1280×800, default text size
- **What fails:** Normal-size term and value labels on the plotted axes have insufficient contrast.
- **Evidence:** Computed SVG tick fill was `rgb(102, 102, 102)` at 12 px against `rgb(2, 8, 23)`, giving **3.48:1**. Minimum contrast is 4.5:1 for this size. In light theme the same fill gives 5.74:1 against white.
- **Severity:** degrades

### X-06: Light theme heatmap zeros are below minimum text contrast

- **Criterion:** 1.4.3 Contrast (Minimum)
- **Page / component:** `/analytics`, When classes meet
- **Code:** `web/src/components/analytics/MeetingHeatmap.tsx:81`, `web/src/styles/globals.css:18`
- **Conditions:** Light, 1280×800, Spring 2027 snapshot
- **What fails:** A zero is data and is rendered as 12 px text with insufficient contrast.
- **Evidence:** The sampled `0` cell uses `rgb(100, 116, 139)` on `rgb(241, 245, 249)`, or **4.34:1** against the 4.5:1 requirement.
- **Severity:** minor

### X-07: Graph availability labels are dimmed below minimum contrast

- **Criterion:** 1.4.3 Contrast (Minimum)
- **Page / component:** `/prereqs`, course graph nodes
- **Code:** `web/src/components/prereq/PrereqApp.tsx:65`, `web/src/components/prereq/PrereqApp.tsx:80`
- **Conditions:** Both themes, 1280×800, ICS 311 graph
- **What fails:** The 10 px “not offered this term” text combines foreground alpha with an opacity reduction applied to the whole node. The node still supports activation.
- **Evidence:** ECE 362 computed text alpha was 0.8 inside a node with opacity 0.6. Compositing those values against the canvas yields approximately **1.91:1** on white and **2.54:1** on `rgb(2, 8, 23)`. Both fall below 4.5:1.
- **Severity:** degrades

### X-08: Search text input boundaries have low contrast

- **Criterion:** 1.4.11 Non-text Contrast
- **Page / component:** `/`, Course Number and CRN text inputs
- **Code:** `web/src/components/SearchForm.tsx:375`, `web/src/components/SearchForm.tsx:388`, `web/src/components/ui/input.tsx:13`, `web/src/styles/globals.css:25`, `web/src/styles/globals.css:48`
- **Conditions:** Both themes, inputs enabled and unfocused
- **What fails:** The input fill matches its surrounding surface, leaving the border to show the extent of the editable control.
- **Evidence:** In light theme the border is `rgb(226, 232, 240)` against white, or **1.23:1**. In dark theme it is `rgb(30, 41, 59)` against `rgb(2, 8, 23)`, or **1.37:1**. Required contrast is 3:1.
- **Severity:** degrades

### X-09: Active combobox choices have a low-contrast highlight

- **Criterion:** 1.4.11 Non-text Contrast
- **Page / component:** `/`, Term and other single-select comboboxes using CommandItem
- **Code:** `web/src/components/ui/command.tsx:87`, `web/src/components/ui/combobox.tsx:168`, `web/src/styles/globals.css:20`, `web/src/styles/globals.css:43`
- **Conditions:** Both themes, keyboard navigation inside the options
- **What fails:** The moving keyboard highlight is identified by a low-contrast fill. A check mark, when present, indicates the already applied choice. It stays on that choice as the keyboard highlight moves.
- **Evidence:** Open Term and press Arrow Down to highlight “Fall 2027 (View Only)” without applying it. Its light highlight is `rgb(241, 245, 249)` on white (**1.10:1**). Its dark highlight is `rgb(30, 41, 59)` on `rgb(2, 8, 23)` (**1.37:1**). The row has no active outline or indicator besides the fill.
- **Severity:** degrades

### X-10: Moving the pointer onto a chart tooltip changes its values

- **Criterion:** 1.4.13 Content on Hover or Focus
- **Page / component:** `/analytics`, trend chart tooltips
- **Code:** `web/src/components/analytics/UniversityTrend.tsx:56`, `web/src/components/analytics/DeliveryModeShift.tsx:53`, `web/src/components/analytics/ChartTooltip.tsx:44`
- **Conditions:** Pointer hover at 1280×800 and 320×640
- **What fails:** The tooltip overlays the plot with `pointer-events: none`. Moving into the visible panel continues to drive plot hit-testing. The panel changes terms or disappears before the pointer can rest over the original content.
- **Evidence:** On the university trend at 1280×800, moving from the Fall 2024 data point into the body of its tooltip changed the tooltip to Spring 2025. On the 320 px layout, moving from the plot into the tooltip body hid it. Escape could dismiss a keyboard-opened tooltip.
- **Severity:** degrades

### X-11: The delivery-mode tooltip crops reported percentages

- **Criterion:** 1.4.4 Resize Text, 1.4.10 Reflow, 1.4.12 Text Spacing
- **Page / component:** `/analytics`, Delivery-mode shift in Trends over time
- **Code:** `web/src/components/analytics/AnalyticsApp.tsx:67`, `web/src/components/analytics/DeliveryModeShift.tsx:48`, `web/src/components/analytics/ChartTooltip.tsx:44`, `web/src/components/analytics/ChartTooltip.tsx:58`
- **Conditions:** 320×640 at default styling, 1280×800 with 200% root text sizing, and WCAG text spacing
- **What fails:** A custom tooltip with all term data grows beyond its parent, which clips overflow. There is no horizontal or vertical scroll within the tooltip, and scrolling the page leaves the clipped values outside the parent.
- **Evidence:** On `/analytics?term=202730`, focus Delivery-mode shift and press Arrow Right six times to show Fall 2024. At 320 CSS px, the tooltip extends to x=328 while the group ends at x=289, and the right-aligned percentages extend to x=315. The same clipping occurs when emulating 200% page zoom from 640×800 at 320×400 CSS px and DPR 2. At the 640 px baseline the percentages end at x=385 within the x=601 boundary. At 1280×800 and 200% root text sizing, the last value, “Discussion 0.0%,” starts 80 px below the clipping boundary. At default text size it ends 12 px inside. With the spacing overrides at 1280×800, press Arrow Right four times for Fall 2023. “Discussion 0.0%” starts 4 px below the boundary, compared with 10 px inside it at default spacing.
- **Severity:** degrades

### X-12: Keyboard users cannot rearrange prerequisite graph nodes

- **Criterion:** 2.1.1 Keyboard
- **Page / component:** `/prereqs`, graph node dragging
- **Code:** `web/src/components/prereq/PrereqApp.tsx:246`, `web/src/components/prereq/PrereqApp.tsx:314`, `web/src/components/prereq/PrereqApp.tsx:331`
- **Conditions:** Keyboard and pointer comparison at 1280×800 using the ICS 311 graph
- **What fails:** Dragging can move a node to another position. Enter and Space are intercepted before React Flow receives them, so those keys cannot select a node for moving with the arrow keys. On a non-root node they instead reload the graph centered on that course.
- **Evidence:** Focus ICS 311, press Arrow Right, then Space and Arrow Right. The position stays `translate(1032px, 210px)`. In the same graph, dragging ECE 362 by 75×25 CSS pixels changed its graph position from `translate(143px, 404px)` to approximately `translate(287px, 452px)`. The pointer task is free-position rearrangement.
- **Severity:** blocks

### X-13: Graph nodes have no visible keyboard focus indicator

- **Criterion:** 2.4.7 Focus Visible
- **Page / component:** `/prereqs`, custom course nodes
- **Code:** `web/src/components/prereq/PrereqApp.tsx:60`, `web/src/components/prereq/PrereqApp.tsx:204`, `web/src/components/prereq/PrereqApp.tsx:331`
- **Conditions:** Keyboard, both themes, ICS 311 graph
- **What fails:** The browser focuses each node button. The custom node has no focus styling and the React Flow wrapper suppresses its outline. A root ring marks the root before and after it receives focus.
- **Evidence:** When ICS 311 received focus, the node wrapper still computed `outline-style: none` and `box-shadow: none`. Its child's shadow and root ring were identical before and after. The unfocused and focused ECE 362 node had no focus outline.
- **Severity:** degrades

### X-14: The sticky header can hide a focused search field

- **Criterion:** 2.4.7 Focus Visible
- **Page / component:** `/`, shared sticky header and search form
- **Code:** `web/src/layouts/Layout.astro:35`, `web/src/components/SearchForm.tsx:375`
- **Conditions:** 320×640, dark theme, reverse keyboard navigation after scrolling
- **What fails:** Tabbing backward from the results can cause Chromium to scroll a field to the top of the viewport underneath the header. The focused field and its ring are obscured.
- **Evidence:** Starting at the Spring 2027 ICS URL, Tab into the result rows, then Shift+Tab back through pagination and filters. During the reverse pass, `document.activeElement.id` was `courseNumber`, its bounds were y=0–40 and the sticky header occupied y=0–57. The center hit-test returned a header descendant.
- **Severity:** degrades

### X-15: Automatic search motion can continue without a pause control

- **Criterion:** 2.2.2 Pause, Stop, Hide
- **Page / component:** `/`, auto-search progress bar
- **Code:** `web/src/components/SearchForm.tsx:503`, `web/src/styles/globals.css:155`
- **Conditions:** Default motion preference, simulated slow initial search request after typing
- **What fails:** The animation starts automatically after typing and plays alongside still-operable form content. The indefinite slide has no pause, stop or hide control.
- **Evidence:** Delay only the `courseNumber=101` request by seven seconds in Playwright. Type `101` in Course Number. After 5.77 seconds the moving bar was still active with `animation-iteration-count: infinite` and the course-number control remained enabled. The default-motion UI exposed zero pause, stop or hide controls.
- **Severity:** degrades

### X-16: Search shows a running state with no equivalent live message

- **Criterion:** 4.1.3 Status Messages
- **Page / component:** `/`, running automatic search
- **Code:** `web/src/components/SearchForm.tsx:503`, `web/src/components/ResultsTable.tsx:252`, `web/src/components/ResultsTable.tsx:360`
- **Conditions:** Keyboard and accessibility tree, slow search response
- **What fails:** While a query is in progress the visual bar indicates waiting. The bar is hidden from assistive technology and the results live region becomes empty. The busy flag is applied to the table body, which is also inert during replacement.
- **Evidence:** In the seven-second delay reproduction, the progress container had `aria-hidden="true"` and the only status region contained an empty string at 5.77 seconds. The region reported the number of sections when the request finished.
- **Severity:** degrades

### X-17: The freshness dialog's asynchronous error is not announced

- **Criterion:** 4.1.3 Status Messages
- **Page / component:** `/`, Data freshness dialog
- **Code:** `web/src/components/CoverageDialog.tsx:256`, `web/src/components/CoverageDialog.tsx:272`
- **Conditions:** Keyboard, isolated Playwright context with a simulated HTTP 503 for `/api/coverage`
- **What fails:** The error appears after the dialog opens as a plain paragraph. The focused control and accessible dialog description remain the same.
- **Evidence:** Triggering Freshness with the simulated response displayed “Failed to load coverage.” The accessibility tree exposed a paragraph after the dialog description and the dialog contained zero alerts, statuses or live regions.
- **Severity:** degrades

### X-18: Invalid CRN input returns a no-results message without correction guidance

- **Criterion:** 3.3.1 Error Identification, 3.3.3 Error Suggestion
- **Page / component:** `/`, CRN lookup
- **Code:** `web/src/components/SearchForm.tsx:74`, `web/src/components/SearchForm.tsx:329`, `web/src/components/SearchForm.tsx:388`, `web/src/components/ResultsTable.tsx:239`
- **Conditions:** Keyboard, Spring 2027 search
- **What fails:** The application has a five-digit CRN format check for auto-search. On explicit submission it sends invalid text as a lookup and treats the result like a well-formed CRN with no matching section. Feedback does not identify the malformed field or tell the user the required format.
- **Evidence:** Type `abc` into CRN and press Enter. The field remains `abc`, the result status is “No results found,” and no input error is displayed. The browser input uses `inputmode=numeric`, which does not validate the text.
- **Severity:** degrades

### X-19: Analytics and MCP are only discoverable through the shared menu

- **Criterion:** 2.4.5 Multiple Ways
- **Page / component:** Shared site navigation, Analytics and MCP destinations
- **Code:** `web/src/components/SiteNav.astro:3`, `web/src/layouts/Layout.astro:37`, `web/src/layouts/Layout.astro:78`
- **Conditions:** All four routes, desktop and phone navigation
- **What fails:** Both standalone pages have one discovery mechanism in the audited set. The desktop links and phone menu are responsive presentations of the same navigation.
- **Evidence:** Inspected the rendered links on all four pages and their page source. Links to Analytics and MCP appear only inside Main navigation, including on the search homepage. There are no separate contextual links or page directory entries for them. Course search locates course sections.
- **Severity:** degrades

### X-20: Full graph titles are only revealed visually on pointer hover

- **Criterion:** 2.1.1 Keyboard
- **Page / component:** `/prereqs`, truncated graph course titles
- **Code:** `web/src/components/prereq/PrereqApp.tsx:74`, `web/src/components/prereq/PrereqApp.tsx:314`, `web/src/components/prereq/PrereqApp.tsx:366`
- **Conditions:** Sighted keyboard use, PHIL 319 graph
- **What fails:** Node titles render on one truncated line. The full title is available visually in a native `title` tooltip on the nested text. Tabbing to the parent node and selecting it does not reveal the full title visually. The relationships list uses course codes.
- **Evidence:** In the large PHIL 319 graph, “Introduction to Literature: Culture and Literature” required 272 px of text within a 158 px line. The nested text has the full `title`. Its parent button is the Tab stop. Enter or Space re-centers the graph with the same single-line title. The full text is exposed in the accessibility tree.
- **Severity:** degrades

### X-21: The light theme capacity legend label has low contrast

- **Criterion:** 1.4.3 Contrast (Minimum)
- **Page / component:** `/analytics`, Course enrollment over time legend
- **Code:** `web/src/components/analytics/EnrollmentOverTime.tsx:61`, `web/src/components/analytics/EnrollmentOverTime.tsx:63`
- **Conditions:** Light, 1280×800, default text size
- **What fails:** The series color also paints the 16 px “Capacity” legend text, which has insufficient contrast on the white chart card.
- **Evidence:** The live legend label computes to `rgb(22, 163, 74)` against `rgb(255, 255, 255)`, or **3.30:1**. In dark theme the same text measures 6.07:1.
- **Severity:** degrades

### X-22: Graph request failures render an unannounced no-data message

- **Criterion:** 4.1.3 Status Messages
- **Page / component:** `/prereqs`, graph request result
- **Code:** `web/src/components/prereq/PrereqApp.tsx:183`, `web/src/components/prereq/PrereqApp.tsx:360`
- **Conditions:** Keyboard, isolated Playwright context with a simulated HTTP 503 for the next `/api/prereqs` request
- **What fails:** Selecting a different campus starts a request. When it fails, the canvas displays an ordinary text message and focus returns to the campus control. The status does not have a live role or association with the control.
- **Evidence:** Load the ICS 311 graph at Mānoa and configure the next graph request to return 503. In the campus combobox select “Kauai Community College.” Focus remains on `prereq-campus` after the result. The canvas displays “No prerequisite data for this course.” and contains zero alerts, statuses or live regions.
- **Severity:** degrades
