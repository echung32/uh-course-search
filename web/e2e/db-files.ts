// The e2e suite's throwaway SQLite databases. global-setup.ts migrates and seeds
// them, e2e/gateway-server.ts serves them to the Worker, and the Node-side specs
// open them directly. Kept apart from `.data/` (what `yarn dev:gateway` serves)
// so a test run never clobbers a developer's local data.
import { join } from "node:path";

export const E2E_DATA_DIR = join(process.cwd(), ".e2e-data");

export const E2E_DB = {
  search: join(E2E_DATA_DIR, "search.sqlite"),
  analytics: join(E2E_DATA_DIR, "analytics.sqlite"),
} as const;
