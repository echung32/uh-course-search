# UH Course Search — Accessibility Conformance Report

**WCAG Edition** — based on VPAT® Version 2.5 (the WCAG report format of the
Information Technology Industry Council's Voluntary Product Accessibility
Template®).

| | |
|---|---|
| **Name of product / version** | UH Course Search (web application), commit `ce08366` on branch `a11y/wcag-21-aa` |
| **Report date** | 2026-12-10 |
| **Product description** | A read-only web application for searching University of Hawaiʻi course sections. Four pages: course search (`/`), enrollment analytics (`/analytics`), a prerequisite-graph explorer (`/prereqs`) and a page documenting the site's MCP endpoint (`/mcp`). No accounts, no user-submitted data, no audio or video. |
| **Contact information** | _[vendor / maintainer name and accessibility contact — to be filled in by the maintainer]_ |
| **Notes** | This report describes the application's own pages. It does not cover the University's Banner registration system, from which the course data originates, or any external site the application links to. |

## Evaluation methods used

This is a **self-evaluation performed by AI coding agents**, not an audit by
an independent accessibility firm and not testing by people with
disabilities (see the legal disclaimer).

- **Who:** two AI agents — Claude (Anthropic, via Claude Code) and Codex
  (OpenAI, via Codex CLI) — audited the whole application independently
  against every WCAG 2.1 Level A and AA success criterion, merged their
  findings, fixed them, reviewed each other's fixes, and then re-tested every
  finding. The full record is [`audit.md`](audit.md), including the post-fix
  re-audit this report's conformance levels are taken from.
- **What was tested:** the production build, running locally over a copy of
  the production database (real course data: Spring 2027 term), plus the
  automated test suite's fixture data. All four pages, the shared layout,
  and their interactive states (expanded result rows, dialogs, open menus,
  chart tooltips, error and loading states).
- **Conditions:** light and dark themes; 1280×800 and 320×640 CSS-pixel
  viewports; 200% zoom; the WCAG 1.4.12 text-spacing overrides; keyboard-only
  operation; the browser accessibility tree (names, roles, states, live
  regions) in Chromium. Automated regression tests also run in Firefox and
  WebKit.
- **Tools:** axe-core 4.14.1 (via `@axe-core/playwright`); Playwright 1.60
  scripts measuring computed colour contrast, control boundaries, focus
  indicators, tab order, reflow and clipping, and tooltip behaviour;
  simulated slow and failed network requests; screenshots; source review.
- **Not done:** no testing with an actual screen reader's speech output
  (JAWS, NVDA, VoiceOver, TalkBack), no testing with voice control, switch
  access or screen magnifiers, and no testing by users with disabilities.
  Where this report says assistive technology "is given" a name, role or
  announcement, that was verified in the accessibility tree, not by
  listening to a screen reader.

## Applicable standards / guidelines

| Standard / guideline | Included in report |
|---|---|
| [Web Content Accessibility Guidelines 2.0](https://www.w3.org/TR/2008/REC-WCAG20-20081211/) | Level A — Yes · Level AA — Yes · Level AAA — No |
| [Web Content Accessibility Guidelines 2.1](https://www.w3.org/TR/WCAG21/) | Level A — Yes · Level AA — Yes · Level AAA — No |
| [Web Content Accessibility Guidelines 2.2](https://www.w3.org/TR/WCAG22/) | Level A — No · Level AA — No · Level AAA — No |

## Terms

The terms used in the Conformance Level column are defined as follows:

- **Supports:** the functionality of the product has at least one method
  that meets the criterion without known defects, or meets it with
  equivalent facilitation.
- **Partially Supports:** some functionality of the product does not meet
  the criterion.
- **Does Not Support:** the majority of product functionality does not meet
  the criterion.
- **Not Applicable:** the criterion is not relevant to the product.
- **Not Evaluated:** the product has not been evaluated against the
  criterion. This can be used only for WCAG Level AAA criteria.

## WCAG 2.1 report

The product is a web application, so every conformance level below is for
**Web**. (The VPAT's Electronic Docs, Software and Authoring Tool categories
do not apply.) "Tested" in the remarks refers to the checks recorded in
[`audit.md`](audit.md); F-numbers are findings from that audit that were
fixed before this report.

### Table 1: Success Criteria, Level A

| Criteria | Conformance level | Remarks and explanations |
|---|---|---|
| **1.1.1 Non-text Content** | Supports | Icons that carry meaning have text names; decorative icons are hidden from assistive technology. Each of the three trend charts has an accessible name and an expandable data table giving the same values as text (F-01). The meeting-time heatmap is a real data table. The prerequisite graph has a text list of every relationship. |
| **1.2.1 Audio-only and Video-only (Prerecorded)** | Not Applicable | The product has no audio or video. |
| **1.2.2 Captions (Prerecorded)** | Not Applicable | The product has no audio or video. |
| **1.2.3 Audio Description or Media Alternative (Prerecorded)** | Not Applicable | The product has no audio or video. |
| **1.3.1 Info and Relationships** | Supports | Pages use landmarks, one `h1` and ordered headings; form fields have programmatic labels; results are a data table with column headers, including a header for each of the Days, Time, Room and Dates columns under "Schedule" (F-16) and a named first column (F-17). When a section has several meetings, each line is numbered for assistive technology so a time can be matched to its room. |
| **1.3.2 Meaningful Sequence** | Supports | DOM order matches the visual order on every page at both viewport sizes. Multi-meeting schedule lines carry meeting numbers so their order is meaningful when read one column at a time (F-16). |
| **1.3.3 Sensory Characteristics** | Supports | Instructions do not rely on shape, size, position or sound. |
| **1.4.1 Use of Color** | Supports | Section status (Open / Waitlist / Closed) is written as text next to the enrollment count; the coloured row edge only repeats it (F-17). In the line chart the Capacity series is dashed and Enrolled is solid (F-02). Stacked-chart series are edged in their own colour (separated by lines in dark mode) and named in the legend, in the tooltip and in each chart's data table. The one link inside running text (MCP page) is underlined; other links stand alone as navigation or labelled actions. |
| **1.4.2 Audio Control** | Not Applicable | The product plays no audio. |
| **2.1.1 Keyboard** | Supports | All functions were operated with the keyboard alone: search form and menus, result rows and dialogs, chart exploration (arrow keys), and the prerequisite graph — including re-centering on a course (Enter/Space) and moving a course node (arrow keys; F-10). Full course titles appear on keyboard focus as well as on hover (F-11). |
| **2.1.2 No Keyboard Trap** | Supports | Focus can be moved away from every component with standard keys; dialogs and menus close with Esc and return focus to the control that opened them. |
| **2.1.4 Character Key Shortcuts** | Not Applicable | The product defines no single-character keyboard shortcuts. |
| **2.2.1 Timing Adjustable** | Not Applicable | The product sets no time limits. |
| **2.2.2 Pause, Stop, Hide** | Supports | Nothing moves, blinks, scrolls or auto-updates for more than five seconds alongside other content; the only animation is a brief loading indicator that ends when the request does. |
| **2.3.1 Three Flashes or Below Threshold** | Supports | Nothing flashes. |
| **2.4.1 Bypass Blocks** | Supports | A "Skip to main content" link is the first focusable element on every page; pages use landmarks. |
| **2.4.2 Page Titled** | Supports | Each page has a title naming the page and the site. |
| **2.4.3 Focus Order** | Supports | Tab order follows the visual order on every page. In the prerequisite graph, focus goes to the course nodes; the connecting lines (whose relationships are also given as a text list) are no longer tab stops (F-07). |
| **2.4.4 Link Purpose (In Context)** | Supports | Link text, or link text with its table row or heading, identifies each link's destination. |
| **2.5.1 Pointer Gestures** | Supports | No function requires a multipoint or path-based gesture; the graph can be zoomed with on-screen buttons and nodes moved with the keyboard. |
| **2.5.2 Pointer Cancellation** | Supports | Controls act on release (standard click activation); nothing acts on the down-event alone. |
| **2.5.3 Label in Name** | Supports | The accessible names of controls contain their visible label text. |
| **2.5.4 Motion Actuation** | Not Applicable | The product has no functions operated by device or user motion. |
| **3.1.1 Language of Page** | Supports | Every page declares `lang="en"`. |
| **3.2.1 On Focus** | Supports | Moving focus never changes context. |
| **3.2.2 On Input** | Supports | Changing a filter updates the results in place on the same page; it does not move focus, open anything or navigate. |
| **3.3.1 Error Identification** | Supports | A CRN that is not five digits is marked invalid on the field with a text message, whether it was typed or arrived in a link; focus moves to the field when Search is pressed (F-20). Failed requests are reported in text. No other field is checked for errors: free-text filters that match nothing give "No results found". |
| **3.3.2 Labels or Instructions** | Supports | Every field has a visible label; format hints are given as placeholder examples and help text. |
| **4.1.1 Parsing** | Supports | No duplicate IDs or malformed markup were found by automated scanning. (This criterion is obsolete in WCAG 2.2 and is always considered satisfied for HTML there.) |
| **4.1.2 Name, Role, Value** | Supports | Custom controls (comboboxes, multi-select, switch, dialogs, disclosure rows) expose names, roles, states and values; the trend charts have accessible names (F-01). axe-core reports no violations in 36 page-state × theme × viewport scans of the real-data build, nor in the 40 scans the test suite runs on every change. Verified in the browser accessibility tree; screen-reader speech was not separately tested. |

### Table 2: Success Criteria, Level AA

| Criteria | Conformance level | Remarks and explanations |
|---|---|---|
| **1.2.4 Captions (Live)** | Not Applicable | The product has no audio or video. |
| **1.2.5 Audio Description (Prerecorded)** | Not Applicable | The product has no audio or video. |
| **1.3.4 Orientation** | Supports | Content is not locked to portrait or landscape. |
| **1.3.5 Identify Input Purpose** | Not Applicable | No field collects information about the user. |
| **1.4.3 Contrast (Minimum)** | Supports | Measured from computed colours in both themes on every page and state: all text is at least 4.5:1 (3:1 for large text), including error messages (F-13), chart axis and legend text (F-03), heatmap cells (F-04), and the prerequisite graph's "not offered" labels and attribution link (F-08, F-09). |
| **1.4.4 Resize Text** | Supports | At 200% zoom no content or function is lost and no page scrolls horizontally; chart tooltips stay within the viewport (F-06). Long values selected in a menu button can be shortened with an ellipsis; the full value is shown when the menu is opened and is the control's accessible value. |
| **1.4.5 Images of Text** | Supports | The product uses no images of text. |
| **1.4.10 Reflow** | Supports | At 320 CSS pixels wide, pages reflow to one column without horizontal page scrolling. The results table and heatmap — data tables, which need two dimensions — scroll inside their own labelled, keyboard-focusable regions. Chart tooltips fit the viewport (F-06). |
| **1.4.11 Non-text Contrast** | Supports | Measured in both themes: text-field and menu-button borders are 3.26:1 (F-14); focus indicators and the active-option outline in every list are at least 3:1 (F-15); the two stacked charts are each followed by a data table giving every plotted value, so their band fills are not required for understanding (W3C's Understanding 1.4.11 names information "available in another form, such as in a table that follows the graph"); even so, each band's edge is drawn in its series colour at full strength (at least 3.09:1 against the background), and in dark mode the fills are opaque (at least 3.18:1) with separator lines. In light mode the fills are deliberately soft (1.91–2.79:1) (F-02). |
| **1.4.12 Text Spacing** | Supports | With the WCAG text-spacing overrides applied, no content is cut off or overlaps, including chart tooltips (F-06). (Shortened menu-button values behave as described under 1.4.4.) |
| **1.4.13 Content on Hover or Focus** | Supports | Hints and chart tooltips can be dismissed with Esc, stay visible while the pointer is over them (F-05), and remain until dismissed or the pointer or focus moves away. Chart tooltips sit beside the pointer so they do not block moving along the chart. |
| **2.4.5 Multiple Ways** | Supports | The product has four pages, each linked from every page through the site navigation — the approach WCAG's guidance accepts for a small site. |
| **2.4.6 Headings and Labels** | Supports | Headings and labels describe their sections and fields. |
| **2.4.7 Focus Visible** | Supports | Every focusable element shows a visible focus indicator in both themes, including prerequisite-graph nodes (F-07) and the active option in every menu list (F-15). |
| **3.1.2 Language of Parts** | Not Applicable | The product has no passages in a language other than English; Hawaiian place and proper names are used as names. |
| **3.2.3 Consistent Navigation** | Supports | The site navigation is the same, in the same order, on every page. |
| **3.2.4 Consistent Identification** | Supports | Components with the same function are named the same way across pages. |
| **3.3.3 Error Suggestion** | Supports | The CRN error says what is expected and gives an example ("Enter a 5-digit CRN, e.g. 71843."; F-20). |
| **3.3.4 Error Prevention (Legal, Financial, Data)** | Not Applicable | The product is read-only: it makes no commitments or transactions and stores no user data. |
| **4.1.3 Status Messages** | Supports | Result counts, "Searching…" (F-18), "no results", load failures on the search page, the freshness dialog (F-19), the prerequisite graph (F-12) and each analytics chart, "no data" messages on the charts and the graph, and chart values during keyboard exploration are exposed through status or alert live regions without moving focus. Verified in the accessibility tree; screen-reader speech was not separately tested. |

### Table 3: Success Criteria, Level AAA

Level AAA was outside the scope of this evaluation.

| Criteria | Conformance level | Remarks and explanations |
|---|---|---|
| 1.2.6 Sign Language (Prerecorded) | Not Evaluated | |
| 1.2.7 Extended Audio Description (Prerecorded) | Not Evaluated | |
| 1.2.8 Media Alternative (Prerecorded) | Not Evaluated | |
| 1.2.9 Audio-only (Live) | Not Evaluated | |
| 1.3.6 Identify Purpose | Not Evaluated | |
| 1.4.6 Contrast (Enhanced) | Not Evaluated | |
| 1.4.7 Low or No Background Audio | Not Evaluated | |
| 1.4.8 Visual Presentation | Not Evaluated | |
| 1.4.9 Images of Text (No Exception) | Not Evaluated | |
| 2.1.3 Keyboard (No Exception) | Not Evaluated | |
| 2.2.3 No Timing | Not Evaluated | |
| 2.2.4 Interruptions | Not Evaluated | |
| 2.2.5 Re-authenticating | Not Evaluated | |
| 2.2.6 Timeouts | Not Evaluated | |
| 2.3.2 Three Flashes | Not Evaluated | |
| 2.3.3 Animation from Interactions | Not Evaluated | |
| 2.4.8 Location | Not Evaluated | |
| 2.4.9 Link Purpose (Link Only) | Not Evaluated | |
| 2.4.10 Section Headings | Not Evaluated | |
| 2.5.5 Target Size | Not Evaluated | |
| 2.5.6 Concurrent Input Mechanisms | Not Evaluated | |
| 3.1.3 Unusual Words | Not Evaluated | |
| 3.1.4 Abbreviations | Not Evaluated | |
| 3.1.5 Reading Level | Not Evaluated | |
| 3.1.6 Pronunciation | Not Evaluated | |
| 3.2.5 Change on Request | Not Evaluated | |
| 3.3.5 Help | Not Evaluated | |
| 3.3.6 Error Prevention (All) | Not Evaluated | |

## Legal disclaimer

This report is a good-faith self-evaluation produced by AI coding agents at
the request of the product's maintainer. It has not been reviewed by an
accessibility professional, was not produced by an independent third party,
and did not include testing with assistive technologies in use or testing by
people with disabilities. It describes the product at the commit named above
and is not a warranty, a certification, or a legal determination of
compliance with the Americans with Disabilities Act, Section 504 or Section
508 of the Rehabilitation Act, or any other law. An organisation relying on
this product to meet a legal obligation should obtain its own evaluation.
"Voluntary Product Accessibility Template" and "VPAT" are registered
service marks of the Information Technology Industry Council (ITI).
