import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { writeFileSync, mkdirSync } from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'
import { loadConfig, getDataDir, ConfigError } from '../src/config.js'

const ORIG = process.env.OTS_MCP_DATA_DIR

function writeConfig(obj: unknown): void {
  const dir = join(tmpdir(), `ots-cfg-${Date.now()}-${Math.random().toString(36).slice(2)}`)
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'config.json'), JSON.stringify(obj))
  process.env.OTS_MCP_DATA_DIR = dir
}

beforeEach(() => {
  process.env.OTS_MCP_DATA_DIR = `/tmp/ots-test-${Date.now()}`
})
afterEach(() => {
  if (ORIG === undefined) delete process.env.OTS_MCP_DATA_DIR
  else process.env.OTS_MCP_DATA_DIR = ORIG
})

describe('loadConfig', () => {
  it('returns defaults when no config file exists', () => {
    const config = loadConfig()
    expect(config.stamp_enabled).toBe(true)
    expect(config.calendars).toHaveLength(4)
    expect(config.preserve_whitelist).toEqual([])
    expect(config.preserve_max_bytes).toBe(104_857_600)
  })

  it('getDataDir() respects OTS_MCP_DATA_DIR', () => {
    process.env.OTS_MCP_DATA_DIR = '/custom/path'
    expect(getDataDir()).toBe('/custom/path')
  })

  it('refuses a non-https calendar URL, naming the field', () => {
    writeConfig({ calendars: ['http://a.pool.opentimestamps.org', 'https://b.pool.opentimestamps.org'] })
    expect(() => loadConfig()).toThrow(/config\.json.*calendars/)
  })

  it('refuses a calendar host outside the allowlist (SSRF)', () => {
    writeConfig({ calendars: ['https://169.254.169.254/', 'https://b.pool.opentimestamps.org'] })
    expect(() => loadConfig()).toThrow(ConfigError)
  })

  it('refuses an unknown key instead of ignoring a misspelt restriction', () => {
    writeConfig({ preserve_whitelis: ['/safe'] })
    expect(() => loadConfig()).toThrow(/preserve_whitelis/)
  })

  it('refuses a file that is not JSON', () => {
    const dir = `/tmp/ots-cfg-bad-${Date.now()}`
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'config.json'), '{ not valid json ]')
    process.env.OTS_MCP_DATA_DIR = dir
    expect(() => loadConfig()).toThrow(ConfigError)
  })

  // The restrictions a user saved must never be dropped because another field is wrong.
  it('never falls back to defaults: a wrong field keeps the tools shut', () => {
    writeConfig({ stamp_enabled: false, preserve_whitelist: ['/safe'], calendar_timeout_ms: 5 })
    expect(() => loadConfig()).toThrow(/calendar_timeout_ms/)
  })

  it('stamps by default against the four public aggregators', () => {
    expect(loadConfig().calendars).toEqual([
      'https://a.pool.opentimestamps.org',
      'https://b.pool.opentimestamps.org',
      'https://a.pool.eternitywall.com',
      'https://ots.btc.catallaxy.com',
    ])
  })

  it('accepts an override with allowlisted aggregators', () => {
    const calendars = ['https://a.pool.opentimestamps.org', 'https://a.pool.eternitywall.com']
    writeConfig({ calendars })
    expect(loadConfig().calendars).toEqual(calendars)
  })

  // The 0.10 README told users to list these four; their config must keep working, with
  // every other preference they saved.
  it('keeps a config written for 0.10 that names the calendars directly', () => {
    const calendars = [
      'https://alice.btc.calendar.opentimestamps.org',
      'https://bob.btc.calendar.opentimestamps.org',
      'https://finney.calendar.eternitywall.com',
      'https://btc.calendar.catallaxy.com',
    ]
    writeConfig({ calendars, stamp_enabled: false, preserve_whitelist: ['/safe'] })
    expect(loadConfig()).toMatchObject({ calendars, stamp_enabled: false, preserve_whitelist: ['/safe'] })
  })

  it('refuses a single calendar: a stamp needs two to answer', () => {
    writeConfig({ calendars: ['https://a.pool.opentimestamps.org'] })
    expect(() => loadConfig()).toThrow(/calendars/)
  })
})
