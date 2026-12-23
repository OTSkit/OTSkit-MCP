import { readFileSync, existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'
import { z } from 'zod'
import { DEFAULT_CALENDARS } from '@otskit/client'
import type { Config } from './types.js'

// Where a stamp may be sent: the public aggregators the client uses by default, plus the four
// calendars behind them, which 0.10 listed in its README and which still accept submissions.
export const TRUSTED_CALENDAR_HOSTS = new Set([
  ...DEFAULT_CALENDARS.map((u) => new URL(u).hostname),
  'alice.btc.calendar.opentimestamps.org',
  'bob.btc.calendar.opentimestamps.org',
  'finney.calendar.eternitywall.com',
  'btc.calendar.catallaxy.com',
])

/** The saved config.json cannot be used as written. Nothing runs until it is corrected. */
export class ConfigError extends Error {
  override readonly name = 'ConfigError'
}

const httpsAllowlisted = (hosts: Set<string>) =>
  z.string().refine(v => {
    try {
      const u = new URL(v)
      return u.protocol === 'https:' && hosts.has(u.hostname)
    } catch {
      return false
    }
  }, { message: 'URL must be https and in the host allowlist' })

const ConfigSchema = z.strictObject({
  stamp_enabled: z.boolean(),
  preserve_enabled: z.boolean(),
  preserve_whitelist: z.array(z.string()),
  preserve_max_bytes: z.number().int().positive().max(10 * 1024 ** 3),
  preserve_max_files: z.number().int().positive().max(100_000),
  scheduler_interval_minutes: z.number().int().min(1).max(1440),
  calendar_timeout_ms: z.number().int().min(1000).max(60_000),
  retry_max_attempts: z.number().int().min(1).max(100),
  log_file: z.string(),
  calendars: z.array(httpsAllowlisted(TRUSTED_CALENDAR_HOSTS)).min(2).max(10),
}).partial()

export function getDataDir(): string {
  return process.env.OTS_MCP_DATA_DIR ?? join(homedir(), '.ots-mcp')
}

const DEFAULTS: Config = {
  stamp_enabled: true,
  preserve_enabled: true,
  preserve_whitelist: [],
  preserve_max_bytes: 104_857_600,
  preserve_max_files: 10_000,
  scheduler_interval_minutes: 30,
  calendar_timeout_ms: 10_000,
  retry_max_attempts: 20,
  log_file: join(getDataDir(), 'ots-mcp.log'),
  calendars: [...DEFAULT_CALENDARS],
}

export function loadConfig(): Config {
  const dir = getDataDir()
  mkdirSync(dir, { recursive: true })
  const configPath = join(dir, 'config.json')
  if (!existsSync(configPath)) return { ...DEFAULTS }
  // A config that cannot be read is never replaced by the defaults: they would lift the
  // restrictions (preserve_whitelist, stamp_enabled) the file was written to impose.
  let raw: unknown
  try {
    raw = JSON.parse(readFileSync(configPath, 'utf8'))
  } catch (e) {
    throw new ConfigError(`${configPath} is not valid JSON: ${e instanceof Error ? e.message : String(e)}`)
  }
  const parsed = ConfigSchema.safeParse(raw)
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    const field = issue?.path.join('.') || 'config.json'
    throw new ConfigError(`${configPath}: ${field}: ${issue?.message}`)
  }
  return { ...DEFAULTS, ...parsed.data }
}
