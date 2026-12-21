import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { makeRawDb } from '../helpers/db.js'
import type { DatabaseLike } from '../../src/db/driver.js'
import { writeFileSync, mkdirSync } from 'fs'
import { initDb } from '../../src/db/schema.js'
import { insertStamp } from '../../src/db/stamps.js'
import { inspectTimestamp } from '../../src/tools/inspect-timestamp.js'
import type { Config } from '../../src/types.js'

// Default mock: deserialize returns an empty timestamp (no attestations).
// Individual tests override with mockReturnValueOnce for bitcoin paths.
vi.mock('@otskit/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@otskit/client')>()
  return {
    ...actual,
    DetachedTimestampFile: {
      deserialize: vi.fn().mockReturnValue({
        timestamp: {
          getAttestations: () => [],
        },
      }),
    },
  }
})

const MOCK_CONFIG: Config = {
  stamp_enabled: true, preserve_enabled: true, preserve_whitelist: [],
  preserve_max_bytes: 104_857_600, preserve_max_files: 10_000,
  scheduler_interval_minutes: 30, calendar_timeout_ms: 10_000,
  retry_max_attempts: 20,
  log_file: '/tmp/test.log', calendars: [],
}

let db: DatabaseLike

beforeEach(() => {
  process.env.OTS_MCP_DATA_DIR = `/tmp/ots-inspect-test-${Date.now()}`
  mkdirSync(process.env.OTS_MCP_DATA_DIR + '/proofs', { recursive: true })
  db = makeRawDb()
  initDb(db)
})
afterEach(() => { delete process.env.OTS_MCP_DATA_DIR })

describe('inspect_timestamp', () => {
  it('returns not_found for unknown id', () => {
    const result = inspectTimestamp({ id: 'nope' }, db, MOCK_CONFIG)
    expect(result).toMatchObject({ error: 'not_found' })
  })

  it('returns proof_missing when proof file does not exist on disk', () => {
    insertStamp(db, { id: 'i-1', hash: 'a'.repeat(64), proof_path: '/nonexistent/x.ots' })
    const result = inspectTimestamp({ id: 'i-1' }, db, MOCK_CONFIG)
    expect(result).toMatchObject({ error: 'proof_missing' })
  })

  it('returns proof metadata without making network calls', () => {
    const proofPath = process.env.OTS_MCP_DATA_DIR + '/proofs/inspect.ots'
    writeFileSync(proofPath, Buffer.from([1, 2, 3]))
    insertStamp(db, { id: 'i-2', hash: 'a'.repeat(64), proof_path: proofPath })

    const result = inspectTimestamp({ id: 'i-2' }, db, MOCK_CONFIG)

    expect(result).not.toHaveProperty('error')
    expect(result).toHaveProperty('id', 'i-2')
    expect(result).toHaveProperty('hash', 'a'.repeat(64))
    expect(result).toHaveProperty('status', 'pending')
    expect(result).toHaveProperty('proof_size_bytes', 3)
    expect(result).toHaveProperty('calendar_attestations', 0)
    expect(result).toHaveProperty('bitcoin_attestations', 0)
    expect(result).toHaveProperty('has_bitcoin_attestation', false)
  })

  it('extracts bitcoin block height when attestation is present', async () => {
    const { DetachedTimestampFile } = await import('@otskit/client')
    vi.mocked(DetachedTimestampFile.deserialize).mockReturnValueOnce({
      timestamp: {
        getAttestations: () => [
          { kind: 'bitcoin', height: 850000 },
          { kind: 'bitcoin', height: 851000 },
        ],
      },
    } as unknown as ReturnType<typeof DetachedTimestampFile.deserialize>)

    const proofPath = process.env.OTS_MCP_DATA_DIR + '/proofs/btc.ots'
    writeFileSync(proofPath, Buffer.from([1, 2, 3]))
    insertStamp(db, { id: 'btc-inspect', hash: 'a'.repeat(64), proof_path: proofPath })

    const result = inspectTimestamp({ id: 'btc-inspect' }, db, MOCK_CONFIG)

    expect(result).not.toHaveProperty('error')
    if (!('error' in result)) {
      expect(result.bitcoin_attestations).toBe(2)
      expect(result.has_bitcoin_attestation).toBe(true)
      expect(result.bitcoin_block).toBe(850000) // Math.min(850000, 851000)
    }
  })

  it('does not leak the absolute proof_path; exposes proof_exists instead', () => {
    const proofPath = process.env.OTS_MCP_DATA_DIR + '/proofs/leak.ots'
    writeFileSync(proofPath, Buffer.from([1, 2, 3]))
    insertStamp(db, { id: 'i-3', hash: 'a'.repeat(64), proof_path: proofPath })

    const result = inspectTimestamp({ id: 'i-3' }, db, MOCK_CONFIG)

    expect(result).not.toHaveProperty('proof_path')
    expect(result).toHaveProperty('proof_exists', true)
  })
})
