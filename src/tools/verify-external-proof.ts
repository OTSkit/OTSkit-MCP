import { readFileSync, statSync } from 'node:fs'
import type { VerificationResult } from '@otskit/client'
import { makeClient } from '../ots-client.js'
import { hashFileStreaming, validateFilePath } from '../utils.js'
import type { Config } from '../types.js'

// OTS receipts are normally kilobytes. Keep their limit independent from the
// large preservation cap used for covered source files, because this tool reads
// the receipt into memory before the parser receives it.
const MAX_EXTERNAL_PROOF_BYTES = 1 * 1024 * 1024

type VerifyExternalProofResult =
  | { status: 'confirmed'; hash: string; bitcoin_block: number; bitcoin_time: string }
  | { status: 'pending'; hash: string; calendars: string[] }
  | { status: 'invalid'; hash: string; code: string; reason: string }
  // No verdict. `code` says why, and so whether asking again can help.
  | { status: 'indeterminate'; hash: string; code: string; reason: string }
  | { error: 'invalid_path' | 'path_not_allowed' | 'not_a_regular_file' | 'file_too_large' | 'verify_failed'; details: string }

/**
 * Verifies a caller-provided proof without consulting or changing OTSkit's
 * local stamp store. Both files pass the same whitelist and size limits as
 * preservation-related file tools before either is read.
 */
export async function verifyExternalProof(
  input: { file_path: string; proof_path: string },
  config: Config
): Promise<VerifyExternalProofResult> {
  const file = validateFilePath(input.file_path, config.preserve_whitelist)
  if ('error' in file) return file
  const proof = validateFilePath(input.proof_path, config.preserve_whitelist)
  if ('error' in proof) return proof

  // Reject oversize proof input before loading it or contacting a verifier.
  if (statSync(proof.path).size > MAX_EXTERNAL_PROOF_BYTES) {
    return { error: 'file_too_large', details: `proof exceeds ${MAX_EXTERNAL_PROOF_BYTES} bytes` }
  }

  let hash: string
  try {
    hash = await hashFileStreaming(file.path, config.preserve_max_bytes)
  } catch (e: any) {
    if (String(e?.message).startsWith('file_too_large')) {
      return { error: 'file_too_large', details: e.message }
    }
    throw e
  }

  const proofBytes = readFileSync(proof.path)
  const client = makeClient(config)

  let result: VerificationResult
  try {
    result = await client.verify(proofBytes, hash)
  } catch (e) {
    return { error: 'verify_failed', details: String(e) }
  }

  switch (result.status) {
    case 'verified':
      return { status: 'confirmed', hash, bitcoin_block: result.blockHeight, bitcoin_time: new Date(result.blockTime * 1000).toISOString() }
    case 'pending':
      return { status: 'pending', hash, calendars: config.calendars }
    case 'invalid':
      return { status: 'invalid', hash, code: result.code, reason: result.reason }
    case 'indeterminate':
      return { status: 'indeterminate', hash, code: result.code, reason: result.reason }
  }
}
