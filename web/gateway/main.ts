// Entry point for the home SQL gateway (`yarn gateway`). Config from env:
//   GATEWAY_SECRET           (required) bearer secret the Worker sends
//   SEARCH_D1_LOCAL_FILE     path to search.sqlite    (default .data/search.sqlite)
//   ANALYTICS_D1_LOCAL_FILE  path to analytics.sqlite (default .data/analytics.sqlite)
//   GATEWAY_PORT             (default 8787)
//   GATEWAY_HOST             (default 127.0.0.1; 0.0.0.0 inside Docker)
import { existsSync } from "node:fs";
import { createGatewayServer } from "./server";
import { dbFilePath } from "../src/lib/db/client";

function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is required`);
  return v;
}

const secret = required("GATEWAY_SECRET");
const files = { search: dbFilePath("search"), analytics: dbFilePath("analytics") };
// Opening a missing path would silently create an empty database and serve
// "no such table" errors, so refuse to start instead.
for (const [name, path] of Object.entries(files)) {
  if (!existsSync(path)) throw new Error(`${name} database not found at ${path} (run \`yarn db:init\` locally)`);
}
const port = Number(process.env.GATEWAY_PORT ?? 8787);
const host = process.env.GATEWAY_HOST ?? "127.0.0.1";

const server = createGatewayServer({ secret, files, log: (l) => console.log(l) });
server.listen(port, host, () => console.log(`[gateway] listening on http://${host}:${port}`));

for (const sig of ["SIGINT", "SIGTERM"] as const) {
  process.on(sig, () => server.close(() => process.exit(0)));
}
