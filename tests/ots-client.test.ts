import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { OpenTimestampsClient } from '@otskit/client'
import { loadConfig } from '../src/config.js'
import { makeClient } from '../src/ots-client.js'

// The only test that hands the real client what the tools hand it. Every tool test replaces
// the client, so without this a renamed option passes them all and fails on the first call.
describe('makeClient', () => {
  const ORIG = process.env.OTS_MCP_DATA_DIR
  beforeEach(() => { process.env.OTS_MCP_DATA_DIR = mkdtempSync(join(tmpdir(), 'ots-client-')) })
  afterEach(() => {
    if (ORIG === undefined) delete process.env.OTS_MCP_DATA_DIR
    else process.env.OTS_MCP_DATA_DIR = ORIG
  })

  it('the client accepts the default config', () => {
    expect(makeClient(loadConfig())).toBeInstanceOf(OpenTimestampsClient)
  })

  it('the client accepts every value config.json allows at its limits', () => {
    const dir = process.env.OTS_MCP_DATA_DIR!
    mkdirSync(dir, { recursive: true })
    for (const [calendar_timeout_ms, retry_max_attempts] of [[1000, 1], [60_000, 100]]) {
      writeFileSync(join(dir, 'config.json'), JSON.stringify({
        calendar_timeout_ms, retry_max_attempts,
        calendars: ['https://alice.btc.calendar.opentimestamps.org', 'https://btc.calendar.catallaxy.com'],
      }))
      expect(makeClient(loadConfig())).toBeInstanceOf(OpenTimestampsClient)
    }
  })
})
