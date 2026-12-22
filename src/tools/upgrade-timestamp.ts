import { UpgradeError } from '@otskit/client'
import type { OpenTimestampsClient } from '@otskit/client'
import { errorText, textFor } from '../error-text.js'
import { makeClient } from '../ots-client.js'
import type { DatabaseLike } from '../db/driver.js'
import type { Config } from '../types.js'
import { getStamp, updateStampStatus } from '../db/stamps.js'
import { logOperation } from '../db/operations-log.js'
import { writeAtomic, storedProof } from '../utils.js'

type UpgradeTimestampConfirmed = { id: string; status: 'confirmed'; bitcoin_block: number; bitcoin_time: string }
type UpgradeTimestampPending   = { id: string; status: 'pending'; attempt_count: number; last_attempt_at: string; next_retry_at: string }
type UpgradeTimestampErr       = { error: 'not_found' | 'calendar_error' | 'storage_error' | 'file_too_large' | 'invalid_proof' | 'cannot_complete'; details: string }

type ChainCheck =
  | { outcome: 'verified'; block: number; time: string }
  | { outcome: 'unconfirmed' }
  | { outcome: 'invalid'; code: string; reason: string }
  | { outcome: 'never'; reason: string }

// Verdicts that the same proof will get every time: asking again cannot change them.
const NEVER = new Set([
  'OTS_CLIENT_WEAK_HASH',
  'OTS_CLIENT_NO_BITCOIN_ATTESTATION',
  'OTS_CLIENT_PROOF_TOO_LARGE',
  'OTS_CLIENT_PROOF_TOO_COSTLY',
  'OTS_CLIENT_TOO_MANY_ATTESTATIONS',
])

/**
 * A Bitcoin attestation inside the .ots bytes proves nothing on its own: those bytes come from a
 * calendar or from local disk, and either can carry a forged one. Only the block header settles
 * it, and it is also the only truthful source of the block time.
 */
async function checkAgainstChain(
  client: OpenTimestampsClient,
  proof: Uint8Array,
  hash: string
): Promise<ChainCheck> {
  let result
  try {
    result = await client.verify(proof, hash)
  } catch {
    // The check itself broke — says nothing about the proof, so retry later.
    return { outcome: 'unconfirmed' }
  }
  if (result.status === 'verified') {
    return {
      outcome: 'verified',
      block: result.blockHeight,
      time: new Date(result.blockTime * 1000).toISOString(),
    }
  }
  if (result.status === 'invalid') return { outcome: 'invalid', code: result.code, reason: textFor(result.code) }
  if (result.status === 'indeterminate' && NEVER.has(result.code)) {
    return { outcome: 'never', reason: `${result.code}: ${textFor(result.code)}` }
  }
  return { outcome: 'unconfirmed' }
}

// How long a proof whose Bitcoin attestation does not match its block is still asked about, counted
// from the stamp. Calendars confirm within hours; past this the stamp is given up as failed.
const MISMATCH_RETRY_MS = 7 * 24 * 3_600_000

function nextRetryAt(attemptCount: number): string {
  const base = Math.min(30_000 * Math.pow(2, attemptCount), 3_600_000)
  const jitter = Math.random() * 0.2 * base
  return new Date(Date.now() + base + jitter).toISOString()
}

export async function upgradeTimestamp(
  input: { id: string },
  db: DatabaseLike,
  config: Config
): Promise<UpgradeTimestampConfirmed | UpgradeTimestampPending | UpgradeTimestampErr> {
  const record = getStamp(db, input.id)
  if (!record) return { error: 'not_found', details: `No stamp with id ${input.id}` }
  if (!record.proof_path) return { error: 'storage_error', details: 'No proof_path on record' }

  const proofBefore = storedProof(record.proof_path)
  if (!Buffer.isBuffer(proofBefore)) return proofBefore
  const client = makeClient(config)

  const now = new Date().toISOString()
  const newAttemptCount = record.attempt_count + 1
  const next = nextRetryAt(newAttemptCount)

  let proof: Uint8Array = proofBefore
  let calendarsFailed: string | undefined
  try {
    const round = await client.upgrade(proofBefore)
    if (round.changed) {
      writeAtomic(record.proof_path, round.proof)
      proof = round.proof
    }
  } catch (e) {
    if (!(e instanceof UpgradeError)) {
      updateStampStatus(db, input.id, { last_attempt_at: now, attempt_count: newAttemptCount, last_error: errorText(e), next_retry_at: next })
      logOperation(db, { stamp_id: input.id, action: 'upgrade', result: 'failed', error_msg: String(e) })
      return { error: 'calendar_error', details: errorText(e) }
    }
    calendarsFailed = errorText(e)
    if (e.code === 'OTS_CLIENT_NO_CALENDAR_TO_ASK') return giveUp(calendarsFailed)
    // The calendars failed. The stored proof is still checked against the chain below: it may
    // already be complete from an earlier run.
  }

  let chain = await checkAgainstChain(client, proof, record.hash)

  // No Bitcoin attestation of the proof matches its block. `upgrade` took the proof for complete
  // and asked nobody, but a calendar it still names may hold the attestation that does match.
  if (chain.outcome === 'invalid' && chain.code === 'OTS_CLIENT_ATTESTATION_MISMATCH') {
    let askable = true
    try {
      const round = await client.upgrade(proof, { askPending: true })
      if (round.changed) {
        writeAtomic(record.proof_path, round.proof)
        proof = round.proof
        chain = await checkAgainstChain(client, proof, record.hash)
      }
    } catch (e) {
      askable = !(e instanceof UpgradeError && e.code === 'OTS_CLIENT_NO_CALENDAR_TO_ASK')
    }
    const young = Date.now() - Date.parse(record.created_at) < MISMATCH_RETRY_MS
    if (chain.outcome === 'invalid' && askable && young) {
      calendarsFailed = chain.reason
      chain = { outcome: 'unconfirmed' }
    }
  }

  function giveUp(reason: string): UpgradeTimestampErr {
    updateStampStatus(db, input.id, { status: 'failed', last_error: reason, last_attempt_at: now, attempt_count: newAttemptCount })
    logOperation(db, { stamp_id: input.id, action: 'upgrade', result: 'failed', error_msg: reason })
    return { error: 'cannot_complete', details: reason }
  }

  if (chain.outcome === 'never') return giveUp(chain.reason)

  if (chain.outcome === 'verified') {
    updateStampStatus(db, input.id, {
      status: 'confirmed', bitcoin_block: chain.block, bitcoin_time: chain.time,
      confirmed_at: now, last_attempt_at: now, attempt_count: newAttemptCount,
    })
    logOperation(db, { stamp_id: input.id, action: 'upgrade', result: 'success' })
    return { id: input.id, status: 'confirmed', bitcoin_block: chain.block, bitcoin_time: chain.time }
  }

  if (chain.outcome === 'invalid') {
    updateStampStatus(db, input.id, {
      status: 'failed', last_error: chain.reason, last_attempt_at: now, attempt_count: newAttemptCount,
    })
    logOperation(db, { stamp_id: input.id, action: 'upgrade', result: 'failed', error_msg: chain.reason })
    return { error: 'invalid_proof', details: chain.reason }
  }

  updateStampStatus(db, input.id, {
    last_attempt_at: now, attempt_count: newAttemptCount, next_retry_at: next,
    ...(calendarsFailed && { last_error: calendarsFailed }),
  })
  logOperation(db, { stamp_id: input.id, action: 'upgrade', result: 'pending', ...(calendarsFailed && { error_msg: calendarsFailed }) })
  return { id: input.id, status: 'pending', attempt_count: newAttemptCount, last_attempt_at: now, next_retry_at: next }
}
