// Shared HTTP utilities for the mobile app (React Native)
// Provides a fetch wrapper with timeout + abort support and retries.

export type HttpError = Error & {
  status?: number;
  isTimeout?: boolean;
};

const DEFAULT_TIMEOUT_MS = 15000;

/** Delays before retries: 500ms, then 1s. */
const RETRY_DELAYS_MS = [500, 1000];

type TimeoutRequestInit = RequestInit & {
  timeoutMs?: number;
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Wraps the native fetch with a timeout using AbortController.
 * On timeout, aborts the request and throws an Error with isTimeout = true.
 */
export async function fetchWithTimeout(
  input: RequestInfo | URL,
  init: TimeoutRequestInit = {}
): Promise<Response> {
  const { timeoutMs = DEFAULT_TIMEOUT_MS, ...rest } = init;

  // AbortController is available in React Native fetch
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(input, {
      ...rest,
      signal: controller.signal,
    });
    return response;
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      const error: HttpError = new Error('Request timeout');
      error.isTimeout = true;
      throw error;
    }
    throw err;
  } finally {
    clearTimeout(id);
  }
}

export type FetchWithRetryOptions = {
  /** Delays in ms before each retry. Default [500, 1000] → 1–2 retries. */
  delaysMs?: number[];
};

/**
 * Runs a fetch (e.g. fetchWithTimeout) and retries on timeout/network errors
 * or non-401 HTTP errors. Never retries 401. Improves reliability on weak networks.
 */
export async function fetchWithRetry(
  fn: () => Promise<Response>,
  options: FetchWithRetryOptions = {}
): Promise<Response> {
  const delays = options.delaysMs ?? RETRY_DELAYS_MS;
  let lastErr: unknown;
  let lastRes: Response | null = null;

  for (let attempt = 0; attempt <= delays.length; attempt++) {
    try {
      const res = await fn();
      lastRes = res;
      if (res.status === 401) return res;
      if (res.ok) return res;
      // Non-401 error: retry if we have delays left
      if (attempt < delays.length) {
        await sleep(delays[attempt]);
        continue;
      }
      return res;
    } catch (e) {
      lastErr = e;
      if (attempt < delays.length) {
        await sleep(delays[attempt]);
        continue;
      }
      throw lastErr;
    }
  }
  return lastRes!;
}

