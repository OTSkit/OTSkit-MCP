import { mkdirSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { makeClient } from '../ots-client.js'
import { stampErrorText } from '../error-text.js'
import { proofCalendars, type ProofCalendars } from '../proof-calendars.js'
import type { DatabaseLike } from '../db/driver.js'
import type { Config, StampRecord } from '../types.js'
import { getDataDir } from '../config.js'
import { insertStamp } from '../db/stamps.js'
import { logOperation } from '../db/operations-log.js'
import { writeAtomic } from '../utils.js'

const HEX64 = /^[0-9a-f]{64}$/i

type CreateTimestampSuccess = ProofCalendars & {
  id: string; hash: string; status: 'pending'; created_at: string
}
type CreateTimestampError = {
  error: 'invalid_hash' | 'calendar_error' | 'storage_error'
  details: string
}

export async function createTimestamp(
  input: { hash: string },
  db: DatabaseLike,
  config: Config
): Promise<CreateTimestampSuccess | CreateTimestampError> {
  if (!HEX64.test(input.hash)) {
    return { error: 'invalid_hash', details: 'hash must be 64 hex characters (SHA-256)' }
  }

  const normalizedHash = input.hash.toLowerCase()
  const client = makeClient(config)

  const t0 = Date.now()
  let proofBuffer: Buffer
  try {
    proofBuffer = await client.stamp(normalizedHash)
  } catch (e) {
    return { error: 'calendar_error', details: stampErrorText(e) }
  }
  const responseTimeMs = Date.now() - t0
  // Before anything is stored: a proof that cannot be read back is not kept.
  const named = proofCalendars(proofBuffer)

  const id = randomUUID()
  const proofDir = join(getDataDir(), 'proofs')
  mkdirSync(proofDir, { recursive: true })
  const proofPath = join(proofDir, `${id}.ots`)

  try {
    writeAtomic(proofPath, proofBuffer)
  } catch (e) {
    return { error: 'storage_error', details: String(e) }
  }

  // Atomic: the stamp record and its audit log entry must both land or neither.
  // The proof file is written above (outside the transaction); roll it back on failure.
  let record: StampRecord
  db.exec('BEGIN')
  try {
    record = insertStamp(db, { id, hash: normalizedHash, proof_path: proofPath })
    logOperation(db, { stamp_id: id, action: 'stamp', result: 'success', response_time_ms: responseTimeMs })
    db.exec('COMMIT')
  /* c8 ignore next 5 */
  } catch (e) {
    db.exec('ROLLBACK')
    try { unlinkSync(proofPath) } catch {}
    return { error: 'storage_error', details: String(e) }
  }

  return {
    id: record.id,
    hash: record.hash,
    status: 'pending',
    ...named,
    created_at: record.created_at,
  }
}
