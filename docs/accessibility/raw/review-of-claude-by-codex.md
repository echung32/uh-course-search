# Review of Claude’s accessibility fixes

Reviewed Claude’s three commits from `ebba465` through `80b61f6` against the merged audit. The branch advanced to `7464cbd` during review, and its eight files from those three commits match the reviewed revision. All 64 Chromium tests in `a11y-search.spec.ts`, `accessibility.spec.ts`, and `search.spec.ts` passed in a temporary checkout. Additional Playwright checks covered both themes, 320 px reflow, the accessibility tree, and the separate keyboard submission paths. Screen-reader speech and other browser engines were outside this run.

## Important findings

### F-15 · The Attributes and Rows per page lists still use faint focus highlights

**Criterion** 2.4.7 Focus Visible and 1.4.11 Non-text Contrast

**Location** `web/src/components/ui/multi-combobox.tsx:168`, `web/src/components/ui/select.tsx:118`, `web/e2e/a11y-search.spec.ts:43`

The new outline works in Term and other cmdk pickers. Attributes and Rows per page use separate option implementations. On the ICS fixture results, I opened each list and pressed Arrow Down. The active Attributes option and the focused “50” option in Rows per page had no outline or box shadow. Their only cue was the fill, measured at **1.10:1** in light and **1.37:1** in dark against the list background. The current test exercises Term alone.

Apply the same inset focus outline to the active Attributes option and to the focused Radix select option. Keep the active indicator separate from the selected checkmark. Cover both lists in light and dark tests.

### F-20 · Submitting with the Search button leaves the CRN error offscreen and unannounced

**Criterion** 4.1.3 Status Messages. The error identifies the format problem and suggests a correction under 3.3.1 and 3.3.3.

**Location** `web/src/components/SearchForm.tsx:336`, `web/src/components/SearchForm.tsx:408`, `web/e2e/a11y-search.spec.ts:140`

At 320×640, I entered `abc`, focused Search, and pressed Enter. Focus stayed on Search. The new error paragraph was at y=−107 to −91 px, above the viewport. Its text became the CRN field’s description, while Search had no description and the message was outside any live region. The test submits from CRN itself, where focus is already on the control connected to the error.

After rendering the error, move focus to CRN and ensure the field and correction enter the viewport. A persistent live region can also announce the correction while focus remains on Search. Test keyboard activation of Search at 320 px and check that the correction is revealed. [W3C guidance on status messages](https://www.w3.org/WAI/WCAG21/Understanding/status-messages)

### F-20 · A malformed CRN in a shared URL bypasses validation

**Criterion** 3.3.1 Error Identification and 3.3.3 Error Suggestion

**Location** `web/src/components/SearchApp.tsx:176`, `web/src/components/SearchApp.tsx:252`, `web/src/components/SearchForm.tsx:336`

Visiting `/?term=202710&crn=abc` on the review build sent one lookup with `crn=abc` and displayed “No results found.” The populated CRN field had no `aria-invalid` state or correction text. The validator runs on form submission. The URL-driven search effect calls the lookup directly, which also matters when reopening a link or history entry produced before the fix.

Share the five-digit check with the URL-driven search path. Retain the value for correction, expose the same field error, and skip the lookup. Add a direct-navigation test.

## Minor findings

### F-16 · Blank meeting fields expose a meeting number with no value

**Criterion** 1.3.1 Info and Relationships and 1.3.2 Meaningful Sequence

**Location** `web/src/components/ScheduleCell.tsx:47`, `web/src/components/ScheduleCell.tsx:100`, `web/src/components/ScheduleCell.tsx:129`

The numbering lets users correlate populated times, rooms and dates across columns. The branch also adds a standalone label to blank slots. Chromium exposed the Days cell for CRN 10005 as “Meeting 1: MWF Meeting 2: T Meeting 3:” and the Dates cell as “Meeting 1: Meeting 2: Sep 2 only Meeting 3:”. A listener has to infer why two numbered entries have no value.

Keep the visual placeholders for alignment. Omit the spoken prefix for an empty entry, or give it a truthful description when the data distinguishes a usual date range from an unspecified one. Assert the accessible cell text for a row that has both populated and blank parts.

### F-16 · Header test checks alignment without checking the header association

**Criterion** 1.3.1 Info and Relationships

**Location** `web/e2e/a11y-search.spec.ts:67`, `web/src/components/ResultsTable.tsx:352`

The test finds Days and Dates by matching a data cell’s x-coordinate to the last header row. This checks visual alignment and header presence. An incorrect programmatic association could pass with the same geometry, and Time and Room are absent from the association check. Chromium exposed the new column-header roles and numbered values in the sampled rows. This is a regression-coverage gap.

Use explicit column and column-group associations, or header IDs and `headers` where appropriate. Check all four schedule cells with and without the Campus column and retain the geometry check as a separate layout assertion. [W3C guidance on two-tier headers](https://www.w3.org/WAI/tutorials/tables/irregular/)

## Findings with no issues

| Finding | Review result |
|---|---|
| F-13 · 1.4.3 | **No issues.** The search error and destructive surface specs passed in both themes. The real Freshness error in the fixture dialog measured **6.42:1** light and **7.28:1** dark after the opening animation. |
| F-14 · 1.4.11 | **No issues.** The Course Number and CRN boundary tests passed in both themes. The CRN samples measured **3.26:1** in both. |
| F-17 · 1.4.1, 1.3.1 | **No issues.** The enrollment cell exposes visible status wording and the disclosure column has a Details header. The sampled status text on row hover measured **4.72:1** light and **7.65:1** dark. The 320 px results viewport keeps the table’s horizontal scrolling inside the results region. |
| F-18 · 4.1.3 | **No issues.** During a delayed search, the existing status region changes to “Searching…” and then restores the result summary. |
| F-19 · 4.1.3 | **No issues.** An intercepted Freshness HTTP 503 produced an alert with the error text in Chromium’s accessibility tree. [W3C guidance on dynamic alerts](https://www.w3.org/WAI/ARIA/apg/patterns/alert/) |
| X-14 · 2.4.11 (WCAG 2.2) | **No issues.** At 320×640, Shift+Tab returned to Course Number at y=340 with the 57 px sticky header. Disabling only the new scroll padding reproduced focus at y=0–40 under the header. |

The added visually hidden spans expose status and meeting text to assistive technology. The patch retains visible labels in accessible names and preserves the existing search form and table design.
