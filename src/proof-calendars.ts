import { DetachedTimestampFile } from '@otskit/client'
import { TRUSTED_CALENDAR_HOSTS } from './config.js'

export type ProofCalendars = {
  /** The known calendars the proof is waiting for. */
  calendars: string[]
  /** How many other calendar URIs it names. */
  other_calendars: number
}

/** The known calendar `uri` is the base URL of, in its one spelling. */
function knownCalendar(uri: string): string | undefined {
  if (!URL.canParse(uri)) return undefined
  const { href, hostname } = new URL(uri)
  return href === `https://${hostname}/` && TRUSTED_CALENDAR_HOSTS.has(hostname) ? `https://${hostname}` : undefined
}

/**
 * The calendars named by the pending attestations of a proof, which need not be the configured
 * ones. A proof can come from anyone and this goes to a model, so only names from our own list
 * are given; the rest is counted, never quoted. It does not say which ones an upgrade will ask.
 */
export function proofCalendars(proof: Uint8Array): ProofCalendars {
  const known = new Set<string>()
  const others = new Set<string>()
  for (const attestation of DetachedTimestampFile.deserialize(new Uint8Array(proof)).timestamp.getAttestations()) {
    if (attestation.kind !== 'pending') continue
    const calendar = knownCalendar(attestation.uri)
    if (calendar) known.add(calendar)
    else others.add(attestation.uri)
  }
  return { calendars: [...known].sort((a, b) => a.localeCompare(b)), other_calendars: others.size }
}
