/**
 * Wall-clock budgets for live Banner work done on a user request. Each Banner
 * call already has its own timeout (`sisFetch`), but a request can chain several
 * calls (handshake + fetches), so the read routes bound the whole job too.
 *
 * Two budgets, both read at call time:
 *   - `LAZY_FETCH_DEADLINE_MS` (default 8 s): the section/course detail panel.
 *     On expiry the route serves whatever is stored.
 *   - `SEARCH_FETCH_DEADLINE_MS` (default 20 s): page-cache fills, the dynamic
 *     CRN lookup and the dynamic subject menu. These have nothing useful to
 *     serve without Banner (unless a stale page-cache window exists), so expiry
 *     surfaces as an error the UI shows instead of an endless spinner.
 * Both sit under the browser's own patience, and the abandoned work is left to
 * finish or be cancelled with the request.
 */

export class DeadlineExceeded extends Error {
  constructor(label: string, ms: number) {
    super(`${label}: live Banner fetch exceeded ${ms} ms`);
    this.name = "DeadlineExceeded";
  }
}

function envMs(name: string, fallback: number): number {
  const configured = Number(process.env[name]);
  return configured > 0 ? configured : fallback;
}

export const lazyDeadlineMs = () => envMs("LAZY_FETCH_DEADLINE_MS", 8_000);
export const searchDeadlineMs = () => envMs("SEARCH_FETCH_DEADLINE_MS", 20_000);

/**
 * Resolves or rejects with `work`, or rejects with `DeadlineExceeded` once `ms`
 * passes. A late rejection of the abandoned work is swallowed so it can't
 * surface as an unhandled rejection.
 */
export async function withDeadline<T>(work: Promise<T>, ms: number, label: string): Promise<T> {
  work.catch(() => {});
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new DeadlineExceeded(label, ms)), ms);
  });
  try {
    return await Promise.race([work, deadline]);
  } finally {
    clearTimeout(timer);
  }
}

/** The detail panel's budget: on expiry, log and resolve null (serve stored data). */
export async function withLazyDeadline<T>(work: Promise<T>, label: string): Promise<T | null> {
  try {
    return await withDeadline(work, lazyDeadlineMs(), label);
  } catch (err) {
    if (!(err instanceof DeadlineExceeded)) throw err;
    console.warn(`${err.message} — serving stored data`);
    return null;
  }
}
