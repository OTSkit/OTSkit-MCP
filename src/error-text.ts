import { StampError } from '@otskit/client'
import type { ClientErrorCode, VerificationResult } from '@otskit/client'
import { proofCalendars } from './proof-calendars.js'

type Code = ClientErrorCode | Extract<VerificationResult, { code: string }>['code']

/**
 * What each code of the client means, in our words. A model reads the answers of the tools, and
 * the message of an error can hold text that a calendar, an explorer or the author of a proof
 * wrote. Typed by the client's own codes: a new one there fails `pnpm typecheck` here.
 */
const TEXT: Record<Code, string> = {
  OTS_CLIENT_INVALID_ARGUMENT: 'An argument or option of the call is wrong',
  OTS_CLIENT_INVALID_PROOF: 'The bytes are not a readable .ots proof',
  OTS_CLIENT_PROOF_TOO_LARGE: 'The proof is over 1 MiB and was not read',
  OTS_CLIENT_PROOF_TOO_COSTLY: 'Reading the proof would take more work than a read may, so it was given up',
  OTS_CLIENT_NETWORK_ERROR: 'The server could not be reached',
  OTS_CLIENT_ADDRESS_REFUSED: 'The server is at an address that is not public, so nothing was sent',
  OTS_CLIENT_ADDRESS_CHECK_UNAVAILABLE: 'This runtime cannot check the address of a server before connecting, so nothing was sent',
  OTS_CLIENT_ANSWER_UNREADABLE: 'The server gave no readable answer',
  OTS_CLIENT_ABORTED: 'The call was cancelled',
  OTS_CLIENT_TIMEOUT: 'The server did not answer in time',
  OTS_CLIENT_HTTP_ERROR: 'The server answered with an error status',
  OTS_CLIENT_REDIRECT_REFUSED: 'The server answered with a redirect, which is never followed',
  OTS_CLIENT_CIRCUIT_OPEN: 'The server failed repeatedly, so nothing was sent this time',
  OTS_CLIENT_COMMITMENT_NOT_FOUND: 'The calendar does not know the commitment yet',
  OTS_CLIENT_RESPONSE_TOO_LARGE: 'The answer of the server is larger than allowed',
  OTS_CLIENT_INVALID_CALENDAR_RESPONSE: 'The calendar answered with something that is not a usable timestamp',
  OTS_CLIENT_INVALID_ESPLORA_RESPONSE: 'The block explorer answered with something that is not what was asked for',
  OTS_CLIENT_BLOCK_NOT_FOUND: 'The block explorer has no block at the height the proof names',
  OTS_CLIENT_EXPLORERS_DISAGREE: 'The two explorers report different blocks for the same height',
  OTS_CLIENT_STAMP_FAILED: 'The answers name too few calendars that can complete the proof later',
  OTS_CLIENT_NO_CALENDAR_TO_ASK: 'The proof has no Bitcoin attestation and names no calendar that can be asked',
  OTS_CLIENT_CALENDAR_NOT_ALLOWED: 'The proof names a calendar outside the list, so it was not asked',
  OTS_CLIENT_TOO_MANY_CALENDARS: 'The proof holds more questions than one call asks',
  OTS_CLIENT_UPGRADE_FAILED: 'Nothing new came for the proof and at least one calendar failed',
  OTS_CLIENT_NOT_CONFIRMED_YET: 'No Bitcoin attestation yet: a calendar still has to confirm it',
  OTS_CLIENT_FILE_HASH_MISMATCH: 'The file is not the one that was stamped: its hash does not match the proof',
  OTS_CLIENT_ATTESTATION_MISMATCH: 'No Bitcoin attestation of the proof matches its block',
  OTS_CLIENT_NO_BITCOIN_ATTESTATION: 'The proof has only attestations that cannot be checked here, and no calendar left to ask',
  OTS_CLIENT_WEAK_HASH: 'The file was hashed with SHA-1 or RIPEMD-160, which is not accepted: the attestation was not checked',
  OTS_CLIENT_TOO_MANY_ATTESTATIONS: 'The lowest Bitcoin attestations do not match their blocks, and there are more than one call checks',
}

/** Our sentence for `code`. */
export function textFor(code: string): string {
  return Object.hasOwn(TEXT, code) ? TEXT[code as Code] : 'No explanation is available for this code'
}

/** The code of an error, ours or of the system (`ENOSPC`). Anything else in that place is not one. */
function codeOf(e: unknown): string | undefined {
  const code = (e as { code?: unknown } | null | undefined)?.code
  return typeof code === 'string' && /^[A-Z][A-Z0-9_]{0,63}$/.test(code) ? code : undefined
}

/** What to say of anything thrown: its code and our sentence for it, never its message. */
export function errorText(e: unknown): string {
  const code = codeOf(e)
  return code === undefined ? 'Unexpected failure' : `${code}: ${textFor(code)}`
}

/** The same for what `stamp` throws, with what its lists say when too few calendars answered. */
export function stampErrorText(e: unknown): string {
  if (!(e instanceof StampError)) return errorText(e)
  const parts = [errorText(e)]
  if (e.partialProof) {
    const { calendars, other_calendars } = proofCalendars(e.partialProof)
    if (calendars.length > 0) parts.push(`Known calendars named: ${calendars.join(', ')}`)
    if (other_calendars > 0) parts.push(`Other calendars named: ${other_calendars}`)
  }
  // These are the calendars of our own config, not names that came in an answer.
  const failed = e.failedSubmissions.map(({ calendar, error }) => `${calendar} (${codeOf(error) ?? 'unexpected failure'})`)
  if (failed.length > 0) parts.push(`Failed: ${failed.join(', ')}`)
  return `${parts.join('. ')}.`
}
