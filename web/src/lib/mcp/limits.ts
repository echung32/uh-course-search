/**
 * MCP-specific result caps — tighter than the web UI's MAX_PAGE_SIZE (250 in
 * lib/pageSize.ts) to keep agent payloads small and block term-exfiltration via
 * deep pagination. Pure module.
 */
export const MCP_DEFAULT_PAGE_SIZE = 20;
export const MCP_MAX_PAGE_SIZE = 50;
export const MCP_MAX_PAGE_OFFSET = 200;

/** Thrown for invalid tool arguments; the dispatcher maps it to JSON-RPC -32602. */
export class McpInvalidInput extends Error {}

export interface McpPageInput {
  pageOffset: number;
  pageMaxSize: number;
}

/**
 * Apply defaults and clamp a search tool's (already type-checked) pagination.
 * `pageMaxSize`: absent or < 1 → MCP_DEFAULT_PAGE_SIZE, > MCP_MAX_PAGE_SIZE →
 * MCP_MAX_PAGE_SIZE. `pageOffset`: absent → 0; its range (0..MCP_MAX_PAGE_OFFSET)
 * is enforced by the search_sections schema (mcp/schemas.ts), not here.
 */
export function clampMcpPage(offset: number | undefined, size: number | undefined): McpPageInput {
  let pageMaxSize = size ?? MCP_DEFAULT_PAGE_SIZE;
  if (pageMaxSize < 1) pageMaxSize = MCP_DEFAULT_PAGE_SIZE;
  if (pageMaxSize > MCP_MAX_PAGE_SIZE) pageMaxSize = MCP_MAX_PAGE_SIZE;
  return { pageOffset: offset ?? 0, pageMaxSize };
}
