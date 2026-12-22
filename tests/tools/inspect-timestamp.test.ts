import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { fileURLToPath } from 'node:url'
import { makeRawDb } from '../helpers/db.js'
import type { DatabaseLike } from '../../src/db/driver.js'
import { writeFileSync, mkdirSync } from 'fs'
import { initDb } from '../../src/db/schema.js'
import { insertStamp } from '../../src/db/stamps.js'
import { inspectTimestamp } from '../../src/tools/inspect-timestamp.js'
import type { Config } from '../../src/types.js'

const FIXTURE = fileURLToPath(new URL('../fixtures/external-proof/record.json.ots', import.meta.url))

// Hand-written proofs: magic, version 1, sha256 of 32 zero bytes, then the attestations given.
const MAGIC = '004f70656e54696d657374616d7073000050726f6f6600bf89e2e884e89294'
const PENDING = '0083dfe30d2ef90c8e0c0b68747470733a2f2f612e62' // https://a.b
const UNKNOWN = '00010203040506070801aa'
const litecoin = (height: number) => `0006869a0d73d71b4501${height.toString(16).padStart(2, '0')}`
const bitcoin = (height: number) => `000588960d73d7190101${height.toString(16).padStart(2, '0')}`
const proofOf = (...attestations: string[]) =>
  Buffer.from(MAGIC + '0108' + '00'.repeat(32) + attestations.map((a, i) => (i < attestations.length - 1 ? 'ff' : '') + a).join(''), 'hex')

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

  it('counts what a real proof holds, kind by kind', () => {
    insertStamp(db, { id: 'real', hash: 'a'.repeat(64), proof_path: FIXTURE })

    expect(inspectTimestamp({ id: 'real' }, db, MOCK_CONFIG)).toEqual({
      id: 'real',
      hash: 'a'.repeat(64),
      status: 'pending',
      created_at: expect.any(String),
      proof_exists: true,
      proof_size_bytes: 1652,
      calendar_attestations: 4,
      bitcoin_attestations: 1,
      litecoin_attestations: 0,
      unknown_attestations: 0,
      has_bitcoin_attestation: true,
      bitcoin_block: 965794,
    })
  })

  it('counts as calendar attestations only the pending ones', () => {
    stored('mixed', proofOf(PENDING, UNKNOWN, litecoin(7)))

    expect(inspectTimestamp({ id: 'mixed' }, db, MOCK_CONFIG)).toMatchObject({
      calendar_attestations: 1,
      unknown_attestations: 1,
      litecoin_attestations: 1,
      bitcoin_attestations: 0,
      has_bitcoin_attestation: false,
      bitcoin_block: null,
    })
  })

  it('reports the lowest of several Bitcoin heights', () => {
    stored('two', proofOf(bitcoin(7), bitcoin(5)))

    expect(inspectTimestamp({ id: 'two' }, db, MOCK_CONFIG)).toMatchObject({
      bitcoin_attestations: 2,
      has_bitcoin_attestation: true,
      bitcoin_block: 5,
    })
  })

  it('says a file that is not a proof cannot be read, instead of counting nothing in it', () => {
    stored('bad', Uint8Array.of(1, 2, 3))

    expect(inspectTimestamp({ id: 'bad' }, db, MOCK_CONFIG)).toEqual({
      error: 'proof_invalid',
      code: 'OTS_TRUNCATED_STREAM',
      details: 'The stored file could not be read as an .ots proof',
    })
  })

  it('does not read a proof file over 1 MiB', () => {
    stored('big', new Uint8Array(1024 * 1024 + 1))

    expect(inspectTimestamp({ id: 'big' }, db, MOCK_CONFIG)).toEqual({
      error: 'file_too_large',
      details: 'proof exceeds 1048576 bytes',
    })
  })

  it('reads a proof file of exactly 1 MiB', () => {
    stored('edge', new Uint8Array(1024 * 1024))

    expect(inspectTimestamp({ id: 'edge' }, db, MOCK_CONFIG)).toMatchObject({ error: 'proof_invalid', code: 'OTS_BAD_MAGIC' })
  })

  it('never puts the proof path in an error', () => {
    const gone = '/nonexistent/secret-dir/x.ots'
    insertStamp(db, { id: 'gone', hash: 'a'.repeat(64), proof_path: gone })
    const dir = `${process.env.OTS_MCP_DATA_DIR}/proofs`
    insertStamp(db, { id: 'dir', hash: 'b'.repeat(64), proof_path: dir })

    const missing = inspectTimestamp({ id: 'gone' }, db, MOCK_CONFIG)
    const notAFile = inspectTimestamp({ id: 'dir' }, db, MOCK_CONFIG)

    expect(missing).toMatchObject({ error: 'proof_missing' })
    expect(notAFile).toMatchObject({ error: 'storage_error' })
    expect(JSON.stringify(missing)).not.toContain('secret-dir')
    expect(JSON.stringify(notAFile)).not.toContain(dir)
  })

  it('does not expose the proof path of a proof it could read', () => {
    insertStamp(db, { id: 'ok', hash: 'a'.repeat(64), proof_path: FIXTURE })

    expect(JSON.stringify(inspectTimestamp({ id: 'ok' }, db, MOCK_CONFIG))).not.toContain('external-proof')
  })
})

function stored(id: string, bytes: Uint8Array): string {
  const path = `${process.env.OTS_MCP_DATA_DIR}/proofs/${id}.ots`
  writeFileSync(path, bytes)
  insertStamp(db, { id, hash: 'a'.repeat(64), proof_path: path })
  return path
}
