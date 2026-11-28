/** Injectable fetch, so provider clients (Meta, Dodo, Resend, Supabase Admin) can be exercised against recorded
 * official response shapes in tests. Production always uses the global fetch. */
export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;
export const HTTP_FETCH = Symbol("HTTP_FETCH");

export class TimeoutError extends Error {
  constructor(public readonly afterMs: number) {
    super(`timed out after ${afterMs} ms`);
  }
}

/** fetch with a hard timeout. Distinguishes "timed out" (outcome unknown) from network errors before sending. */
export async function fetchWithTimeout(fetchFn: FetchLike, url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchFn(url, { ...init, signal: controller.signal });
  } catch (e) {
    if (controller.signal.aborted) throw new TimeoutError(timeoutMs);
    throw e;
  } finally {
    clearTimeout(timer);
  }
}
