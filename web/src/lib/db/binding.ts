/**
 * Worker-side DB access — the read path's only DB entry point.
 *
 * Both databases are SQLite files behind the home SQL gateway (`gatewayDb`,
 * over Cloudflare Tunnel + Access; see
 * docs/superpowers/specs/2026-11-24-home-backend-design.md). The Worker has no
 * database bindings, so `DB_GATEWAY_URL` (+ `DB_GATEWAY_SECRET`, and the Access
 * service token in production) must be set — locally via `.dev.vars` pointing
 * at `yarn dev:gateway`.
 *
 * `import { env }` from `cloudflare:workers` gives global access to bindings and
 * vars/secrets (works in `astro dev`, `wrangler dev`, and the deployed Worker).
 * Safe to read at module top-level — no I/O happens until a statement runs
 * inside a request.
 *
 * Node ingestion uses a different entry point (`client.ts`'s `getDb`) so that the
 * `node:sqlite` backend never reaches the Worker bundle.
 */
import { env } from "cloudflare:workers";
import type { SqlDb } from "./types";
import { gatewayDb } from "./gatewayClient";
import type { RateLimiter } from "@/lib/mcp/gate";

type GatewayDb = "search" | "analytics";
const gateways = new Map<GatewayDb, SqlDb>();

/** The gateway-backed client for `db`. Throws when DB_GATEWAY_URL is unset. */
function gatewayFor(db: GatewayDb): SqlDb {
  const e = env as Record<string, unknown>;
  const url = e.DB_GATEWAY_URL;
  if (typeof url !== "string" || url === "") {
    throw new Error(
      "DB_GATEWAY_URL is not set: the Worker reads its databases through the SQL gateway " +
        "(locally: run `yarn dev:gateway` and copy .dev.vars.example to .dev.vars)"
    );
  }
  let client = gateways.get(db);
  if (!client) {
    client = gatewayDb({
      url,
      db,
      secret: String(e.DB_GATEWAY_SECRET ?? ""),
      accessClientId: e.CF_ACCESS_CLIENT_ID as string | undefined,
      accessClientSecret: e.CF_ACCESS_CLIENT_SECRET as string | undefined,
    });
    gateways.set(db, client);
  }
  return client;
}

/** The search database. */
export function getDb(): SqlDb {
  return gatewayFor("search");
}

/** The analytics rollup database. Read path only. */
export function getAnalyticsDb(): SqlDb {
  return gatewayFor("analytics");
}

/**
 * The MCP rate-limit binding (Cloudflare native `ratelimit`). Returns null when
 * the binding isn't present (e.g. a local runtime without ratelimit support) —
 * checkRateLimit() then fails open. Read path / MCP only.
 */
export function getRateLimiter(): RateLimiter | null {
  const rl = (env as { MCP_RATE_LIMITER?: unknown }).MCP_RATE_LIMITER;
  return rl ? (rl as RateLimiter) : null;
}
