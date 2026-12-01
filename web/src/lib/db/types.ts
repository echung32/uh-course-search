/**
 * Neutral DB surface shared by the Worker read path (the SQL gateway client,
 * see `binding.ts` / `gatewayClient.ts`) and the Node side (`node:sqlite`, see
 * `client.ts`). This module imports nothing so it can be pulled into the Worker
 * bundle without dragging in `node:sqlite`.
 */
export interface SqlResult<T = Record<string, unknown>> {
  results: T[];
  success: boolean;
  meta: Record<string, unknown>;
}

export interface SqlStatement {
  bind(...values: unknown[]): SqlStatement;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<SqlResult<T>>;
  run(): Promise<SqlResult>;
}

export interface SqlDb {
  prepare(query: string): SqlStatement;
  /** Runs the statements; atomic where the backend supports it. */
  batch(statements: SqlStatement[]): Promise<SqlResult[]>;
}
