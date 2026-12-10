# WCAG 2.1 A + AA findings — <auditor>

Shared format for every auditor so findings merge cleanly. Copy this file, fill
it in, keep the headings.

- **Auditor:** <Claude | Codex>
- **Commit audited:** <sha>
- **Server / data:** <base URL; production snapshot date or e2e fixtures>
- **Conditions covered:** light + dark; 1280×800 and 320×640; 200% text zoom;
  1.4.12 text spacing; keyboard only; accessibility tree
- **Tools:** <axe version, Playwright, anything else>

## Verdicts

One row per criterion — all 50. Verdict is `pass`, `fail` or `N/A`. A `fail`
lists its finding IDs; an `N/A` says why in Note.

| Criterion | Level | Verdict | Finding IDs | Note |
|---|---|---|---|---|
| 1.1.1 Non-text Content | A |  |  |  |
| 1.2.1 Audio-only and Video-only (Prerecorded) | A |  |  |  |
| 1.2.2 Captions (Prerecorded) | A |  |  |  |
| 1.2.3 Audio Description or Media Alternative (Prerecorded) | A |  |  |  |
| 1.3.1 Info and Relationships | A |  |  |  |
| 1.3.2 Meaningful Sequence | A |  |  |  |
| 1.3.3 Sensory Characteristics | A |  |  |  |
| 1.4.1 Use of Color | A |  |  |  |
| 1.4.2 Audio Control | A |  |  |  |
| 2.1.1 Keyboard | A |  |  |  |
| 2.1.2 No Keyboard Trap | A |  |  |  |
| 2.1.4 Character Key Shortcuts | A |  |  |  |
| 2.2.1 Timing Adjustable | A |  |  |  |
| 2.2.2 Pause, Stop, Hide | A |  |  |  |
| 2.3.1 Three Flashes or Below Threshold | A |  |  |  |
| 2.4.1 Bypass Blocks | A |  |  |  |
| 2.4.2 Page Titled | A |  |  |  |
| 2.4.3 Focus Order | A |  |  |  |
| 2.4.4 Link Purpose (In Context) | A |  |  |  |
| 2.5.1 Pointer Gestures | A |  |  |  |
| 2.5.2 Pointer Cancellation | A |  |  |  |
| 2.5.3 Label in Name | A |  |  |  |
| 2.5.4 Motion Actuation | A |  |  |  |
| 3.1.1 Language of Page | A |  |  |  |
| 3.2.1 On Focus | A |  |  |  |
| 3.2.2 On Input | A |  |  |  |
| 3.3.1 Error Identification | A |  |  |  |
| 3.3.2 Labels or Instructions | A |  |  |  |
| 4.1.1 Parsing | A |  |  |  |
| 4.1.2 Name, Role, Value | A |  |  |  |
| 1.2.4 Captions (Live) | AA |  |  |  |
| 1.2.5 Audio Description (Prerecorded) | AA |  |  |  |
| 1.3.4 Orientation | AA |  |  |  |
| 1.3.5 Identify Input Purpose | AA |  |  |  |
| 1.4.3 Contrast (Minimum) | AA |  |  |  |
| 1.4.4 Resize Text | AA |  |  |  |
| 1.4.5 Images of Text | AA |  |  |  |
| 1.4.10 Reflow | AA |  |  |  |
| 1.4.11 Non-text Contrast | AA |  |  |  |
| 1.4.12 Text Spacing | AA |  |  |  |
| 1.4.13 Content on Hover or Focus | AA |  |  |  |
| 2.4.5 Multiple Ways | AA |  |  |  |
| 2.4.6 Headings and Labels | AA |  |  |  |
| 2.4.7 Focus Visible | AA |  |  |  |
| 3.1.2 Language of Parts | AA |  |  |  |
| 3.2.3 Consistent Navigation | AA |  |  |  |
| 3.2.4 Consistent Identification | AA |  |  |  |
| 3.3.3 Error Suggestion | AA |  |  |  |
| 3.3.4 Error Prevention (Legal, Financial, Data) | AA |  |  |  |
| 4.1.3 Status Messages | AA |  |  |  |

## Findings

One block per distinct failure. IDs: `C-nn` (Claude), `X-nn` (Codex).
Severity: `blocks` (a user can't complete a task), `degrades` (harder but
possible), `minor`.

### <ID>: <one-line summary>

- **Criterion:** <e.g. 1.4.3 Contrast (Minimum)>
- **Page / component:** <e.g. /analytics — MeetingHeatmap legend>
- **Code:** <web/src/...:line>
- **Conditions:** <theme / viewport / zoom / keyboard / screen reader>
- **What fails:** <the failure, concretely>
- **Evidence:** <tool output, measured values, or exact reproduction steps>
- **Severity:** <blocks | degrades | minor>
