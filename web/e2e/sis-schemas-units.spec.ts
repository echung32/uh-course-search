// Node-only unit tests for the Banner JSON checks (src/lib/sis/schemas.ts),
// against a real searchResults response captured by discovery/scrape_banner.py.
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { BannerShapeError, checkCodeList, checkSearchResults } from "../src/lib/sis/schemas";
import { formatZodIssue } from "../src/lib/validation";

const CALLS = fileURLToPath(new URL("../../discovery/intercepted_calls.json", import.meta.url));

interface Fixture {
  totalCount: number;
  data: Array<Record<string, unknown>>;
  [k: string]: unknown;
}

function fixture(): Fixture {
  const calls = JSON.parse(readFileSync(CALLS, "utf8")) as Array<{ url: string; response_body: unknown }>;
  const call = calls.find((c) => c.url.includes("searchResults/searchResults"));
  if (!call) throw new Error("no searchResults call in intercepted_calls.json");
  const raw = call.response_body;
  const body = (typeof raw === "string" ? JSON.parse(raw) : raw) as Fixture;
  if (!Array.isArray(body.data) || body.data.length < 2) throw new Error("fixture needs >= 2 rows");
  return body;
}

test("checkSearchResults returns the original row objects", () => {
  const f = fixture();
  const res = checkSearchResults(f);
  expect(res.data.length).toBe(f.data.length);
  f.data.forEach((row, i) => expect(res.data[i]).toBe(row));
  expect(JSON.stringify(res.data)).toBe(JSON.stringify(f.data));
});

test("checkSearchResults keeps unknown keys", () => {
  const res = checkSearchResults(fixture());
  const keys = Object.keys(res.data[0]);
  expect(keys).toContain("crossList");
  expect(keys).toContain("instructionalMethod");
  expect(keys).toContain("courseDisplay");
});

test("checkSearchResults accepts unknown nested keys", () => {
  const f = fixture();
  for (const row of f.data) {
    const fac = row.faculty as Array<Record<string, unknown>>;
    if (fac.length) fac[0].extra = 1;
    const mf = row.meetingsFaculty as Array<{ meetingTime: Record<string, unknown> }>;
    if (mf.length) mf[0].meetingTime.extra = 1;
  }
  expect(() => checkSearchResults(f)).not.toThrow();
});

// data:null must NOT become an empty page: syncTerm would read it as "every
// stored section of the subject was dropped" and delete them (Banner's silent
// throttling). Throwing keeps today's path: retry with a fresh handshake, then
// mark the run partial.
test("checkSearchResults rejects data:null", () => {
  expect(() =>
    checkSearchResults({
      success: true,
      totalCount: 0,
      data: null,
      pageOffset: 0,
      pageMaxSize: 10,
      sectionsFetchedCount: 0,
      pathMode: "search",
    })
  ).toThrow(BannerShapeError);
});

test("checkCodeList keeps a null description (as before) instead of failing the list", () => {
  expect(checkCodeList([{ code: "XYZ", description: null }], "getSubjects")).toEqual([
    { code: "XYZ", description: null },
  ]);
});

test("checkSearchResults names the bad row", () => {
  const f = structuredClone(fixture());
  f.data[1].enrollment = "5";
  const crn = String(f.data[1].courseReferenceNumber);
  let err: unknown;
  try {
    checkSearchResults(f);
  } catch (e) {
    err = e;
  }
  expect(err).toBeInstanceOf(BannerShapeError);
  const msg = (err as Error).message;
  expect(msg).toContain("data[1]");
  expect(msg).toContain(crn);
  expect(msg).toContain("enrollment");
});

test("checkSearchResults rejects a non-object row", () => {
  let err: unknown;
  try {
    checkSearchResults({ totalCount: 1, data: [null] });
  } catch (e) {
    err = e;
  }
  expect(err).toBeInstanceOf(BannerShapeError);
  expect((err as Error).message).toContain("data[0]");
});

test("checkSearchResults rejects a missing data array", () => {
  expect(() => checkSearchResults({ totalCount: 1 })).toThrow(BannerShapeError);
});

test("checkCodeList parses code/description and rejects bad rows", () => {
  expect(checkCodeList([{ code: "ICS", description: "Info & Comp Sci", x: 1 }], "getSubjects")).toEqual([
    { code: "ICS", description: "Info & Comp Sci" },
  ]);
  let err: unknown;
  try {
    checkCodeList([{ code: 1 }], "getSubjects");
  } catch (e) {
    err = e;
  }
  expect(err).toBeInstanceOf(BannerShapeError);
  expect((err as Error).message.startsWith("getSubjects")).toBe(true);
});

test("formatZodIssue includes the path", () => {
  const r = z.object({ a: z.array(z.number()) }).safeParse({ a: [1, "x"] });
  expect(r.success).toBe(false);
  if (!r.success) expect(formatZodIssue(r.error).startsWith("a.1: ")).toBe(true);
});
