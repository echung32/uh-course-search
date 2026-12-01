// Row schemas for UH's public Class Availability ("crseavail") JSON API — the
// single source for both the runtime check and the Ca*Row types (./types.ts).
// crseavail omits null-valued fields, so every nullable field is `.nullish()`
// (absent = null). Only the fields we consume are declared; the rest are
// stripped (rows are mapped by ./map.ts, never stored raw).
import { z } from "zod";

const nstr = z.string().nullish();
const nnum = z.number().nullish();

export const caSubjectRows = z.array(
  z.object({
    stvtermCode: z.string(),
    stvtermDesc: z.string(),
    ssbsectCampCode: z.string(),
    stvsubjCode: z.string(),
    stvsubjDesc: z.string(),
    countStvtermCode: z.number(),
  })
);

export const caCrossListRows = z.array(
  z.object({
    ssbsectCrn: z.string(),
    ssbsectCampCode: z.string(),
    ssrxlstXlstGroup: z.string(),
  })
);

export const caCourseRows = z.array(
  z.object({
    ssbsectCrn1: z.string(),
    crseNumb: z.string(),
    subjCode: z.string(),
    collCode: nstr,
    deptCode: nstr,
    creditHrLow: nnum,
    creditHrHigh: nnum, // absent in real responses when the course has no credit range
    lecHrLow: nnum,
    labHrLow: nnum,
    othHrLow: nnum,
    contHrLow: nnum,
    billHrLow: nnum,
    repeatLimit: nnum,
    maxRptUnits: nnum,
  })
);

export const caCourseDescRows = z.array(
  z.object({
    ssbsectCrn1: z.string(),
    textNarrative: nstr,
  })
);

export const caGradingRows = z.array(
  z.object({
    ssbsectCrn1: z.string(),
    gmodCode: z.string(),
    desc: z.string(),
  })
);
