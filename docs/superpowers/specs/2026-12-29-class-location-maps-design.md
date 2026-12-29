# Class location → Google / Apple Maps

Status: approved in conversation 2026-12-29.

## Intent

A student sees `BIL 152` and doesn't know where that is. UH's own campus map
(map.hawaii.edu/manoa) shows buildings but can't navigate. Make a class's
building open in Google Maps or Apple Maps, where navigation works.

## Goals

- From the results table's Room column and the detail dialog's Location, open the
  class's **building** in Google Maps or Apple Maps.
- All UH campuses, Mānoa first.

## Non-goals

- An embedded map in the app; routes between classes; room- or entrance-level
  positions (UH publishes only building outlines).

## Anti-goals

- Sending someone to the wrong place. A building we can't match confidently has
  no link and renders exactly as today.
- A live dependency on UH's map server, an API key, a DB change, or extra
  per-request gateway calls.

## Facts this rests on (checked 2026-12-29)

- UH's ArcGIS server publishes building polygons per campus, no token needed:
  `OneMap_Public/MA_OneMapPublic` layer 0 (Mānoa, 259) and
  `{HA,HI,HO,KA,KU,LE,MU,WI,WO}/…_Buildings…`. `PROP_NUM` identifies a building.
- Mānoa records carry Banner building codes in `ABBREV1`/`ABBREV2`. Matching on
  them (plus names) covers 6,366 of 6,448 (98.7%) in-person Mānoa meetings that
  have a building, in the four active terms of the local 2026-12-10 snapshot.
  All campuses: 8,426 of 12,040 (70%) before any hand matching.
- Every Banner building code seen in the six terms checked (253) has exactly one
  description, so the code alone is the key. Some sections meet on another
  campus (`LC4` on a West Oʻahu section), which a per-campus key would miss.
- Some codes match several outlines (`HL` = Hale Laulima dorm + Hamilton Library
  + its addition). These need an explicit pick.
- Honolulu CC `BLDnn` appears to be property number `88nn` (to be confirmed
  while matching).

## Approaches

1. **Checked-in building table + outbound links (picked).** Zero runtime cost, and
   every mapping is reviewable in a diff. Cost: rerun a script when UH adds a
   building.
2. **Embedded map in the app.** Heavier, and you still leave it to navigate.
3. **Link that searches Maps for the building name.** No table to maintain, but
   it can land on the wrong place.

## Design

- **`web/src/data/buildings.json`** — generated: Banner code →
  `{ name, lat, lng }`.
- **`web/scripts/building-map.ts`** — an explicit code → UH building
  (`campus` + `PROP_NUM`) table, plus coordinates typed in directly for off-campus
  sites, each with its source.
- **`web/scripts/build-buildings.ts`** (`yarn buildings`) — fetches UH's layers,
  resolves the table to a point inside each building, and writes the JSON. Fails
  if a listed building no longer exists. Also reports Banner codes in the search
  DB that have no entry, by meeting count.
- **`web/src/lib/mapLinks.ts`** — looks up a meeting's building and builds the
  two URLs:
  - Google: `https://www.google.com/maps/search/?api=1&query=<lat>,<lng>`
  - Apple: `https://maps.apple.com/place?coordinate=<lat>,<lng>&name=<name>`
- **`web/src/components/LocationLink.tsx`** — the room text as a button with a pin
  icon, opening a small popover with the two links (new tab). Used by
  `ScheduleCell` and by both layouts of `SectionDialog`'s meetings table. Clicking
  it must not toggle the results row. No entry → plain text.

Opens a pin rather than directions: directions from the current location are wrong
for someone planning from home, and Directions is one tap away in both apps.

## Checks

- Unit: URL building, lookup, online/TBA/unknown → no link; every coordinate lies
  in Hawaiʻi.
- e2e: popover opens from the table without expanding the row and from the
  dialog; hrefs are right; unmatched rooms stay plain text.
- Existing axe and accessibility specs stay green, with the popover open included.
- By hand: spot-check pins for the busiest buildings; open both links on a phone.

## Left to the builder

Which off-campus sites are worth adding (busiest first), styling details, and how
an interior point is computed.
