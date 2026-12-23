import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { makeRawDb } from '../helpers/db.js'
import type { DatabaseLike } from '../../src/db/driver.js'
import { writeFileSync, mkdirSync, readFileSync } from 'fs'
import { initDb } from '../../src/db/schema.js'
import { insertStamp, getStamp } from '../../src/db/stamps.js'
import { upgradeTimestamp } from '../../src/tools/upgrade-timestamp.js'
import { textFor } from '../../src/error-text.js'
import type { Config } from '../../src/types.js'
import { UpgradeError } from '@otskit/client'
import type { UpgradeOptions, UpgradeResult, VerificationResult } from '@otskit/client'

// Typed with the client's own result types: a change of shape there fails `pnpm typecheck` here.
const NOTHING_NEW: UpgradeResult<Buffer> = { proof: Buffer.from([1, 2, 3]), complete: false, changed: false, failures: [] }
const FROM_CALENDAR = Buffer.from([0xaa, 0xbb])
const COMPLETED: UpgradeResult<Buffer> = { proof: FROM_CALENDAR, complete: true, changed: true, failures: [] }
const MISMATCH = { status: 'invalid', code: 'OTS_CLIENT_ATTESTATION_MISMATCH', reason: 'No attestation matches its block' } satisfies VerificationResult
const NO_CALENDAR = new UpgradeError('No calendar to ask', [], { code: 'OTS_CLIENT_NO_CALENDAR_TO_ASK' })
const NOT_YET: VerificationResult = { status: 'pending', code: 'OTS_CLIENT_NOT_CONFIRMED_YET', reason: 'Not confirmed yet' }

const { mockUpgrade, mockVerify } = vi.hoisted(() => ({
  mockUpgrade: vi.fn<(proof: Uint8Array, options?: UpgradeOptions) => Promise<UpgradeResult<Buffer>>>(),
  mockVerify: vi.fn<(proof: Uint8Array, hash?: string) => Promise<VerificationResult>>(),
}))

// The real error classes and codes, with only the network-facing client replaced.
vi.mock('@otskit/client', async (original) => ({
  ...(await original<typeof import('@otskit/client')>()),
  OpenTimestampsClient: vi.fn().mockImplementation(function() {
    return { upgrade: mockUpgrade, verify: mockVerify }
  }),
}))

const MOCK_CONFIG: Config = {
  stamp_enabled: true, preserve_enabled: true, preserve_whitelist: [],
  preserve_max_bytes: 104_857_600, preserve_max_files: 10_000,
  scheduler_interval_minutes: 30, calendar_timeout_ms: 10_000,
  retry_max_attempts: 20,
  log_file: '/tmp/test.log', calendars: [],
}

let db: DatabaseLike

beforeEach(() => {
  process.env.OTS_MCP_DATA_DIR = `/tmp/ots-upgrade-test-${Date.now()}`
  mkdirSync(process.env.OTS_MCP_DATA_DIR + '/proofs', { recursive: true })
  db = makeRawDb()
  initDb(db)
  mockUpgrade.mockReset().mockResolvedValue(NOTHING_NEW)
  mockVerify.mockReset().mockResolvedValue(NOT_YET)
})
afterEach(() => { delete process.env.OTS_MCP_DATA_DIR })

const ON_DISK = Buffer.from([1, 2, 3])
const HASH = 'a'.repeat(64)

function stored(id: string): string {
  const proofPath = `${process.env.OTS_MCP_DATA_DIR}/proofs/${id}.ots`
  writeFileSync(proofPath, ON_DISK)
  insertStamp(db, { id, hash: HASH, proof_path: proofPath })
  return proofPath
}

describe('upgrade', () => {
  it('returns not_found for unknown id', async () => {
    const result = await upgradeTimestamp({ id: 'nonexistent' }, db, MOCK_CONFIG)
    expect(result).toMatchObject({ error: 'not_found' })
  })

  it('stays pending, counts the attempt and leaves the file alone when no calendar has news', async () => {
    const proofPath = stored('quiet')
    mockUpgrade.mockResolvedValueOnce({ ...NOTHING_NEW, proof: Buffer.from([9, 9]) })

    const result = await upgradeTimestamp({ id: 'quiet' }, db, MOCK_CONFIG)

    expect(result).toMatchObject({ id: 'quiet', status: 'pending', attempt_count: 1 })
    expect(readFileSync(proofPath)).toEqual(ON_DISK)
  })

  it('saves the proof a calendar improved, even before Bitcoin is in it', async () => {
    const proofPath = stored('partial')
    mockUpgrade.mockResolvedValueOnce({ proof: FROM_CALENDAR, complete: false, changed: true, failures: [] })

    const result = await upgradeTimestamp({ id: 'partial' }, db, MOCK_CONFIG)

    expect(result).toMatchObject({ id: 'partial', status: 'pending' })
    expect(readFileSync(proofPath)).toEqual(FROM_CALENDAR)
  })

  it('stays pending and records why when the calendars failed', async () => {
    stored('down')
    mockUpgrade.mockRejectedValueOnce(new UpgradeError('2 calendars failed'))

    const result = await upgradeTimestamp({ id: 'down' }, db, MOCK_CONFIG)

    expect(result).toMatchObject({ id: 'down', status: 'pending', attempt_count: 1 })
    const record = getStamp(db, 'down')
    expect(record?.status).toBe('pending')
    expect(record?.last_error).toBe('OTS_CLIENT_UPGRADE_FAILED: Nothing new came for the proof and at least one calendar failed')
  })

  // Asking again cannot help: the watcher only retries what is still `pending`.
  it('stops retrying a proof that names no calendar it may ask', async () => {
    stored('orphan')
    mockUpgrade.mockRejectedValueOnce(new UpgradeError('No calendar to ask', [], { code: 'OTS_CLIENT_NO_CALENDAR_TO_ASK' }))

    const result = await upgradeTimestamp({ id: 'orphan' }, db, MOCK_CONFIG)

    expect(result).toEqual({ error: 'cannot_complete', details: 'OTS_CLIENT_NO_CALENDAR_TO_ASK: The proof has no Bitcoin attestation and names no calendar that can be asked' })
    expect(getStamp(db, 'orphan')?.status).toBe('failed')
  })

  it('does not read a stored proof of more than 1 MiB, and asks nobody', async () => {
    const proofPath = stored('huge')
    writeFileSync(proofPath, Buffer.alloc(1024 * 1024 + 1))

    const result = await upgradeTimestamp({ id: 'huge' }, db, MOCK_CONFIG)

    expect(result).toEqual({ error: 'file_too_large', details: 'proof exceeds 1048576 bytes' })
    expect(mockUpgrade).not.toHaveBeenCalled()
    expect(mockVerify).not.toHaveBeenCalled()
  })

  it('says the storage failed, without the path, when the proof file is gone', async () => {
    insertStamp(db, { id: 'gone', hash: HASH, proof_path: '/nonexistent/gone.ots' })

    const result = await upgradeTimestamp({ id: 'gone' }, db, MOCK_CONFIG)

    expect(result).toEqual({ error: 'storage_error', details: 'The proof file is no longer on disk' })
    expect(mockUpgrade).not.toHaveBeenCalled()
  })

  it('returns calendar_error and schedules a retry when upgrade breaks in any other way', async () => {
    stored('err')
    mockUpgrade.mockRejectedValueOnce(new Error('unexpected failure'))

    const result = await upgradeTimestamp({ id: 'err' }, db, MOCK_CONFIG)

    expect(result).toMatchObject({ error: 'calendar_error', details: 'Unexpected failure' })
    expect(getStamp(db, 'err')).toMatchObject({ status: 'pending', attempt_count: 1, last_error: 'Unexpected failure' })
  })

  it('does NOT confirm an upgraded proof the blockchain does not back', async () => {
    stored('unbacked')
    mockUpgrade.mockResolvedValueOnce(COMPLETED)

    const result = await upgradeTimestamp({ id: 'unbacked' }, db, MOCK_CONFIG)

    expect(result).toMatchObject({ id: 'unbacked', status: 'pending' })
    expect(getStamp(db, 'unbacked')?.status).toBe('pending')
  })

  it('confirms with the block time from the chain, never the local clock', async () => {
    stored('conf')
    mockUpgrade.mockResolvedValueOnce(COMPLETED)
    mockVerify.mockResolvedValueOnce({ status: 'verified', blockHeight: 850000, blockTime: 1_700_000_000, blockHash: '00'.repeat(32) })

    const result = await upgradeTimestamp({ id: 'conf' }, db, MOCK_CONFIG)

    const blockTime = new Date(1_700_000_000 * 1000).toISOString()
    expect(result).toMatchObject({ id: 'conf', status: 'confirmed', bitcoin_block: 850000, bitcoin_time: blockTime })
    expect(getStamp(db, 'conf')).toMatchObject({ status: 'confirmed', bitcoin_time: blockTime })
  })

  it('checks the chain on every route: new bytes, nothing new, and calendars down', async () => {
    stored('route-up')
    mockUpgrade.mockResolvedValueOnce(COMPLETED)
    await upgradeTimestamp({ id: 'route-up' }, db, MOCK_CONFIG)
    // The bytes the calendar just returned are what gets checked, against the record's hash.
    expect(mockVerify).toHaveBeenLastCalledWith(FROM_CALENDAR, HASH)

    stored('route-same')
    await upgradeTimestamp({ id: 'route-same' }, db, MOCK_CONFIG)
    expect(mockVerify).toHaveBeenLastCalledWith(ON_DISK, HASH)

    stored('route-down')
    mockUpgrade.mockRejectedValueOnce(new UpgradeError('calendar unavailable'))
    await upgradeTimestamp({ id: 'route-down' }, db, MOCK_CONFIG)
    expect(mockVerify).toHaveBeenLastCalledWith(ON_DISK, HASH)
    expect(mockVerify).toHaveBeenCalledTimes(3)
  })

  it('confirms a stored proof that was already complete, though the calendars are down', async () => {
    stored('btc')
    mockUpgrade.mockRejectedValueOnce(new UpgradeError('calendar unavailable'))
    mockVerify.mockResolvedValueOnce({ status: 'verified', blockHeight: 952440, blockTime: 1_700_000_000, blockHash: '00'.repeat(32) })

    const result = await upgradeTimestamp({ id: 'btc' }, db, MOCK_CONFIG)

    expect(result).toMatchObject({ id: 'btc', status: 'confirmed', bitcoin_block: 952440 })
    expect(getStamp(db, 'btc')).toMatchObject({ status: 'confirmed', bitcoin_block: 952440 })
  })

  it('marks the stamp failed when the chain contradicts a proof that names no calendar to ask', async () => {
    stored('forged')
    mockUpgrade.mockResolvedValueOnce(COMPLETED).mockRejectedValueOnce(NO_CALENDAR)
    mockVerify.mockResolvedValueOnce(MISMATCH)

    const result = await upgradeTimestamp({ id: 'forged' }, db, MOCK_CONFIG)

    expect(result).toMatchObject({ error: 'invalid_proof', details: 'No Bitcoin attestation of the proof matches its block' })
    expect(getStamp(db, 'forged')).toMatchObject({ status: 'failed', last_error: 'No Bitcoin attestation of the proof matches its block' })
  })

  // The Bitcoin attestation that does not match may not be the only one to come: a calendar the
  // proof still names can hold the one that does.
  it('keeps a mismatched proof pending while a calendar it names has nothing new', async () => {
    stored('early')
    mockVerify.mockResolvedValueOnce(MISMATCH)

    const result = await upgradeTimestamp({ id: 'early' }, db, MOCK_CONFIG)

    expect(mockUpgrade).toHaveBeenLastCalledWith(ON_DISK, { askPending: true })
    expect(result).toMatchObject({ id: 'early', status: 'pending', attempt_count: 1 })
    expect(getStamp(db, 'early')).toMatchObject({ status: 'pending', last_error: 'No Bitcoin attestation of the proof matches its block' })
  })

  it('confirms a mismatched proof once a calendar it names gives the attestation that matches', async () => {
    const proofPath = stored('late')
    mockUpgrade.mockResolvedValueOnce(NOTHING_NEW).mockResolvedValueOnce(COMPLETED)
    mockVerify.mockResolvedValueOnce(MISMATCH)
      .mockResolvedValueOnce({ status: 'verified', blockHeight: 952440, blockTime: 1_700_000_000, blockHash: '00'.repeat(32) })

    const result = await upgradeTimestamp({ id: 'late' }, db, MOCK_CONFIG)

    expect(readFileSync(proofPath)).toEqual(FROM_CALENDAR)
    expect(mockVerify).toHaveBeenLastCalledWith(FROM_CALENDAR, HASH)
    expect(result).toMatchObject({ id: 'late', status: 'confirmed', bitcoin_block: 952440 })
  })

  it('gives up on a mismatched proof a week after the stamp, calendars or not', async () => {
    stored('old')
    db.run('UPDATE stamps SET created_at = ? WHERE id = ?', [new Date(Date.now() - 8 * 24 * 3_600_000).toISOString(), 'old'])
    mockVerify.mockResolvedValueOnce(MISMATCH)

    const result = await upgradeTimestamp({ id: 'old' }, db, MOCK_CONFIG)

    expect(result).toMatchObject({ error: 'invalid_proof', details: 'No Bitcoin attestation of the proof matches its block' })
    expect(getStamp(db, 'old')?.status).toBe('failed')
  })

  // An unreachable explorer says nothing about the proof, so the stamp has to
  // stay pending and be retried rather than be failed or confirmed on a guess.
  it.each([
    ['does not answer', () => mockVerify.mockResolvedValueOnce({ status: 'indeterminate', code: 'OTS_CLIENT_TIMEOUT', reason: 'no answer' })],
    ['breaks', () => mockVerify.mockRejectedValueOnce(new Error('explorer unreachable'))],
  ])('keeps the stamp pending when the explorer %s', async (_what, arrange) => {
    stored('transport')
    mockUpgrade.mockResolvedValueOnce(COMPLETED)
    arrange()

    const result = await upgradeTimestamp({ id: 'transport' }, db, MOCK_CONFIG)

    expect(result).toMatchObject({ id: 'transport', status: 'pending' })
    const record = getStamp(db, 'transport')
    expect(record?.status).toBe('pending')
    expect(record?.bitcoin_block).toBeFalsy()
  })

  it.each([
    'OTS_CLIENT_WEAK_HASH', 'OTS_CLIENT_NO_BITCOIN_ATTESTATION', 'OTS_CLIENT_PROOF_TOO_LARGE', 'OTS_CLIENT_PROOF_TOO_COSTLY', 'OTS_CLIENT_TOO_MANY_ATTESTATIONS',
  ] as const)('stops retrying when the verdict can never come (%s)', async (code) => {
    stored('stuck')
    mockVerify.mockResolvedValueOnce({ status: 'indeterminate', code, reason: 'never' })

    const result = await upgradeTimestamp({ id: 'stuck' }, db, MOCK_CONFIG)

    expect(result).toEqual({ error: 'cannot_complete', details: `${code}: ${textFor(code)}` })
    expect(textFor(code)).not.toContain('No explanation')
    expect(getStamp(db, 'stuck')?.status).toBe('failed')
  })
})
