/**
 * MCP tool argument schemas — the single source for each tool's advertised
 * `inputSchema` (via z.toJSONSchema) and its runtime argument parsing.
 *
 * Strictness (design D2): a wrong JSON type, an unknown argument, a bad enum
 * value, or a missing/empty required string is rejected (McpInvalidInput →
 * JSON-RPC -32602, naming the field). Out-of-range page sizes and depths are
 * NOT rejected — the handlers clamp them — but the advertised schema still
 * states the limits so well-behaved agents stay inside them.
 *
 * Pure module (no DB/Worker imports) so it can be unit-tested under Node.
 */
import { z } from "zod";
import { FILTER_KINDS } from "@/lib/db/queries";
import { formatZodIssue } from "@/lib/validation";
import { McpInvalidInput, MCP_DEFAULT_PAGE_SIZE, MCP_MAX_PAGE_OFFSET, MCP_MAX_PAGE_SIZE } from "./limits";
import type { McpTool, McpToolResult } from "./types";

const REQUIRED = "is required and must be a non-empty string";

/** A required string: trimmed, non-empty. */
const reqString = (description?: string) => {
  const s = z.string({ error: REQUIRED }).trim().min(1, { error: REQUIRED });
  return description ? s.describe(description) : s;
};

/** An optional string: trimmed; empty/whitespace-only means absent. */
const optString = (description?: string) => {
  const s = z
    .string()
    .trim()
    .transform((v) => (v === "" ? undefined : v))
    .optional();
  return description ? s.describe(description) : s;
};

export const listTermsArgs = z.strictObject({});

export const listFiltersArgs = z.strictObject({
  term: reqString("6-digit Banner term code (see list_terms)."),
  kind: z.enum(FILTER_KINDS).describe("Which menu to list."),
  campus: optString("Optional campus DESCRIPTION; scopes college/department."),
});

const PAGE_OFFSET_ERROR =
  `pageOffset exceeds the maximum of ${MCP_MAX_PAGE_OFFSET}. ` +
  `Narrow your search with filters (subject, courseNumber, campus) ` +
  `instead of paging deeper.`;

export const searchSectionsArgs = z.strictObject({
  term: reqString("6-digit Banner term code (required)."),
  subject: optString("Subject code, e.g. ICS (optional)."),
  courseNumber: optString("Catalog course number, e.g. 211."),
  campus: optString("Campus DESCRIPTION."),
  college: optString("College DESCRIPTION."),
  department: optString("Department DESCRIPTION."),
  openOnly: z.boolean().optional().describe("Only sections with open seats."),
  crn: optString("Look up one section by CRN (ignores other filters)."),
  attribute: z
    .array(z.string())
    .optional()
    .describe('Attribute codes a section must ALL carry, e.g. ["WI"]. Max 20.'),
  sortColumn: optString("Sort column (default subjectDescription)."),
  sortDirection: z.enum(["asc", "desc"]).optional().describe("Default asc."),
  pageOffset: z
    .number()
    .int()
    .min(0, { error: "pageOffset must be >= 0" })
    .max(MCP_MAX_PAGE_OFFSET, { error: PAGE_OFFSET_ERROR })
    .optional()
    .describe(`Row offset; max ${MCP_MAX_PAGE_OFFSET} (narrow with filters instead of deep paging).`),
  // Not range-checked: clampMcpPage clamps it. The limits are advertised only.
  pageMaxSize: z
    .number()
    .int()
    .optional()
    .meta({
      minimum: 1,
      maximum: MCP_MAX_PAGE_SIZE,
      description: `Rows per page (default ${MCP_DEFAULT_PAGE_SIZE}, max ${MCP_MAX_PAGE_SIZE}).`,
    }),
});

export const getCourseArgs = z.strictObject({
  term: reqString(),
  campus: reqString("Campus DESCRIPTION."),
  subject: reqString(),
  courseNumber: reqString(),
});

export const getSectionArgs = z.strictObject({
  term: reqString(),
  crn: reqString(),
});

export const getInstructorArgs = z.strictObject({
  bannerId: reqString(),
});

export const PREREQ_DEPTH = { min: 1, max: 8, default: 3 } as const;

export const getPrereqGraphArgs = z.strictObject({
  course: reqString("Course id, e.g. ICS311 (subject + display number)."),
  campus: reqString("Campus DESCRIPTION (e.g. University of Hawaii at Manoa)."),
  direction: z.enum(["prereqs", "unlocks", "both"]).optional().describe("Default prereqs."),
  // Not range-checked: the handler clamps it. The limits are advertised only.
  depth: z
    .number()
    .int()
    .optional()
    .meta({
      minimum: PREREQ_DEPTH.min,
      maximum: PREREQ_DEPTH.max,
      description: `Traversal depth (default ${PREREQ_DEPTH.default}).`,
    }),
  term: optString("6-digit term code; defaults to current."),
});

/**
 * Parses raw tool arguments; any mismatch is McpInvalidInput naming the field.
 * A `null` argument means "absent" (some clients send every property, nulling
 * the unused ones), so null-valued keys are dropped first — a null REQUIRED
 * argument is then reported as missing.
 */
export function parseToolArgs<S extends z.ZodType>(schema: S, raw: unknown): z.output<S> {
  const args =
    raw !== null && typeof raw === "object" && !Array.isArray(raw)
      ? Object.fromEntries(Object.entries(raw).filter(([, v]) => v !== null))
      : raw;
  const r = schema.safeParse(args);
  if (!r.success) throw new McpInvalidInput(formatZodIssue(r.error));
  return r.data;
}

/** The advertised JSON Schema for a tool's arguments (input side, no `$schema`). */
export function toolInputSchema(schema: z.ZodType): Record<string, unknown> {
  const { $schema: _drop, ...rest } = z.toJSONSchema(schema, { io: "input" }) as Record<string, unknown>;
  return rest;
}

/** Builds an McpTool whose inputSchema and argument parsing both come from `schema`. */
export function defineTool<S extends z.ZodType>(def: {
  name: string;
  description: string;
  schema: S;
  run(args: z.output<S>): Promise<McpToolResult>;
}): McpTool {
  return {
    name: def.name,
    description: def.description,
    inputSchema: toolInputSchema(def.schema),
    handler: (raw) => def.run(parseToolArgs(def.schema, raw)),
  };
}
