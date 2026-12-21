import { OpenTimestampsClient } from '@otskit/client'
import type { Config } from './types.js'

/** The one place that turns the saved config into a client, so every tool asks the same way. */
export function makeClient(config: Config): OpenTimestampsClient {
  return new OpenTimestampsClient({
    calendars: config.calendars,
    resilience: {
      requestTimeoutMs: config.calendar_timeout_ms,
      attemptTimeoutMs: Math.min(config.calendar_timeout_ms, 5000),
      retries: { enabled: true, maxAttempts: config.retry_max_attempts, backoff: { strategy: 'exponential', initialDelayMs: 500, jitter: 'full' } },
    },
  })
}
