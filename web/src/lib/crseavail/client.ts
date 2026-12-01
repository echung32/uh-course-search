// Validated client for UH's public Class Availability JSON API. Plain fetch, no
// session handshake. Every response is shape-checked before being returned so a
// changed/blocked API surfaces as a CrseavailError the caller can fall back on.
import type { z } from "zod";
import { formatZodIssue } from "@/lib/validation";
import {
  caCourseDescRows,
  caCourseRows,
  caCrossListRows,
  caGradingRows,
  caSubjectRows,
} from "./schemas";
import type {
  CaCourseDescRow,
  CaCourseRow,
  CaCrossListRow,
  CaGradingRow,
  CaSubjectRow,
  CaUnit,
} from "./types";

const DEFAULT_BASE = "https://www.sis.hawaii.edu:9350/crseavail/api";
// Duplicated from sis/client.ts on purpose: that module reads SIS_BASE_URL at load.
const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36";
const TIMEOUT_MS = 20_000;
const MAX_RETRIES = 2;

let retryDelayMs = 1000;
/** Test hook: base backoff delay (doubles per retry). */
export function __setRetryDelayMs(ms: number): void {
  retryDelayMs = ms;
}

export function crseavailEnabled(): boolean {
  return process.env.CRSEAVAIL === "1";
}

const DEFAULT_DELAY_MS = 250;

/**
 * Pause between crseavail units (ms), from CRSEAVAIL_DELAY_MS (integer >= 0;
 * anything else = 250). Read at call time so tests and ops can change it.
 */
export function crseavailDelayMs(): number {
  const raw = process.env.CRSEAVAIL_DELAY_MS;
  const n = raw === undefined || raw.trim() === "" ? NaN : Number(raw);
  return Number.isInteger(n) && n >= 0 ? n : DEFAULT_DELAY_MS;
}

export class CrseavailError extends Error {
  reason: "http" | "not-json" | "shape" | "network";
  status?: number;
  constructor(reason: CrseavailError["reason"], message: string, status?: number) {
    super(message);
    this.name = "CrseavailError";
    this.reason = reason;
    this.status = status;
  }
}

/** Checks a response body against its row schema; a mismatch is CrseavailError("shape"). */
function parseRows<T>(path: string, schema: z.ZodType<T[]>, body: unknown): T[] {
  const r = schema.safeParse(body);
  if (!r.success) throw new CrseavailError("shape", `${path}: ${formatZodIssue(r.error)}`);
  return r.data;
}

async function once(url: string): Promise<Response> {
  return fetch(url, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: {
      "X-Recaptcha-Token": "undefined",
      "User-Agent": USER_AGENT,
      Accept: "application/json",
    },
  });
}

async function getJson(path: string, params?: Record<string, string>): Promise<unknown> {
  const base = (process.env.CRSEAVAIL_BASE_URL ?? DEFAULT_BASE).replace(/\/+$/, "");
  const qs = params ? "?" + new URLSearchParams(params).toString() : "";
  const url = `${base}${path}${qs}`;

  let res: Response | undefined;
  for (let attempt = 0; ; attempt++) {
    let retryable = false;
    let failure: CrseavailError;
    try {
      res = await once(url);
      if (res.status < 500) break;
      failure = new CrseavailError("http", `${path}: HTTP ${res.status}`, res.status);
      retryable = true;
    } catch (e) {
      failure = new CrseavailError("network", `${path}: ${(e as Error).message}`);
      retryable = true;
    }
    if (!retryable || attempt >= MAX_RETRIES) throw failure;
    await new Promise((r) => setTimeout(r, retryDelayMs * 2 ** attempt));
  }

  if (!res.ok) throw new CrseavailError("http", `${path}: HTTP ${res.status}`, res.status);
  if (!(res.headers.get("content-type") ?? "").includes("json")) {
    throw new CrseavailError("not-json", `${path}: non-JSON content-type`);
  }
  try {
    return JSON.parse(await res.text());
  } catch {
    throw new CrseavailError("not-json", `${path}: body is not valid JSON`);
  }
}

const unitParams = (u: CaUnit) => ({
  termCode: u.term,
  subjectCode: u.subject,
  campusCode: u.campusCode,
});

export async function caSubjects(): Promise<CaSubjectRow[]> {
  return parseRows("/subjects", caSubjectRows, await getJson("/subjects"));
}

export async function caCrossList(term: string): Promise<CaCrossListRow[]> {
  return parseRows("/crosslist", caCrossListRows, await getJson("/crosslist", { termCode: term }));
}

export async function caCourses(u: CaUnit): Promise<CaCourseRow[]> {
  return parseRows("/courses", caCourseRows, await getJson("/courses", unitParams(u)));
}

export async function caCourseDesc(u: CaUnit): Promise<CaCourseDescRow[]> {
  return parseRows("/course-desc", caCourseDescRows, await getJson("/course-desc", unitParams(u)));
}

export async function caCourseGrading(u: CaUnit): Promise<CaGradingRow[]> {
  return parseRows("/course-grading", caGradingRows, await getJson("/course-grading", unitParams(u)));
}
