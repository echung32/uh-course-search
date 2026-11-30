/**
 * MCP tool registry (search-only). Each tool maps to the shared lib/api service
 * layer; handlers return raw JSON as text content. Each tool is built with
 * `defineTool` from its Zod schema (./schemas.ts), which supplies both the
 * advertised inputSchema and the argument parsing: bad arguments throw
 * McpInvalidInput (the dispatcher maps it to -32602); any other throw becomes
 * an isError tool result so the agent can recover.
 */
import { runCrnLookup, runSearch } from "@/lib/api/search";
import { runCourseCatalog } from "@/lib/api/course";
import { runSectionDetail } from "@/lib/api/section";
import { runFilterOptions } from "@/lib/api/filters";
import { fetchInstructor, fetchTerms } from "@/lib/search";
import { fetchPrereqGraph } from "@/lib/prereqs";
import { clampMcpPage, MCP_MAX_PAGE_SIZE } from "./limits";
import {
  defineTool,
  getCourseArgs,
  getInstructorArgs,
  getPrereqGraphArgs,
  getSectionArgs,
  listFiltersArgs,
  listTermsArgs,
  PREREQ_DEPTH,
  searchSectionsArgs,
} from "./schemas";
import type { McpTool, McpToolResult } from "./types";
import type { SearchParams } from "@/lib/sis/types";

export const SERVER_INFO = { name: "uh-course-search", version: "1.0.0" };

export const SERVER_INSTRUCTIONS =
  "Read-only access to University of Hawaii course data (Banner SSB9). " +
  "Term codes are 6-digit Banner codes (e.g. 202710); do not construct them by " +
  "hand — call list_terms to get valid codes with human-readable descriptions. " +
  "Campus, college, and department filters use the full DESCRIPTION string (e.g. " +
  "\"University of Hawaii at Manoa\"); get valid values from list_filters. " +
  `search_sections returns at most ${MCP_MAX_PAGE_SIZE} sections per call — narrow ` +
  "with subject/courseNumber/campus rather than paging deeply (pageOffset is " +
  "capped). Subject is optional; omit it to search all subjects in a term.";

const MAX_ATTRIBUTES = 20;

function textResult(value: unknown): McpToolResult {
  return { content: [{ type: "text", text: JSON.stringify(value) }] };
}
function errorResult(message: string): McpToolResult {
  return { content: [{ type: "text", text: message }], isError: true };
}

export const TOOLS: McpTool[] = [
  defineTool({
    name: "list_terms",
    description:
      "List available UH terms (code + description + whether fully backfilled). Call this first to get valid term codes.",
    schema: listTermsArgs,
    run: async () => textResult(await fetchTerms()),
  }),
  defineTool({
    name: "list_filters",
    description:
      "List valid values for a filter menu within a term (subject, campus, college, department, attribute, etc.). Use the returned descriptions as filter values for search_sections.",
    schema: listFiltersArgs,
    run: async ({ term, kind, campus }) => {
      const options = await runFilterOptions(term, kind, campus);
      return textResult({ kind, options });
    },
  }),
  defineTool({
    name: "search_sections",
    description:
      `Search course sections in a term. Subject is optional (omit to search all subjects). Returns at most ${MCP_MAX_PAGE_SIZE} sections per call; narrow with filters rather than paging deeply. Pass a crn to look up one specific section. campus/college/department use full DESCRIPTION strings (see list_filters).`,
    schema: searchSectionsArgs,
    run: async (args) => {
      if (args.crn) {
        const section = await runCrnLookup(args.term, args.crn);
        return textResult({
          totalCount: section ? 1 : 0,
          returnedCount: section ? 1 : 0,
          sections: section ? [section] : [],
        });
      }

      const { pageOffset, pageMaxSize } = clampMcpPage(args.pageOffset, args.pageMaxSize);
      const attributes = (args.attribute ?? [])
        .map((a) => a.trim().toUpperCase())
        .filter(Boolean)
        .slice(0, MAX_ATTRIBUTES);

      const params: SearchParams = {
        term: args.term,
        subject: (args.subject ?? "").toUpperCase(),
        courseNumber: args.courseNumber,
        campus: args.campus,
        college: args.college,
        department: args.department,
        openOnly: args.openOnly === true,
        attributes,
        pageOffset,
        pageMaxSize,
        sortColumn: args.sortColumn ?? "subjectDescription",
        sortDirection: args.sortDirection ?? "asc",
      };

      const res = await runSearch(params);
      const returnedCount = res.data.length;
      const more = res.totalCount > params.pageOffset + returnedCount;
      return textResult({
        totalCount: res.totalCount,
        returnedCount,
        pageOffset: params.pageOffset,
        pageMaxSize: params.pageMaxSize,
        sections: res.data,
        ...(more
          ? {
              hint:
                `Showing ${returnedCount} of ${res.totalCount} sections. Refine your ` +
                `filters (subject, courseNumber, campus) to narrow the results.`,
            }
          : {}),
      });
    },
  }),
  defineTool({
    name: "get_course",
    description:
      "Catalog facts for one course at one campus (college, department, grading modes, credits, description/prereqs if available). Campus is required — the same course at another campus is a different entry.",
    schema: getCourseArgs,
    run: async ({ term, campus, subject, courseNumber }) => {
      const catalog = await runCourseCatalog(term, campus, subject, courseNumber);
      if (!catalog) return errorResult("course not found");
      return textResult(catalog);
    },
  }),
  defineTool({
    name: "get_section",
    description:
      "Per-section detail for one CRN: restrictions, fees, cross-listed/linked CRNs, syllabus text.",
    schema: getSectionArgs,
    run: async ({ term, crn }) => {
      const detail = await runSectionDetail(term, crn);
      if (!detail) return errorResult("section detail not found");
      return textResult(detail);
    },
  }),
  defineTool({
    name: "get_instructor",
    description:
      "Instructor contact-card facts (title, department, email) by Banner ID. Banner IDs appear in section faculty data from search_sections.",
    schema: getInstructorArgs,
    run: async ({ bannerId }) => {
      const instructor = await fetchInstructor(bannerId);
      if (!instructor) return errorResult("instructor not found");
      return textResult(instructor);
    },
  }),
  defineTool({
    name: "get_prereq_graph",
    description:
      "Prerequisite graph around one course (term defaults to current). direction=prereqs walks what it requires; unlocks walks what it leads to; both. Returns nodes, edges (with grade/concurrency + group/alt for OR-alternatives), roots, and the focused course's AST. Edges sharing course+group but differing alt are substitutable alternatives.",
    schema: getPrereqGraphArgs,
    run: async ({ course, campus, direction, depth, term }) => {
      const clamped = Math.max(PREREQ_DEPTH.min, Math.min(depth ?? PREREQ_DEPTH.default, PREREQ_DEPTH.max));
      const graph = await fetchPrereqGraph({
        term,
        campus,
        course,
        direction: direction ?? "prereqs",
        depth: clamped,
      });
      return textResult(graph);
    },
  }),
];
