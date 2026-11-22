export interface RetryOptions {
  /** Retries after the first attempt. */
  retries: number
  baseDelayMs: number
  maxDelayMs: number
  shouldRetry: (error: unknown) => boolean
  signal?: AbortSignal
  /** Injected for tests. */
  sleep?: (ms: number) => Promise<void>
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/**
 * Runs `fn`, retrying transient failures with capped exponential backoff and jitter.
 * Retries are bounded: after `retries` extra attempts the last error is thrown.
 */
export async function withRetry<T>(fn: (attempt: number) => Promise<T>, options: RetryOptions): Promise<T> {
  const sleep = options.sleep ?? defaultSleep
  let attempt = 0
  for (;;) {
    try {
      return await fn(attempt)
    } catch (error) {
      if (attempt >= options.retries || !options.shouldRetry(error) || options.signal?.aborted) throw error
      const exponential = Math.min(options.maxDelayMs, options.baseDelayMs * 2 ** attempt)
      const jitter = Math.floor(exponential * 0.25 * Math.random())
      await sleep(exponential + jitter)
      attempt += 1
    }
  }
}
