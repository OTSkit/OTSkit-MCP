import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { makeRawDb } from '../helpers/db.js'
import type { DatabaseLike } from '../../src/db/driver.js'
import { writeFileSync, mkdirSync } from 'fs'
import { initDb } from '../../src/db/schema.js'
import { insertStamp, getStamp, updateStampStatus } from '../../src/db/stamps.js'
import { verifyTimestamp } from '../../src/tools/verify-timestamp.js'
import type { Config } from '../../src/types.js'
import type { VerificationResult } from '@otskit/client'
import { proofOf, pending } from '../helpers/proof.js'

// Typed with the client's own result type: a change of shape there fails `pnpm typecheck` here.
const mockVerify = vi.fn<(proof: Uint8Array, hash?: string) => Promise<VerificationResult>>()
  .mockResolvedValue({ status: 'pending', code: 'OTS_CLIENT_NOT_CONFIRMED_YET', reason: 'Not confirmed yet' })

vi.mock('@otskit/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@otskit/client')>()),
  OpenTimestampsClient: vi.fn().mockImplementation(function() {
    return {
      verify: mockVerify,
    }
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
  process.env.OTS_MCP_DATA_DIR = `/tmp/ots-verify-test-${Date.now()}`
  mkdirSync(process.env.OTS_MCP_DATA_DIR + '/proofs', { recursive: true })
  db = makeRawDb()
  initDb(db)
})
afterEach(() => { delete process.env.OTS_MCP_DATA_DIR })

describe('verify', () => {
  it('returns not_found for unknown id', async () => {
    const result = await verifyTimestamp({ id: 'nope' }, db, MOCK_CONFIG)
    expect(result).toMatchObject({ error: 'not_found' })
  })

  it('returns pending when no bitcoin attestation', async () => {
    const proofPath = process.env.OTS_MCP_DATA_DIR + '/proofs/v.ots'
    // Stamped by 0.10, which sent to the calendars themselves; today's config names aggregators.
    writeFileSync(proofPath, proofOf([pending('https://alice.btc.calendar.opentimestamps.org'), pending('https://bob.btc.calendar.opentimestamps.org')]))
    insertStamp(db, { id: 'v-id', hash: 'a'.repeat(64), proof_path: proofPath })

    const config = { ...MOCK_CONFIG, calendars: ['https://a.pool.opentimestamps.org', 'https://b.pool.opentimestamps.org'] }
    const result = await verifyTimestamp({ id: 'v-id' }, db, config)
    expect(result).toEqual({ status: 'pending', hash: 'a'.repeat(64), calendars: ['https://alice.btc.calendar.opentimestamps.org', 'https://bob.btc.calendar.opentimestamps.org'], other_calendars: 0 })
  })

  it('updates DB to confirmed when bitcoin verification succeeds', async () => {
    mockVerify.mockResolvedValueOnce({ status: 'verified', blockHeight: 952440, blockTime: 1748476800, blockHash: '00'.repeat(32) })

    const proofPath = process.env.OTS_MCP_DATA_DIR + '/proofs/c.ots'
    writeFileSync(proofPath, Buffer.from([1, 2, 3]))
    insertStamp(db, { id: 'c-id', hash: 'a'.repeat(64), proof_path: proofPath })

    const result = await verifyTimestamp({ id: 'c-id' }, db, MOCK_CONFIG)

    expect(result).toMatchObject({ status: 'confirmed', bitcoin_block: 952440 })
    const record = getStamp(db, 'c-id')
    expect(record?.status).toBe('confirmed')
    expect(record?.bitcoin_block).toBe(952440)
    // blockTime (epoch s) must be rendered as an ISO string.
    expect(record?.bitcoin_time).toBe(new Date(1748476800 * 1000).toISOString())
  })

  it('returns invalid when the cryptographic verification fails', async () => {
    mockVerify.mockResolvedValueOnce({ status: 'invalid', code: 'OTS_CLIENT_FILE_HASH_MISMATCH', reason: 'File hash does not match proof' })

    const proofPath = process.env.OTS_MCP_DATA_DIR + '/proofs/i.ots'
    writeFileSync(proofPath, Buffer.from([1, 2, 3]))
    insertStamp(db, { id: 'i-id', hash: 'a'.repeat(64), proof_path: proofPath })

    const result = await verifyTimestamp({ id: 'i-id' }, db, MOCK_CONFIG)
    expect(result).toEqual({ status: 'invalid', hash: 'a'.repeat(64), code: 'OTS_CLIENT_FILE_HASH_MISMATCH', reason: 'The file is not the one that was stamped: its hash does not match the proof' })
    expect(getStamp(db, 'i-id')?.status).not.toBe('confirmed')
  })

  // Whether a calendar can still complete it is for upgrade_timestamp to find out and to settle.
  it('leaves a pending stamp pending when no Bitcoin attestation matches its block', async () => {
    mockVerify.mockResolvedValueOnce({ status: 'invalid', code: 'OTS_CLIENT_ATTESTATION_MISMATCH', reason: 'No attestation matches its block' })

    const proofPath = process.env.OTS_MCP_DATA_DIR + '/proofs/early.ots'
    writeFileSync(proofPath, Buffer.from([1, 2, 3]))
    insertStamp(db, { id: 'early-id', hash: 'a'.repeat(64), proof_path: proofPath })

    const result = await verifyTimestamp({ id: 'early-id' }, db, MOCK_CONFIG)

    expect(result).toMatchObject({ status: 'invalid', code: 'OTS_CLIENT_ATTESTATION_MISMATCH' })
    expect(getStamp(db, 'early-id')?.status).toBe('pending')
  })

  it('downgrades an already confirmed stamp when the chain contradicts it', async () => {
    mockVerify.mockResolvedValueOnce({ status: 'invalid', code: 'OTS_CLIENT_FILE_HASH_MISMATCH', reason: 'File hash does not match proof' })

    const proofPath = process.env.OTS_MCP_DATA_DIR + '/proofs/was-confirmed.ots'
    writeFileSync(proofPath, Buffer.from([1, 2, 3]))
    insertStamp(db, { id: 'dg-id', hash: 'a'.repeat(64), proof_path: proofPath })
    updateStampStatus(db, 'dg-id', {
      status: 'confirmed',
      bitcoin_block: 850000,
      bitcoin_time: new Date(1_700_000_000 * 1000).toISOString(),
      confirmed_at: new Date().toISOString(),
    })
    expect(getStamp(db, 'dg-id')?.status).toBe('confirmed')

    const result = await verifyTimestamp({ id: 'dg-id' }, db, MOCK_CONFIG)

    expect(result).toMatchObject({ status: 'invalid' })
    const record = getStamp(db, 'dg-id')
    expect(record?.status).toBe('failed')
    expect(record?.last_error).toBe('The file is not the one that was stamped: its hash does not match the proof')
  })

  it('says indeterminate, with the code, when Bitcoin could not be asked', async () => {
    mockVerify.mockResolvedValueOnce({ status: 'indeterminate', code: 'OTS_CLIENT_TIMEOUT', reason: 'Could not check Bitcoin block 850000: no answer' })

    const proofPath = process.env.OTS_MCP_DATA_DIR + '/proofs/n.ots'
    writeFileSync(proofPath, Buffer.from([1, 2, 3]))
    insertStamp(db, { id: 'n-id', hash: 'a'.repeat(64), proof_path: proofPath })

    const result = await verifyTimestamp({ id: 'n-id' }, db, MOCK_CONFIG)
    expect(result).toEqual({
      status: 'indeterminate', hash: 'a'.repeat(64), code: 'OTS_CLIENT_TIMEOUT',
      reason: 'The server did not answer in time',
    })
    expect(getStamp(db, 'n-id')?.status).toBe('pending')
  })

  // A weak hash is not a network problem: the code tells the agent that asking again is useless.
  it('does not dress up a proof it will not judge as a network failure', async () => {
    mockVerify.mockResolvedValueOnce({ status: 'indeterminate', code: 'OTS_CLIENT_WEAK_HASH', reason: 'SHA-1 is not accepted' })

    const proofPath = process.env.OTS_MCP_DATA_DIR + '/proofs/w.ots'
    writeFileSync(proofPath, Buffer.from([1, 2, 3]))
    insertStamp(db, { id: 'w-id', hash: 'a'.repeat(64), proof_path: proofPath })

    expect(await verifyTimestamp({ id: 'w-id' }, db, MOCK_CONFIG)).toMatchObject({ status: 'indeterminate', code: 'OTS_CLIENT_WEAK_HASH' })
  })

  // The words of a parser or an explorer can be a stranger's, and list_pending gives last_error.
  it('keeps the words of an invalid proof out of the answer and out of last_error', async () => {
    mockVerify.mockResolvedValueOnce({ status: 'invalid', code: 'OTS_CLIENT_INVALID_PROOF', reason: 'operation f049474e4f5245 repeated in the same node' })

    const proofPath = process.env.OTS_MCP_DATA_DIR + '/proofs/x.ots'
    writeFileSync(proofPath, Buffer.from([1, 2, 3]))
    insertStamp(db, { id: 'x-id', hash: 'a'.repeat(64), proof_path: proofPath })

    const reason = 'The bytes are not a readable .ots proof'
    expect(await verifyTimestamp({ id: 'x-id' }, db, MOCK_CONFIG)).toMatchObject({ status: 'invalid', code: 'OTS_CLIENT_INVALID_PROOF', reason })
    expect(getStamp(db, 'x-id')).toMatchObject({ status: 'failed', last_error: reason })
  })

  it('reports a verification that broke as an error, not as a verdict', async () => {
    mockVerify.mockRejectedValueOnce(new Error('socket hang up'))

    const proofPath = process.env.OTS_MCP_DATA_DIR + '/proofs/t.ots'
    writeFileSync(proofPath, Buffer.from([1, 2, 3]))
    insertStamp(db, { id: 't-id', hash: 'a'.repeat(64), proof_path: proofPath })

    const result = await verifyTimestamp({ id: 't-id' }, db, MOCK_CONFIG)
    expect(result).toEqual({ error: 'verify_failed', details: 'Unexpected failure' })
    expect(getStamp(db, 't-id')?.status).toBe('pending')
  })

  it('returns storage_error when the stamp record has no proof_path', async () => {
    insertStamp(db, { id: 'np-id', hash: 'a'.repeat(64), proof_path: '/tmp/will-be-nulled.ots' })
    db.run('UPDATE stamps SET proof_path = NULL WHERE id = ?', ['np-id'])

    const result = await verifyTimestamp({ id: 'np-id' }, db, MOCK_CONFIG)
    expect(result).toMatchObject({ error: 'storage_error' })
  })

  it('returns storage_error when the proof file has been deleted from disk', async () => {
    insertStamp(db, { id: 'del-id', hash: 'a'.repeat(64), proof_path: '/nonexistent/deleted.ots' })

    const result = await verifyTimestamp({ id: 'del-id' }, db, MOCK_CONFIG)
    expect(result).toEqual({ error: 'storage_error', details: 'The proof file is no longer on disk' })
  })

  it('does not read a stored proof of more than 1 MiB, and gives no verdict', async () => {
    const proofPath = process.env.OTS_MCP_DATA_DIR + '/proofs/huge.ots'
    writeFileSync(proofPath, Buffer.alloc(1024 * 1024 + 1))
    insertStamp(db, { id: 'huge', hash: 'a'.repeat(64), proof_path: proofPath })
    mockVerify.mockClear()

    const result = await verifyTimestamp({ id: 'huge' }, db, MOCK_CONFIG)

    expect(result).toEqual({ error: 'file_too_large', details: 'proof exceeds 1048576 bytes' })
    expect(mockVerify).not.toHaveBeenCalled()
    expect(getStamp(db, 'huge')?.status).toBe('pending')
  })
})
