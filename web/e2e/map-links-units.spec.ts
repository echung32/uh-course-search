// Node-only unit tests for the class-location map links: the pin geometry
// (src/lib/geo.ts), the URLs (src/lib/mapLinks.ts) and the building table (scripts/building-map.ts →
// src/data/buildings.json). No browser, no app server.
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { BUILDINGS, UNMAPPED } from "../scripts/building-map";
import { interiorPoint, isInside, type Ring } from "../src/lib/geo";
import { mapLinks } from "../src/lib/mapLinks";

const buildings: Record<string, { name: string; lat: number; lng: number }> = JSON.parse(
  readFileSync(join(import.meta.dirname, "../src/data/buildings.json"), "utf8")
);

test("interiorPoint is the center of a square", () => {
  const square: Ring = [[0, 0], [4, 0], [4, 4], [0, 4], [0, 0]];
  const [x, y] = interiorPoint([square]);
  expect(x).toBeCloseTo(2);
  expect(y).toBeCloseTo(2);
});

test("interiorPoint stays inside a U-shaped building", () => {
  // The centroid (≈ 5, 3.8) falls in the open courtyard.
  const u: Ring = [[0, 0], [10, 0], [10, 10], [8, 10], [8, 2], [2, 2], [2, 10], [0, 10], [0, 0]];
  expect(isInside([5, 3.8], [u])).toBe(false);
  expect(isInside(interiorPoint([u]), [u])).toBe(true);
});

test("interiorPoint avoids a courtyard cut out as a hole", () => {
  const outer: Ring = [[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]];
  const hole: Ring = [[2, 2], [2, 8], [8, 8], [8, 2], [2, 2]];
  expect(isInside(interiorPoint([outer, hole]), [outer, hole])).toBe(true);
});

test("every mapped building has a name and a point in Hawaii", () => {
  expect(Object.keys(buildings).length).toBeGreaterThan(0);
  for (const [code, b] of Object.entries(buildings)) {
    expect(b.name.trim(), code).not.toBe("");
    expect(b.lat, code).toBeGreaterThanOrEqual(18.9);
    expect(b.lat, code).toBeLessThanOrEqual(22.3);
    expect(b.lng, code).toBeGreaterThanOrEqual(-160.3);
    expect(b.lng, code).toBeLessThanOrEqual(-154.8);
  }
});

test("buildings.json is in step with the table it is generated from", () => {
  expect(Object.keys(buildings).sort()).toEqual(Object.keys(BUILDINGS).sort());
  for (const [code, b] of Object.entries(BUILDINGS)) expect(buildings[code].name, code).toBe(b.name);
});

test("no code is both mapped and listed as unmapped", () => {
  expect(Object.keys(BUILDINGS).filter((code) => code in UNMAPPED)).toEqual([]);
});

test("mapLinks pins the building in Google and Apple Maps", () => {
  const { lat, lng } = buildings.BIL;
  const expected = {
    name: "Bilger Hall",
    google: `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`,
    apple: `https://maps.apple.com/place?coordinate=${lat},${lng}&name=Bilger%20Hall`,
  };
  expect(mapLinks("BIL", "152")).toEqual(expected);
  expect(mapLinks(" bil ", null)).toEqual(expected);
});

test("every building's name survives the Apple Maps URL", () => {
  for (const [code, b] of Object.entries(buildings)) {
    expect(new URL(mapLinks(code, "101")!.apple).searchParams.get("name"), code).toBe(b.name);
  }
});

test("mapLinks gives nothing for places it can't vouch for", () => {
  for (const code of [null, "", "ONLINE", "TBA", "OFF/C", "TENNIS", "ZZZ", "constructor", "__proto__"]) {
    expect(mapLinks(code, "101"), String(code)).toBeNull();
  }
});

test("mapLinks gives nothing when the room says the meeting is online", () => {
  // Early-college sections list the high school with room WWW.
  for (const room of ["WWW", "ONLINE", "ASYNC", "SYNC", " www "]) expect(mapLinks("KAPHS", room), room).toBeNull();
  expect(mapLinks("KAPHS", null)).not.toBeNull();
});
