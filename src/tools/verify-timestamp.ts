import type { VerificationResult } from '@otskit/client'
import { storedProof } from '../utils.js'
import { makeClient } from '../ots-client.js'
import { errorText, textFor } from '../error-text.js'
import { proofCalendars, type ProofCalendars } from '../proof-calendars.js'
import type { DatabaseLike } from '../db/driver.js'
import type { Config } from '../types.js'
import { getStamp, updateStampStatus } from '../db/stamps.js'
import { logOperation } from '../db/operations-log.js'

type VerifyTimestampResult =
  | { status: 'confirmed'; hash: string; bitcoin_block: number; bitcoin_time: string }
  | ({ status: 'pending'; hash: string } & ProofCalendars)
  | { status: 'invalid'; hash: string; code: string; reason: string }
  // No verdict. `code` says why, and so whether asking again can help.
  | { status: 'indeterminate'; hash: string; code: string; reason: string }
  | { error: 'not_found' | 'storage_error' | 'file_too_large' | 'verify_failed'; details: string }

export async function verifyTimestamp(
  input: { id: string },
  db: DatabaseLike,
  config: Config
): Promise<VerifyTimestampResult> {
  const record = getStamp(db, input.id)
  if (!record) return { error: 'not_found', details: `No stamp with id ${input.id}` }
  if (!record.proof_path) return { error: 'storage_error', details: 'No proof_path on record' }

  const proofBytes = storedProof(record.proof_path)
  if (!Buffer.isBuffer(proofBytes)) return proofBytes

  const client = makeClient(config)

  // @otskit/client returns a discriminated union (VerificationResult) keyed on
  // `status`. Map each variant onto this tool's own result shape.
  let result: VerificationResult
  try {
    result = await client.verify(proofBytes, record.hash)
  } catch (e) {
    logOperation(db, { stamp_id: input.id, action: 'verify', result: 'failed', error_msg: String(e) })
    return { error: 'verify_failed', details: errorText(e) }
  }

  switch (result.status) {
    case 'pending':
      logOperation(db, { stamp_id: input.id, action: 'verify', result: 'pending' })
      return { status: 'pending', hash: record.hash, ...proofCalendars(proofBytes) }

    case 'invalid':
      // The chain contradicts the stored proof, so the record must stop claiming otherwise —
      // a stamp left at 'confirmed' here would outlive the evidence for it. A pending stamp
      // whose Bitcoin attestation does not match stays pending: a calendar it names may still
      // hold the one that does, and upgrade_timestamp asks for it and decides when to give up.
      updateStampStatus(db, input.id, {
        ...(!(record.status === 'pending' && result.code === 'OTS_CLIENT_ATTESTATION_MISMATCH') && { status: 'failed' as const }),
        last_error: textFor(result.code),
      })
      logOperation(db, { stamp_id: input.id, action: 'verify', result: 'failed', error_msg: result.reason })
      return { status: 'invalid', hash: record.hash, code: result.code, reason: textFor(result.code) }

    case 'indeterminate':
      logOperation(db, { stamp_id: input.id, action: 'verify', result: 'failed', error_msg: `${result.code}: ${result.reason}` })
      return { status: 'indeterminate', hash: record.hash, code: result.code, reason: textFor(result.code) }

    case 'verified': {
      const bitcoinTime = new Date(result.blockTime * 1000).toISOString()
      const now = new Date().toISOString()
      updateStampStatus(db, input.id, {
        status: 'confirmed',
        bitcoin_block: result.blockHeight,
        bitcoin_time: bitcoinTime,
        confirmed_at: now,
      })
      logOperation(db, { stamp_id: input.id, action: 'verify', result: 'success' })
      return {
        status: 'confirmed',
        hash: record.hash,
        bitcoin_block: result.blockHeight,
        bitcoin_time: bitcoinTime,
      }
    }
  }
}
