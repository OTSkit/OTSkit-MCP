import { DetachedTimestampFile } from '@otskit/client'
import type { DatabaseLike } from '../db/driver.js'
import type { Config } from '../types.js'
import { getStamp } from '../db/stamps.js'
import { readProofFile } from '../utils.js'

type InspectErr =
  | { error: 'not_found' | 'proof_missing' | 'storage_error' | 'file_too_large'; details: string }
  | { error: 'proof_invalid'; code: string; details: string }
type InspectOk  = {
  id: string
  hash: string
  status: string
  created_at: string
  proof_exists: boolean
  proof_size_bytes: number
  calendar_attestations: number
  bitcoin_attestations: number
  litecoin_attestations: number
  unknown_attestations: number
  has_bitcoin_attestation: boolean
  bitcoin_block: number | null
}

export function inspectTimestamp(
  input: { id: string },
  db: DatabaseLike,
  _config: Config
): InspectOk | InspectErr {
  const record = getStamp(db, input.id)
  if (!record) return { error: 'not_found', details: `No stamp with id ${input.id}` }
  if (!record.proof_path) return { error: 'proof_missing', details: 'No proof file on record' }

  const proofBytes = readProofFile(record.proof_path)
  if (!Buffer.isBuffer(proofBytes)) return proofBytes

  const count = { pending: 0, bitcoin: 0, litecoin: 0, unknown: 0 }
  let bitcoinBlock: number | null = null
  try {
    const proof = DetachedTimestampFile.deserialize(new Uint8Array(proofBytes))
    for (const attestation of proof.timestamp.getAttestations()) {
      count[attestation.kind]++
      if (attestation.kind === 'bitcoin' && (bitcoinBlock === null || attestation.height < bitcoinBlock)) {
        bitcoinBlock = attestation.height
      }
    }
  } catch (e) {
    // Nothing was counted, so there is nothing to report but why: zeros would read as an empty proof.
    const code = (e as { code?: unknown }).code
    if (typeof code !== 'string') throw e
    return { error: 'proof_invalid', code, details: 'The stored file could not be read as an .ots proof' }
  }

  return {
    id: record.id,
    hash: record.hash,
    status: record.status,
    created_at: record.created_at,
    proof_exists: true,
    proof_size_bytes: proofBytes.length,
    calendar_attestations: count.pending,
    bitcoin_attestations: count.bitcoin,
    litecoin_attestations: count.litecoin,
    unknown_attestations: count.unknown,
    // Structural only: this tool never touches the network, so it can report that an
    // attestation is present but not that Bitcoin backs it. That is verify_timestamp's job.
    has_bitcoin_attestation: count.bitcoin > 0,
    bitcoin_block: bitcoinBlock,
  }
}
