/**
 * Runtime checks for Banner's JSON responses (the endpoints in ./client.ts that
 * return JSON rather than HTML fragments).
 *
 * Section rows are CHECKED, never transformed: `checkSearchResults` returns the
 * original row objects. The delta sync (ingest/diff.ts) decides "unchanged" by
 * comparing JSON.stringify(incoming) with the stored raw_json byte-for-byte, and
 * Zod's parsed output drops unknown keys / rebuilds objects — storing it would
 * make every section look changed.
 *
 * The section schema covers only the fields the write path reads (db/mappers.ts
 * and ingest/diff.ts), and is nullish wherever those already tolerate absence, so
 * a harmless Banner addition can't break the daily sync. Unknown keys pass.
 * Widening it is cheap; tightening it must be re-checked against production with
 * scripts/dump-raw-json.mjs | scripts/check-raw-json.ts.
 */
import { z } from "zod";
import { formatZodIssue } from "@/lib/validation";
import type { AutocompleteItem, CourseSection, SearchResultsResponse } from "./types";

export class BannerShapeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BannerShapeError";
  }
}

const str = z.string();
const nstr = z.string().nullish();
const nnum = z.number().nullish();
const nbool = z.boolean().nullish();

const facultySchema = z.looseObject({
  bannerId: nstr,
  displayName: nstr,
  emailAddress: nstr,
  primaryIndicator: nbool,
  category: nstr,
});

const meetingTimeSchema = z.looseObject({
  beginTime: nstr,
  endTime: nstr,
  startDate: nstr,
  endDate: nstr,
  building: nstr,
  buildingDescription: nstr,
  room: nstr,
  campus: nstr,
  meetingType: nstr,
  meetingTypeDescription: nstr,
  monday: nbool,
  tuesday: nbool,
  wednesday: nbool,
  thursday: nbool,
  friday: nbool,
  saturday: nbool,
  sunday: nbool,
});

/** One searchResults row — the fields the write path reads; unknown keys pass. */
export const bannerSectionSchema = z.looseObject({
  courseReferenceNumber: str,
  term: str,
  subject: str,
  subjectDescription: nstr,
  courseNumber: str,
  sequenceNumber: nstr,
  subjectCourse: nstr,
  courseTitle: str,
  campusDescription: nstr,
  scheduleTypeDescription: nstr,
  partOfTerm: nstr,
  creditHours: nnum,
  creditHourLow: nnum,
  creditHourHigh: nnum,
  maximumEnrollment: nnum,
  enrollment: nnum,
  seatsAvailable: nnum,
  waitCapacity: nnum,
  waitCount: nnum,
  waitAvailable: nnum,
  openSection: nbool,
  linkIdentifier: nstr,
  isSectionLinked: nbool,
  faculty: z.array(facultySchema),
  meetingsFaculty: z.array(z.looseObject({ meetingTime: meetingTimeSchema })),
  sectionAttributes: z.array(z.looseObject({ code: nstr, description: nstr })),
});

// `data` must be an array. A `data: null` page is NOT treated as empty: the
// delta sync would read it as "every stored section of this subject was
// dropped" and delete them. Throwing keeps the old path (retry the subject with
// a fresh handshake, then mark the run partial).
const envelopeSchema = z.looseObject({
  totalCount: z.number(),
  data: z.array(z.unknown()),
});

/**
 * Checks a searchResults body and returns it with `data` holding the ORIGINAL
 * row objects. Throws BannerShapeError naming the failing row and field.
 */
export function checkSearchResults(json: unknown): SearchResultsResponse {
  const env = envelopeSchema.safeParse(json);
  if (!env.success) throw new BannerShapeError(`searchResults: ${formatZodIssue(env.error)}`);
  const rows = env.data.data;
  rows.forEach((row, i) => {
    const r = bannerSectionSchema.safeParse(row);
    if (!r.success) {
      const crn = (row as { courseReferenceNumber?: unknown } | null)?.courseReferenceNumber;
      throw new BannerShapeError(
        `searchResults data[${i}] (CRN ${typeof crn === "string" ? crn : "?"}): ${formatZodIssue(r.error)}`
      );
    }
  });
  return { ...(json as SearchResultsResponse), data: rows as CourseSection[] };
}

// A null description passes through as before (the stored columns are
// nullable): one odd menu entry must not fail a whole term's subject enumeration.
const codeListSchema = z.array(z.object({ code: z.string(), description: z.string().nullable() }));

/** Checks a Banner `{code, description}` autocomplete list (terms, subjects, get_* menus). */
export function checkCodeList(json: unknown, label: string): AutocompleteItem[] {
  const r = codeListSchema.safeParse(json);
  if (!r.success) throw new BannerShapeError(`${label}: ${formatZodIssue(r.error)}`);
  // AutocompleteItem.description is typed string, but Banner's null was always
  // passed through untouched; keep that rather than invent a value.
  return r.data as AutocompleteItem[];
}
