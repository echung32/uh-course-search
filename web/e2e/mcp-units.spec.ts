import { test, expect } from "@playwright/test";
import { checkRateLimit } from "../src/lib/mcp/gate";
import {
  clampMcpPage,
  McpInvalidInput,
  MCP_DEFAULT_PAGE_SIZE,
  MCP_MAX_PAGE_SIZE,
} from "../src/lib/mcp/limits";
import {
  getCourseArgs,
  getInstructorArgs,
  getPrereqGraphArgs,
  getSectionArgs,
  listFiltersArgs,
  listTermsArgs,
  parseToolArgs,
  searchSectionsArgs,
  toolInputSchema,
} from "../src/lib/mcp/schemas";
import { FILTER_KINDS } from "../src/lib/db/queries";

test("checkRateLimit allows when limiter is absent", async () => {
  expect(await checkRateLimit(null, "ip")).toBe(true);
});

test("checkRateLimit blocks when the limiter denies", async () => {
  const limiter = { limit: async () => ({ success: false }) };
  expect(await checkRateLimit(limiter, "ip")).toBe(false);
});

test("checkRateLimit allows when the limiter permits", async () => {
  const limiter = { limit: async () => ({ success: true }) };
  expect(await checkRateLimit(limiter, "ip")).toBe(true);
});

test("checkRateLimit fails open when the limiter throws", async () => {
  const limiter = {
    limit: async () => {
      throw new Error("binding unavailable");
    },
  };
  expect(await checkRateLimit(limiter, "ip")).toBe(true);
});

test("clampMcpPage caps pageMaxSize at the MCP ceiling", () => {
  expect(clampMcpPage(0, 9999).pageMaxSize).toBe(MCP_MAX_PAGE_SIZE);
});

test("clampMcpPage defaults pageMaxSize when absent", () => {
  expect(clampMcpPage(0, undefined).pageMaxSize).toBe(MCP_DEFAULT_PAGE_SIZE);
});

test("clampMcpPage passes through valid input", () => {
  expect(clampMcpPage(5, 10)).toEqual({ pageOffset: 5, pageMaxSize: 10 });
});

test("clampMcpPage clamps", () => {
  expect(clampMcpPage(undefined, 0)).toEqual({ pageOffset: 0, pageMaxSize: 20 });
  expect(clampMcpPage(0, 9999).pageMaxSize).toBe(50);
  expect(clampMcpPage(0, undefined).pageMaxSize).toBe(20);
});

/** The McpInvalidInput message parseToolArgs throws for `raw`, or null if it parsed. */
function rejection(schema: Parameters<typeof parseToolArgs>[0], raw: unknown): string | null {
  try {
    parseToolArgs(schema, raw);
    return null;
  } catch (e) {
    expect(e).toBeInstanceOf(McpInvalidInput);
    return (e as Error).message;
  }
}

test("search_sections rejects openOnly:\"true\"", () => {
  expect(rejection(searchSectionsArgs, { term: "202710", openOnly: "true" })).toContain("openOnly");
});

test("search_sections rejects attribute as a string", () => {
  expect(rejection(searchSectionsArgs, { term: "202710", attribute: "WI" })).toContain("attribute");
});

test("search_sections rejects pageMaxSize:\"20\"", () => {
  expect(rejection(searchSectionsArgs, { term: "202710", pageMaxSize: "20" })).toContain("pageMaxSize");
});

test("search_sections rejects an unknown key", () => {
  expect(rejection(searchSectionsArgs, { term: "202710", attributes: ["WI"] })).toContain("attributes");
});

test("search_sections rejects pageOffset 201 with the narrow-your-search message", () => {
  expect(rejection(searchSectionsArgs, { term: "202710", pageOffset: 201 })).toContain(
    "pageOffset exceeds the maximum of 200. Narrow your search with filters (subject, courseNumber, campus) instead of paging deeper."
  );
});

test("search_sections rejects pageOffset -1", () => {
  expect(rejection(searchSectionsArgs, { term: "202710", pageOffset: -1 })).toContain("pageOffset");
});

test("search_sections requires a non-empty term", () => {
  expect(rejection(searchSectionsArgs, {})).toContain("term");
  expect(rejection(searchSectionsArgs, { term: "   " })).toContain("term");
});

test("list_filters rejects an unknown kind", () => {
  expect(rejection(listFiltersArgs, { term: "202710", kind: "bogus" })).toContain("kind");
});

test("get_prereq_graph rejects direction:\"sideways\" and depth 3.5", () => {
  const base = { course: "ICS311", campus: "University of Hawaii at Manoa" };
  expect(rejection(getPrereqGraphArgs, { ...base, direction: "sideways" })).toContain("direction");
  expect(rejection(getPrereqGraphArgs, { ...base, depth: 3.5 })).toContain("depth");
});

test("a non-object arguments value is rejected", () => {
  expect(rejection(listTermsArgs, [])).not.toBeNull();
});

test("null optional arguments are absent (as before)", () => {
  const args = parseToolArgs(searchSectionsArgs, {
    term: "202710",
    subject: null,
    openOnly: null,
    attribute: null,
    pageMaxSize: null,
  });
  expect(args.term).toBe("202710");
  expect(args.subject).toBeUndefined();
  expect(args.openOnly).toBeUndefined();
  expect(args.attribute).toBeUndefined();
  expect(args.pageMaxSize).toBeUndefined();
});

test("a null required argument is still rejected", () => {
  expect(rejection(searchSectionsArgs, { term: null })).toContain("term");
});

test("optional empty strings are absent", () => {
  const args = parseToolArgs(searchSectionsArgs, { term: " 202710 ", subject: "  " });
  expect(args.term).toBe("202710");
  expect(args.subject).toBeUndefined();
});

test("generated inputSchemas keep today's contract", () => {
  const required: Array<[Parameters<typeof toolInputSchema>[0], string[]]> = [
    [listTermsArgs, []],
    [listFiltersArgs, ["kind", "term"]],
    [searchSectionsArgs, ["term"]],
    [getCourseArgs, ["campus", "courseNumber", "subject", "term"]],
    [getSectionArgs, ["crn", "term"]],
    [getInstructorArgs, ["bannerId"]],
    [getPrereqGraphArgs, ["campus", "course"]],
  ];
  for (const [schema, req] of required) {
    const js = toolInputSchema(schema) as { type: string; additionalProperties: unknown; required?: string[] };
    expect(js.type).toBe("object");
    expect(js.additionalProperties).toBe(false);
    expect([...(js.required ?? [])].sort()).toEqual(req);
    expect(js).not.toHaveProperty("$schema");
  }
  type Props = Record<string, { maximum?: number; minimum?: number; enum?: string[]; description?: string }>;
  const search = (toolInputSchema(searchSectionsArgs) as { properties: Props }).properties;
  expect(search.pageOffset.maximum).toBe(200);
  expect(search.pageMaxSize.maximum).toBe(50);
  expect(search.sortDirection.enum).toEqual(["asc", "desc"]);
  expect(search.term.description).toBeTruthy();
  const prereq = (toolInputSchema(getPrereqGraphArgs) as { properties: Props }).properties;
  expect(prereq.depth.minimum).toBe(1);
  expect(prereq.depth.maximum).toBe(8);
  const filters = (toolInputSchema(listFiltersArgs) as { properties: Props }).properties;
  expect(filters.kind.enum).toEqual([...FILTER_KINDS]);
});
