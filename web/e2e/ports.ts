// Ports for the e2e stack (mock SIS, SQL gateway, app). Each is overridable by env
// so two checkouts (e.g. git worktrees) can run `yarn test` at the same time
// without sharing or fighting over each other's servers. playwright.config.ts
// and every spec read them from here; specs run in workers that inherit the env.

const port = (name: string, fallback: number): number => Number(process.env[name] ?? fallback);

export const APP_PORT = port("E2E_APP_PORT", 4321);
export const MOCK_SIS_PORT = port("E2E_MOCK_SIS_PORT", 9999);
export const GATEWAY_PORT = port("E2E_GATEWAY_PORT", 8788);
export const GATEWAY_COUNTER_PORT = port("E2E_GATEWAY_COUNTER_PORT", 8789);

/** The mock SIS origin (also serves its control routes and /crseavail/api). */
export const MOCK_ORIGIN = process.env.E2E_MOCK_ORIGIN ?? `http://127.0.0.1:${MOCK_SIS_PORT}`;
export const GATEWAY_COUNTER_ORIGIN = `http://127.0.0.1:${GATEWAY_COUNTER_PORT}`;
