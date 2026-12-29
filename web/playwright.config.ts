import { defineConfig, devices } from "@playwright/test";
import { APP_PORT, GATEWAY_COUNTER_PORT, GATEWAY_PORT, MOCK_SIS_PORT } from "./e2e/ports";

/**
 * Playwright config for the UH course-search web app.
 *
 * Read-path tests run the full Astro SSR stack against seeded SQLite files
 * served through the SQL gateway (see e2e/global-setup.ts, e2e/db-files.ts) — searches are served from the database, not SIS.
 * The ingestion test (e2e/ingest.spec.ts) drives the Banner-facing sync against
 * the local mock SIS server (e2e/mock-sis-server.mjs), which the app reaches via
 * SIS_BASE_URL. Nothing here touches the live UH host.
 */
// Ports (e2e/ports.ts) are env-overridable so a run doesn't collide with a dev
// server or with another checkout's e2e run.
const SIS_BASE_URL = `http://127.0.0.1:${MOCK_SIS_PORT}/StudentRegistrationSsb`;
const ADMIN_SECRET = "e2e-admin-secret";
// wrangler dev's local state (the SESSION KV namespace) for e2e, kept apart from
// the default `.wrangler/state` a dev server uses.
const E2E_PERSIST = ".wrangler-e2e";
// The Worker reaches the DB through the home SQL gateway (production's path),
// run here over the e2e files by e2e/gateway-server.ts.
const GATEWAY_SECRET = "e2e-gateway-secret";

export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.spec.ts",
  // Single worker: the app is served by one `wrangler dev` (miniflare) instance,
  // which throttles under many concurrent page loads and races island hydration
  // against the test's first click. Serial execution keeps it deterministic (the
  // old standalone-node server tolerated full parallelism; miniflare does not).
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: "html",
  globalSetup: "./e2e/global-setup.ts",
  use: {
    baseURL: `http://127.0.0.1:${APP_PORT}`,
    trace: "on-first-retry",
  },

  projects: [
    // The ingestion spec mutates shared DB state, so it runs on chromium only;
    // the read-path specs run on every browser.
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    {
      name: "firefox",
      use: { ...devices["Desktop Firefox"] },
      testIgnore: ["**/ingest.spec.ts", "**/mcp.spec.ts", "**/mcp-units.spec.ts", "**/schedule-units.spec.ts", "**/map-links-units.spec.ts", "**/gateway-units.spec.ts", "**/gateway-down.spec.ts", "**/fragments-units.spec.ts", "**/crseavail-units.spec.ts", "**/course-facts.spec.ts", "**/sis-schemas-units.spec.ts", "**/a11y-helpers.spec.ts", "**/axe.spec.ts"],
    },
    {
      name: "webkit",
      use: { ...devices["Desktop Safari"] },
      testIgnore: ["**/ingest.spec.ts", "**/mcp.spec.ts", "**/mcp-units.spec.ts", "**/schedule-units.spec.ts", "**/map-links-units.spec.ts", "**/gateway-units.spec.ts", "**/gateway-down.spec.ts", "**/fragments-units.spec.ts", "**/crseavail-units.spec.ts", "**/course-facts.spec.ts", "**/sis-schemas-units.spec.ts", "**/a11y-helpers.spec.ts", "**/axe.spec.ts"],
    },
  ],

  /* Start the mock SIS server and the Astro app before running tests. */
  webServer: [
    {
      command: `node e2e/mock-sis-server.mjs`,
      url: `http://127.0.0.1:${MOCK_SIS_PORT}/StudentRegistrationSsb/health`,
      reuseExistingServer: !process.env.CI,
      env: { MOCK_SIS_PORT: String(MOCK_SIS_PORT) },
      stdout: "pipe",
    },
    {
      command: `yarn tsx e2e/gateway-server.ts`,
      url: `http://127.0.0.1:${GATEWAY_PORT}/healthz`,
      reuseExistingServer: !process.env.CI,
      env: {
        GATEWAY_PORT: String(GATEWAY_PORT),
        GATEWAY_COUNTER_PORT: String(GATEWAY_COUNTER_PORT),
        GATEWAY_SECRET,
      },
      stdout: "pipe",
    },
    {
      // Run the built Worker under wrangler dev — the same
      // artifact that deploys. Config reaches the Worker via `--var` (wrangler
      // populates process.env from vars); Playwright's `env:` would only set the
      // parent process and never reach the worker runtime. Vars:
      //   SIS_BASE_URL      → the mock SIS, never the live UH host.
      //   DYNAMIC_SYNC=1    → ingestion spec exercises the page cache (term 202740).
      //   COURSE_TEXT_LAZY=0→ seeded course rows have NULL descriptions; keep the
      //                       course panel off the SIS.
      //   INGEST_ON_WORKER=1→ enable the admin ingestion routes for the ingest
      //                       spec (tiny mock catalog — no real CPU pressure;
      //                       production leaves this unset, so those routes 501).
      //   EDGE_CACHE=0      → the ingestion specs mutate the DB mid-run; reads must
      //                       observe fresh data, not a cached response.
      //   CRSEAVAIL=1       → ingestion uses the mock's /crseavail/api routes.
      //   CRSEAVAIL_DELAY_MS=0 → no pause between crseavail units in tests.
      command:
        `yarn build && yarn wrangler dev --ip 127.0.0.1 --port ${APP_PORT}` +
        ` --persist-to ${E2E_PERSIST}` +
        ` --var SIS_BASE_URL:${SIS_BASE_URL}` +
        ` --var DYNAMIC_SYNC:1 --var COURSE_TEXT_LAZY:0 --var LOG_SOURCE:0` +
        ` --var INGEST_ON_WORKER:1 --var ADMIN_SECRET:${ADMIN_SECRET}` +
        ` --var EDGE_CACHE:0` +
        ` --var CRSEAVAIL:1 --var CRSEAVAIL_BASE_URL:http://127.0.0.1:${MOCK_SIS_PORT}/crseavail/api` +
        ` --var CRSEAVAIL_DELAY_MS:0` +
        ` --var DB_GATEWAY_URL:http://127.0.0.1:${GATEWAY_PORT}` +
        ` --var DB_GATEWAY_SECRET:${GATEWAY_SECRET}`,
      url: `http://127.0.0.1:${APP_PORT}`,
      reuseExistingServer: !process.env.CI,
      stdout: "pipe",
      timeout: 180_000,
    },
  ],
});
