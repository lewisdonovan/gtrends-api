import { errorFromResponse, NetworkError } from "./errors.js";

export interface HttpRequestOptions {
  url: string;
  body: unknown;
  headers: Record<string, string>;
  fetchImpl: typeof fetch;
  maxRetries: number;
  retryBaseDelayMs: number;
  minIntervalMs: number;
  sleep: (ms: number) => Promise<void>;
  lastRequestAt: { value: number };
}

function retryAfterMs(header: string | null): number | undefined {
  if (!header) return undefined;
  const seconds = Number(header);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
  const date = Date.parse(header);
  return Number.isNaN(date) ? undefined : Math.max(0, date - Date.now());
}

export async function postJson<T>(options: HttpRequestOptions): Promise<T> {
  const { sleep } = options;
  let attempt = 0;
  for (;;) {
    if (options.minIntervalMs > 0 && options.lastRequestAt.value > 0) {
      const wait = options.lastRequestAt.value + options.minIntervalMs - Date.now();
      if (wait > 0) await sleep(wait);
    }
    options.lastRequestAt.value = Date.now();
    let response: Response;
    try {
      response = await options.fetchImpl(options.url, {
        method: "POST",
        headers: { "content-type": "application/json", ...options.headers },
        body: JSON.stringify(options.body),
      });
    } catch (cause) {
      if (attempt < options.maxRetries) {
        attempt += 1;
        await sleep(options.retryBaseDelayMs * 2 ** (attempt - 1));
        continue;
      }
      throw new NetworkError(
        `Request to ${options.url} failed: ${cause instanceof Error ? cause.message : String(cause)}`,
        cause,
      );
    }
    if (response.ok) {
      const text = await response.text();
      try {
        return JSON.parse(text) as T;
      } catch (cause) {
        const { ParseError } = await import("./errors.js");
        throw new ParseError(`Invalid JSON response from ${options.url}`, cause);
      }
    }
    const text = await response.text();
    const error = errorFromResponse(response.status, text);
    const retryable = error.retryable || response.status === 429;
    if (retryable && attempt < options.maxRetries) {
      attempt += 1;
      await sleep(
        retryAfterMs(response.headers.get("retry-after")) ??
          options.retryBaseDelayMs * 2 ** (attempt - 1),
      );
      continue;
    }
    throw error;
  }
}
