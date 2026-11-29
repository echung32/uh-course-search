// src/worker.ts — custom Worker entrypoint (replaces the adapter's default
// server entry). Re-exports the adapter's request handler as `fetch` (byte-
// equivalent to @astrojs/cloudflare/entrypoints/server, which is just
// { fetch: handle }), kept as its own module so further exports (Durable
// Objects, Workflows, …) have somewhere to live.
import { handle } from "@astrojs/cloudflare/handler";

export default {
  async fetch(request: Request, env: unknown, ctx: ExecutionContext): Promise<Response> {
    return handle(request, env as never, ctx) as unknown as Response;
  },
};
