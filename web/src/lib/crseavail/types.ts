// Row shapes for UH's public Class Availability ("crseavail") JSON API, inferred
// from the runtime schemas in ./schemas.ts (one source of truth). crseavail omits
// null-valued fields, so every `| null` field is optional (absent = null).
import type { z } from "zod";
import type {
  caCourseDescRows,
  caCourseRows,
  caCrossListRows,
  caGradingRows,
  caSubjectRows,
} from "./schemas";

export type CaSubjectRow = z.infer<typeof caSubjectRows>[number];
export type CaCourseRow = z.infer<typeof caCourseRows>[number];
export type CaCourseDescRow = z.infer<typeof caCourseDescRows>[number];
export type CaGradingRow = z.infer<typeof caGradingRows>[number];
export type CaCrossListRow = z.infer<typeof caCrossListRows>[number];

/** One (term, campus, subject) fetch unit. */
export interface CaUnit {
  term: string;
  campusCode: string;
  subject: string;
}
